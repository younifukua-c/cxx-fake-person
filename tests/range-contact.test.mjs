import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {kitchenStations} from '../src/core/kitchen-layout.js'
import {centimeters} from '../src/core/home-scale.js'
import {bedrooms} from '../src/core/bedroom-layout.js'
import {depth} from '../src/core/country-space.js'
import {actorScale} from '../src/core/gait.js'
import {newHousehold} from '../src/core/household.js'
import {feet} from '../src/core/walk-plane.js'
import {moveZone} from '../src/core/grounds.js'

const aliases={
  '/three/three.module.js':'three',
  '/three/utils/BufferGeometryUtils.js':'three/addons/utils/BufferGeometryUtils.js'
}

test('烟罩覆盖前后炉圈，锅底接触四个承托点，照明和排风可独立切换',async t=>{
  const hook=registerHooks({resolve:(key,context,next)=>next(aliases[key]??key,context)})
  t.after(()=>hook.deregister())
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const context={createRadialGradient:()=>({addColorStop(){}}),fillRect(){}}
  const previous=globalThis.document
  globalThis.document={createElement:()=>({getContext:()=>context})}
  t.after(()=>{if(previous===undefined)delete globalThis.document;else globalThis.document=previous})
  const {estateCraft,project}=await import('../src/render/estate-craft.js')
  const {kitchenAndBath}=await import('../src/render/estate-kitchen.js')
  const {batchFittings}=await import('../src/render/estate-batches.js')
  const scene=new T.Scene(),a=estateCraft(scene),update=kitchenAndBath(a)
  a.flush()
  batchFittings(scene)
  const body=scene.getObjectByName('Farmhouse kitchen')
  const fridge=body.getObjectByName('Kitchen refrigerator')
  const box=new T.Box3().setFromObject(fridge,true)
  assert.ok(Math.abs(box.min.y)<.01&&Math.abs(box.max.y-centimeters(188))<.01)
  for(const owner of [body,scene.getObjectByName('Butcher block')]){
    const worktops=owner.children.filter(o=>o.material===a.surfaces.worktop)
    assert.ok(worktops.length)
    for(const top of worktops){
      const edge=new T.Box3().setFromObject(top,true).max.y
      assert.ok(Math.abs(edge-centimeters(92))<.01,owner.name+' table '+edge)
    }
  }
  const glass=scene.getObjectByName('Vanity mirror')
  const mirror=glass.children.find(o=>o.material===a.surfaces.enamel)
  const view=new T.Box3().setFromObject(mirror,true)
  assert.ok(view.min.y<centimeters(145)&&view.max.y>centimeters(175))
  const tank=new T.Box3().setFromObject(scene.getObjectByName('Water closet'),true)
  assert.ok(tank.min.y<=1.1&&Math.abs(tank.max.y-centimeters(80))<2)
  const knife=scene.getObjectByName('Board knife')
  update(false,null,[{zone:'hall',task:'cut'}])
  assert.equal(knife.visible,false)
  update(false)
  assert.equal(knife.visible,true)
  const [postX,postY]=bedrooms.twin.wall
  const post=fridge.worldToLocal(new T.Vector3(postX,0,postY/depth))
  assert.ok(post.z < -65.5-10,'次卧立柱在冰箱背板外，留出饰条和通风间隙')
  const edge=fridge.localToWorld(new T.Vector3(32.5,0,-65.5))
  const east=947+(edge.z*depth-92)*(1014-947)/(220-92)
  assert.ok(edge.x<east-5,'右后角避开厨房侧墙的踢脚线')
  for(const size of [.92,1,1.08])for(const width of [.91,1,1.09])await openFridge(fridge,update,size,width)
  const hood=body.getObjectByName('Range hood')
  const skin=hood.children.find(o=>o.material===a.surfaces.satin)
  const sheet=skin.geometry.attributes.position
  for(let i=1;i<sheet.count;i++)assert.ok(sheet.getY(i)>=sheet.getY(i-1))
  const underside=hood.children.find(o=>o.material===a.surfaces.blackiron)
  const matrix=new T.Matrix4()
  underside.getMatrixAt(0,matrix)
  const bounds=new T.Box3().setFromBufferAttribute(underside.geometry.attributes.position).applyMatrix4(matrix)
  for(const x of [-28,28])for(const z of [-13.6,13.6]){
    for(const dx of [-10.1,10.1])for(const dz of [-10.1,10.1]){
      assert.ok(bounds.containsPoint(new T.Vector3(x+dx,168,z+dz)))
    }
  }
  const [,,u,v]=kitchenStations.hood.icon
  const [x,y]=project(hood.getObjectByName('Hood low').getWorldPosition(new T.Vector3()))
  assert.ok(Math.hypot(x-u,y-v)<4)
  const support=new Set()
  const point=new T.Vector3()
  for(const mesh of body.children.filter(o=>o.material===a.surfaces.blackiron)){
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix)
      const positions=mesh.geometry.attributes.position
      for(let j=0;j<positions.count;j++){
        point.fromBufferAttribute(positions,j).applyMatrix4(matrix)
        if(Math.hypot(point.x,point.z)>14)continue
        assert.ok(point.y<=91.001)
        if(point.y>90.999)support.add([Math.sign(point.x),Math.sign(point.z)].join())
      }
    }
  }
  assert.equal(support.size,4)
  const light=hood.children.find(o=>o.isPointLight)
  const jets=body.getObjectByName('Burner jets')
  for(const cooking of [true,false])for(const on of [true,false])for(const speed of [0,1,2,0]){
    update(cooking,null,[],{speed,light:on})
    assert.equal(jets.visible,cooking)
    assert.equal(light.intensity>0,on)
    assert.equal(hood.getObjectByName('Hood lamp').visible,on)
    assert.equal(hood.getObjectByName('Hood low').visible,speed===1)
    assert.equal(hood.getObjectByName('Hood high').visible,speed===2)
  }
  update(true)
  assert.ok(light.intensity>0)
  assert.ok(!hood.getObjectByName('Hood high').visible)
  let batches=0
  hood.traverse(o=>{if(o.isMesh)batches++})
  assert.ok(batches<=26,'装配后不超过改造前 26 个烟罩批次')
})

