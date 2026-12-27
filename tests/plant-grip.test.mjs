import assert from 'node:assert/strict'
import {test} from 'node:test'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {newHousehold} from '../src/core/household.js'
import {actorScale} from '../src/core/gait.js'
import {moveZone} from '../src/core/grounds.js'
import {fruitTrees} from '../src/core/orchard.js'
import {launch,advanceFlights} from '../src/core/hand-flight.js'
import {flightOf} from '../src/core/hand-state.js'

const imports={'/three/three.module.js':'three','/three/utils/BufferGeometryUtils.js':'three/addons/utils/BufferGeometryUtils.js'}
const hook=registerHooks({resolve:(id,ctx,next)=>next(imports[id]??id,ctx)})
const {actorRig}=await import('../src/render/actor-rig.js')
const {dailyRig,plantGrip,lastRelease}=await import('../src/render/plant-grip.js')
const {plantSize}=await import('../src/render/plant-model.js')
const {placedItems}=await import('../src/render/placed-items.js')
const {grip}=await import('../src/render/actor-contacts.js')
const {fruitPad}=await import('../src/render/hand-fruit.js')
const {estateCraft}=await import('../src/render/estate-craft.js')
const {estateGear}=await import('../src/render/estate-gear.js')
hook.deregister()

const v=(...args)=>new T.Vector3(...args)
function figure(){
  const player=newHousehold(45,true).player,p=player.person
  moveZone(player,'yard',[310,138],0)
  const scene=new T.Scene(),node=new T.Group(),rig=actorRig(node,p.profile.appearance.model)
  const mount=plantGrip({scene}),model=scene.getObjectByName('house item plant')
  scene.add(node)
  node.position.set(117,2,264)
  assert.equal(dailyRig(node),rig)
  function frame(heldPlant,action,u=0){
    p.houseCarry=heldPlant?'plant':undefined
    p.heldPlant=heldPlant
    p.active=action&&{started:true,duration:1.52,...action}
    p.phase=1.52*u
    mount.hide()
    node.scale.setScalar(1)
    rig.update(p,1/60)
    node.scale.setScalar(actorScale(p))
    scene.updateMatrixWorld(true)
    mount(rig,p)
    scene.updateMatrixWorld(true)
  }
  return {scene,p,rig,frame,model}
}

const specimens=[
  {id:'plant:1',kind:'grass',height:17,portion:1},
  {id:'plant:2',kind:'weed',height:31,portion:1},
  {id:'plant:3',kind:'flower',bloom:'flax',height:47,portion:1}
]

test('拔下的草、花和果实随手移动，不同尺寸的茎束和果心能送到嘴边',t=>{
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const {rig,p,model,frame}=figure()
  const spur=fruitTrees[0].fruit[0]
  const fruit={id:'plant:4',kind:'fruit',sourceId:spur.id,size:spur.size,radius:spur.size,stage:'ripe'}
  for(const sample of [...specimens,fruit]){
    const item={...sample,portion:1}
    for(const fraction of [1,2/3,1/3]){
      item.portion=fraction
      const {tip,fruit}=plantSize(item)
      for(const angle of [0,1.4,-2.8]){
        p.heading=angle
        frame(item)
        assert.ok(model.visible&&model.children.length)
        const pad=fruit?fruitPad(item.radius,actorScale(p)):v(...grip)
        const held=rig.limbs[0].hand.localToWorld(pad)
        assert.ok(model.position.distanceTo(held)<1e-5)
        frame(item,{plantBite:{id:item.id}},.5)
        const edge=model.localToWorld(fruit?v(tip,0,0):v(0,tip,0))
        const mouth=rig.head.localToWorld(v(0,15,88))
        const gap=mouth.distanceTo(edge)
        assert.ok(gap<1,item.kind+' '+fraction+' '+angle+' gap '+gap)
      }
    }
  }
  frame(null)
  assert.equal(model.visible,false)
})

test('草束沿握掌轴穿过指间，草尖与根须在掌缘外展开，送到嘴边和抛出时仍成立',()=>{
  const {rig,model,frame}=figure()
  const hand=rig.limbs[0].hand
  const item={...specimens[0],height:12.712,sourceId:'lawn:43782'}
  const id=item.id
  for(const portion of [1,2/3,1/3]){
    item.portion=portion
    for(const action of [{plantBite:{id}},{throwItem:{kind:'plant',id}}]){
      for(const u of [0,.15,.32,.5,.74,.93]){
        frame(item,action,u)
        const along=v(0,1,0).transformDirection(model.matrixWorld)
        assert.ok(along.dot(v(0,0,1).transformDirection(hand.matrixWorld))>.9999)
        const local=new T.Matrix4().copy(hand.matrixWorld).invert()
        for(const child of model.children){
          const pos=child.geometry.attributes.position
          const matrix=local.clone().multiply(child.matrixWorld)
          let low=Infinity,high=-Infinity,radius=0
          for(let i=0;i<pos.count;i++){
            const pt=v().fromBufferAttribute(pos,i).applyMatrix4(matrix).sub(v(...grip))
            low=Math.min(low,pt.z)
            high=Math.max(high,pt.z)
            radius=Math.max(radius,Math.hypot(pt.x,pt.y))
          }
          if(child.name==='Fibrous roots')assert.ok(high< -35&&low< -49)
          else if(child.name==='Bundled stems')assert.ok(radius<6&&low< -35&&high>35)
          else assert.ok(low>35&&high>52)
        }
      }
    }
  }
})

test('难以下咽时摇头缩手，扔出前持续握住，记录末帧世界坐标',()=>{
  const {rig,model,scene,frame}=figure()
  const item=specimens[0],id=item.id
  frame(item,{plantBite:{id}},.84)
  const normal=rig.head.rotation.y
  frame(item,{plantBite:{id,bad:true}},.84)
  assert.ok(Math.abs(normal-rig.head.rotation.y)>.02)
  const action={throwItem:{kind:'plant',id}}
  frame(item,action,.42)
  const low=model.position.clone()
  frame(item,action,.99)
  assert.ok(model.visible&&model.position.y>low.y+25)
  assert.equal(lastRelease(scene,'another'),undefined)
  assert.equal(lastRelease(new T.Scene(),id),undefined)
  lastRelease(scene,id).set(0,0,0)
  assert.ok(lastRelease(scene,id).distanceTo(model.position)<1e-5)
  frame(null)
  assert.equal(model.visible,false)
})

test('放到地面、台面和再次拾起后不重影，剩余长度变化仍贴合支撑面',()=>{
  const scene=new T.Scene(),place=placedItems({scene})
  for(const sample of specimens){
    const item={...sample}
    const key=item.id
    const entry={zone:'hall',x:614,y:607,yaw:-.71,id:key,key,kind:'plant',item}
    for(const [height,portion] of [[0,1],[96,2/3],[0,1/3]]){
      entry.height=height
      item.portion=portion
      place({placed:{[key]:entry}})
      const root=scene.getObjectByName('Placed '+key)
      assert.ok(root.visible)
      assert.equal(scene.getObjectsByProperty('name',root.name).length,1)
      const box=new T.Box3().setFromObject(root,true)
      assert.ok(Math.abs(box.min.y-root.position.y)<1e-4)
      assert.ok(box.getSize(v()).length()>4)
      place({})
      assert.equal(root.visible,false)
      assert.ok(!scene.getObjectByName(root.name))
    }
  }
})

test('投掷模型从离手位置划弧到落点，重绘不叠加变换，捡起后释放场景节点',()=>{
  const scene=new T.Scene(),place=placedItems({scene})
  const item={...specimens[0]},key=item.id
  const entry={zone:'hall',x:820,y:607,yaw:-.71,id:key,key,kind:'plant',item}
  const life={placed:{[key]:entry}}
  place(life)
  const root=scene.getObjectByName('Placed '+key),end=root.position.clone()
  launch(life,{zone:'hall',x:614,y:607,height:210},entry,entry,entry)
  place(life)
  const start=root.position.clone(),duration=flightOf(entry).duration
  assert.ok(start.distanceTo(end)>200)
  advanceFlights(life,duration/2)
  place(life)
  const mid=root.position.clone(),rotation=root.rotation.y
  assert.ok(Math.abs(mid.x-(start.x+end.x)/2)<.01&&mid.y>(start.y+end.y)/2)
  place(life)
  assert.ok(mid.distanceTo(root.position)<.01)
  assert.equal(root.rotation.y,rotation)
  advanceFlights(life,duration/2)
  place(life)
  assert.ok(root.position.distanceTo(end)<.01)
  assert.equal(root.rotation.y,entry.yaw)
  place({})
  assert.equal(scene.children.length,0)
})