async function openFridge(fridge,update,size,width){
  const {actorRig}=await import('../src/render/actor-rig.js')
  const {sleeves}=await import('../src/render/miniature-costume.js')
  const {form}=await import('../src/render/sculpt.js')
  const {handleSocket}=await import('../src/render/house-reach.js')
  const {locate}=await import('../src/render/estate-craft.js')
  const w=newHousehold(0,true),p=w.player.person
  p.height*=size
  p.frameWidth=width
  moveZone(w.player,'hall',kitchenStations.fridge.at,0)
  w.player.face({x:946,y:121})
  for(let i=0;i<60;i++)w.tick(1/60)
  const node=locate(new T.Group(),p.x,feet(p))
  node.scale.setScalar(actorScale(p))
  const rig=actorRig(node,p.profile.appearance.model)
  const skin=sleeves(rig.limbs[0],rig.model,{cut:(parent,key,rows)=>form(parent,0xeeeeee,rows)})
  rig.limbs[0].thumb=skin.thumb
  const sample=[skin.palm,skin.thenar,...skin.digits.slice(0,4).map(d=>d.pad)]
  const contact=sample.map(()=>Infinity)
  let skinGap=Infinity
  let flex=0
  const vertex=new T.Vector3(),matrix=new T.Matrix4()
  const handle=fridge.getObjectByName('Refrigerator grip')
  const closed=handle.getWorldPosition(new T.Vector3())
  let maxError=0
  const panel=new T.Box3(new T.Vector3(-32.5,4,19.5),new T.Vector3(32.5,157.5,30.5))
  let armGap=Infinity,bodyGap=Infinity
  p.task='handleItem'
  p.active={fixture:'fridge',task:'handleItem',started:true,homeReach:{moving:true},duration:2.15}
  for(let i=0;i<=129;i++){
    p.phase=i/60
    update(false,null,[p])
    node.scale.setScalar(1)
    rig.update(p,1/60)
    node.scale.setScalar(actorScale(p))
    const pos=handle.getWorldPosition(new T.Vector3())
    if(i<=33||i>=120)assert.ok(pos.distanceTo(closed)<.01)
    if(i===77)assert.ok(pos.distanceTo(closed)>55)
    if(i>=33&&i<=120){
      rig.root.updateWorldMatrix(true,true)
      const palm=handleSocket(rig.limbs[0].hand)
      const door=handle.parent
      sample.forEach((obj,k)=>{
        matrix.copy(door.matrixWorld).invert().multiply(obj.matrixWorld)
        for(let j=0;j<obj.geometry.attributes.position.count;j++){
          obj.getVertexPosition(j,vertex).applyMatrix4(matrix)
          skinGap=Math.min(skinGap,panel.distanceToPoint(vertex))
          if(vertex.y>78&&vertex.y<122)contact[k]=Math.min(contact[k],Math.hypot(vertex.x+27,vertex.z-40))
        }
      })
      const wrist=door.worldToLocal(rig.limbs[0].hand.getWorldPosition(new T.Vector3()))
      const elbow=door.worldToLocal(rig.limbs[0].elbow.getWorldPosition(new T.Vector3()))
      const axis=new T.Vector3(0,-1,0).applyQuaternion(rig.limbs[0].hand.getWorldQuaternion(new T.Quaternion()))
      const forearm=rig.limbs[0].hand.getWorldPosition(new T.Vector3()).sub(rig.limbs[0].elbow.getWorldPosition(new T.Vector3()))
      flex=Math.max(flex,axis.angleTo(forearm)*180/Math.PI)
      for(let j=0;j<=8;j++)armGap=Math.min(armGap,panel.distanceToPoint(wrist.clone().lerp(elbow,j/8)))
      for(const joint of [rig.pelvis,...rig.limbs.flatMap(l=>[l.boot,l.shin])]){
        bodyGap=Math.min(bodyGap,panel.distanceToPoint(door.worldToLocal(joint.getWorldPosition(new T.Vector3()))))
      }
      maxError=Math.max(maxError,palm.distanceTo(pos))
    }
  }
  assert.ok(maxError<1,'开门到合上时握持点与把手最大距离 '+maxError)
  assert.ok(flex<37,'手腕与前臂的最大夹角 '+flex)
  assert.ok(skinGap>3,'手部顶点避开门板 '+skinGap)
  for(const radius of contact)assert.ok(radius>=1.75&&radius<3.2,'手掌、拇指与四指围住把手 '+radius)
  assert.ok(armGap>8,'门扇与前臂轴线保留间距 '+armGap)
  assert.ok(bodyGap>19,'门扇避开髋部、膝盖和靴子 '+bodyGap)
}

test('开盖后汤料在锅壁内随沸腾起伏，关火收起汤面',async t=>{
  const hook=registerHooks({resolve:(key,context,next)=>next(aliases[key]??key,context)})
  t.after(()=>hook.deregister())
  const {simmeringStock}=await import('../src/render/kitchen-broth.js')
  const root=new T.Group(),simmer=simmeringStock(root)
  simmer(true)
  const [pot]=root.children
  const foam=pot.children.find(o=>o.isInstancedMesh)
  const before=foam.instanceMatrix.array.slice()
  for(let tick=1;tick<=20;tick++){
    simmer(true,tick/10)
    const box=new T.Box3().setFromObject(pot,true)
    assert.ok(box.min.y>17&&box.max.y<21)
    const matrix=new T.Matrix4()
    for(let i=0;i<foam.count;i++){
      foam.getMatrixAt(i,matrix)
      assert.ok(Math.hypot(matrix.elements[12],matrix.elements[14])+matrix.getMaxScaleOnAxis()<16)
    }
  }
  assert.notDeepEqual(foam.instanceMatrix.array,before)
  simmer(false)
  assert.equal(pot.visible,false)
})