function workshop(t){
  const ctx=new Proxy({createImageData:(x,y)=>({data:new Uint8Array(x*y*4)}),
    getImageData:(a,b,x,y)=>({data:new Uint8Array(x*y*4)})},{get:(o,k)=>k in o?o[k]:()=>ctx})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  t.after(()=>{delete globalThis.document})
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const player=newHousehold(15,true).player,p=player.person
  moveZone(player,'yard',[310,138],0)
  const scene=new T.Scene(),a=estateCraft(scene)
  a.surfaces.linen=a.surfaces.matte
  a.flush()
  const gear=estateGear(a),place=placedItems(a)
  const node=new T.Group(),rig=actorRig(node,p.profile.appearance.model)
  scene.add(node)
  const life={}
  function step(){
    node.scale.setScalar(1)
    rig.update(p,1/60)
    node.scale.setScalar(actorScale(p))
    p.elapsed+=1/60
    gear(life,p,p.elapsed)
    gear.mount(node,p)
    place(life)
    scene.updateMatrixWorld(true)
  }
  return {scene,rig,p,step,life}
}

function actualBounds(root){
  // InstancedMesh.boundingBox is an envelope of rotated boxes. Probe the
  // vertices of each shell, including the narrower tapered end.
  const bounds=new T.Box3(),point=v(),matrix=new T.Matrix4()
  root.traverse(mesh=>{
    if(!mesh.isInstancedMesh)return
    const pos=mesh.geometry.attributes.position
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix)
      matrix.premultiply(mesh.matrixWorld)
      for(let j=0;j<pos.count;j++)bounds.expandByPoint(point.fromBufferAttribute(pos,j).applyMatrix4(matrix))
    }
  })
  return bounds
}

test('鸡蛋托在双掌中，成捆柴跨两臂，抛掷和落地延用同一份外形',t=>{
  const {scene,p,rig,step,life}=workshop(t)
  const body=scene.getObjectByName('house item supply')
  for(const kind of ['eggs','wood']){
    const key='supply:'+kind,item={id:key,kind}
    p.houseCarry='supply'
    p.heldSupply=item
    for(const heading of [0,-1.1,2.6]){
      p.heading=heading
      p.active={started:true,duration:.72,throwItem:{id:key,kind:'supply'}}
      let low
      for(const u of [.42,.7,.99]){
        p.phase=u*.72
        step()
        assert.ok(body.visible)
        if(u===.42)low=body.position.y
        const grips=rig.limbs.map(l=>l.hand.localToWorld(v(-16*l.sign,-49,2)))
        const width=grips[0].distanceTo(grips[1])
        assert.ok(Math.abs(width-(kind==='wood'?35:11.4))<1,kind+' '+width)
        assert.ok(body.position.distanceTo(lastRelease(scene,key))<1e-4)
      }
      assert.ok(body.position.y>low+20)
    }
    const held=body.getObjectByName('Harvest '+kind)
    assert.ok(held.visible)
    if(kind==='eggs')assert.equal(held.children[0].count,4)
    else assert.equal(held.children.length,3)
    p.heldSupply=p.houseCarry=p.active=undefined
    life.placed={[key]:{id:key,key,kind:'supply',item,zone:'hall',x:614,y:607,yaw:0}}
    step()
    assert.equal(body.visible,false)
    const rest=scene.getObjectByName('Placed '+key)
    const box=actualBounds(rest)
    assert.ok(Math.abs(box.min.y-rest.position.y)<.24,kind+' '+box.min.y)
    assert.ok(box.getSize(v()).x>(kind==='wood'?60:14))
    delete life.placed
  }
})

test('场景初始化结束后再拿罐，调料与斧头落地时均有实体网格',t=>{
  const {scene,life,step}=workshop(t)
  life.pantry={held:'salt'}
  step()
  const jar=scene.getObjectByName('salt')
  assert.ok(jar.children.some(n=>n.isMesh))
  life.pantry.held=null
  const entry=(id,kind)=>({id,key:id,kind,zone:'hall',x:614,y:607,yaw:0})
  life.placed={salt:entry('salt','jar'),axe:entry('axe','axe')}
  step()
  assert.equal(jar.parent.visible,false)
  for(const id in life.placed){
    const rest=scene.getObjectByName('Placed '+id)
    const box=new T.Box3().setFromObject(rest,true)
    assert.ok(box.getSize(v()).length()>10)
  }
})
