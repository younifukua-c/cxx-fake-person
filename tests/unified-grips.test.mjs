import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {newHousehold} from '../src/core/household.js'
import {kitchenLayout} from '../src/core/kitchen-layout.js'
import {actorScale} from '../src/core/gait.js'
import {sites} from '../src/core/grounds.js'
import {troutAt,immersion} from '../src/core/river.js'

const hooks=registerHooks({resolve(id,ctx,next){
  if(id.startsWith('/studio/'))id=new URL('../portrait-studio/'+id.slice(8),import.meta.url).href
  if(id.startsWith('/src/'))id=new URL('..'+id,import.meta.url).href
  return next(id==='/three/three.module.js'?'three':id,ctx)
}})
const texture=T.TextureLoader.prototype.load
T.TextureLoader.prototype.load=()=>new T.Texture()
globalThis.Path2D=class{rect(){} addPath(){}}
globalThis.document={createElement:()=>({getContext:()=>({
  createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}
})})}
const {actorRig}=await import('../src/render/actor-rig.js')
const {inspectionMotion}=await import('../src/render/inspection-motion.js')
const {splitPose,blockCenter}=await import('../src/render/woodlot-motion.js')
const {fishingPose}=await import('../src/render/fishing-motion.js')
const {cupPose,drinkingHand}=await import('../src/render/cup-motion.js')
const {bindPlayerHands}=await import('../src/render/plan-player-hands.js')
const {sleeves}=await import('../src/render/miniature-costume.js')
const {form}=await import('../src/render/sculpt.js')
test.after(()=>{
  hooks.deregister()
  T.TextureLoader.prototype.load=texture
  delete globalThis.document
  delete globalThis.Path2D
})

// Keep the production body and worktop solvers. The clothing adjustment
// represents the same elbow and wrist offsets a character preset can set.
function worker(scan,other){
  const rig=actorRig(new T.Group(),'gu')
  for(const limb of rig.limbs){
    limb.thumb=new T.Group()
    limb.fingers=Array.from({length:5},()=>new T.Group())
    limb.hand.add(limb.thumb,...limb.fingers)
  }
  if(scan)rig.limbs[0].hand.add(scan)
  if(other)rig.limbs[1].hand.add(other)
  const point=node=>rig.root.worldToLocal(node.localToWorld(new T.Vector3(0,-18,40)))
  const sample=()=>[rig.knife,rig.ladle,...rig.limbs.map(limb=>limb.hand)].map(point)
  let solved
  const motion=inspectionMotion({rig,fitMotion(){
    solved=sample()
    for(const {arm,elbow,sign} of rig.limbs){
      arm.rotation.z+=.06*sign
      elbow.rotation.x-=.035
    }
  }})
  const world=newHousehold(0,true)
  world.tick(.02)
  const p={...world.people.mom.person,task:'idle',walking:false,heading:-Math.PI/2,target:-Math.PI/2}
  function step(props={}){
    p.elapsed+=1/60
    assert.ok(motion(p,p.elapsed,props))
    return sample().map((v,i)=>v.distanceTo(solved[i]))
  }
  return {rig,p,step,reset:motion.reset}
}

for(const [task,key,index] of [['cut','knife',0],['stir','ladle',1]]){
  test('近看衣袖贴合不会带离台面的'+(task==='cut'?'菜刀':'汤勺'),()=>{
    const {rig,p,step}=worker()
    const [x,y]=kitchenLayout[task]
    Object.assign(p,{x,y})
    p.task=task
    const moved=step()
    assert.ok(rig[key].visible)
    assert.ok(moved[index]<.001,key+' drift '+moved[index])
    assert.ok(moved[3]<.001,'free hand moved away from counter')
    p.task='idle'
    assert.ok(step()[2]>1,'allow natural sleeve clearance on release')
  })
}

test('握门把、提扫帚、加工树枝和捧碗时，衣袖贴合不会挤走手',()=>{
  const {p,step}=worker()
  for(const activity of [
    {doorAction:{target:[p.x+35,p.y],progress:.5,height:100}},
    {housework:{tool:'broom',cleaning:true}},
    {fishing:{craft:true,cuts:0,stroke:.82,elapsed:1,stow:0}},
    {task:'carry'}
  ]){
    Object.assign(p,{doorAction:null,housework:null,fishing:null},activity)
    const moved=step()
    assert.ok(moved[2]<.001&&moved[3]<.001,JSON.stringify({activity,moved}))
  }
})

test('坐姿端碗进食、换成水杯、放下后仍能恢复空手',()=>{
  const {rig,p,step}=worker()
  p.gait.seat=1
  p.task='eat'
  const eating=step()
  assert.ok(rig.bowl.visible&&rig.bowl.userData.meal)
  assert.ok(eating[2]<.001&&eating[3]<.001)
  Object.assign(p,{task:'idle',cupMotion:'drink',cupProgress:.51})
  const cup={holder:p.id,place:'hand',ml:240}
  const sipping=step({life:{drinking:{cups:[cup]}}})
  assert.ok(!rig.bowl.visible&&rig.cupPose.sip>0)
  assert.ok(sipping[2]<.001)
  p.cupMotion=null
  assert.ok(step()[2]>1)
  assert.equal(rig.cupPose,null)
})

test('不同手掌尺寸和左右反向特征下，手指贴住搪瓷杯的弯柄，放手后还原',()=>{
  // Sample the palm heel, four finger rays and the opposing thumb.
  const rows=[]
  for(const z of [-24,-9,9,24])for(const d of [40,53,68,81,94]){
    for(const x of [-12,-2,9])rows.push([x,-d,z,0])
  }
  rows.push([13,-46,35,1],[20,-55,33,1],[24,-63,36,1])
  const geo=new T.BufferGeometry()
  const pos=new T.Float32BufferAttribute(rows.flatMap(row=>row.slice(0,3)),3)
  geo.setAttribute('position',pos)
  geo.setAttribute('thumb',new T.Float32BufferAttribute(rows.map(row=>row[3]),1))
  geo.setAttribute('tendon',new T.Float32BufferAttribute(rows.map(()=>1),1))
  geo.computeVertexNormals()
  const scan=new T.Mesh(geo)
  const {p,rig,step}=worker(scan)
  const original=pos.array.slice()
  const cup={holder:p.id,place:'hand',ml:220}
  const target=new T.Vector3()
  for(const width of [.916,1.08])for(const swappedHands of [false,true]){
    p.effect={...p.effect,swappedHands}
    rig.limbs[0].hand.scale.setScalar(width)
    Object.assign(p,{cupMotion:'drink',cupProgress:.6})
    step({life:{drinking:{cups:[cup]}}})
    const handle=rig.cupHandle
    const {path,tubularSegments,radius}=handle.geometry.parameters
    const centres=path.getSpacedPoints(tubularSegments)
    const arc=centres.slice(1).map((b,i)=>new T.Line3(centres[i],b))
    let closest=Infinity
    for(let i=0;i<pos.count;i++){
      const v=handle.worldToLocal(scan.localToWorld(new T.Vector3().fromBufferAttribute(pos,i)))
      assert.ok(Math.hypot(v.x,v.z)>handle.userData.wallRadius)
      for(const line of arc){
        const gap=line.closestPointToPoint(v,true,target).distanceTo(v)-radius
        closest=Math.min(closest,gap)
      }
    }
    assert.ok(closest>=0&&closest<1,JSON.stringify({width,swappedHands,closest}))
    p.cupMotion=null
    step()
    assert.deepEqual(pos.array,original)
  }
})

test('握刀和捧碗时近腕断面始终藏在袖管内，放手不残留腕部变形',()=>{
  const rows=[]
  // The scanned right wrist has an oblique open ring above the joint.
  for(let i=0;i<24;i++){
    const a=i*Math.PI/12
    rows.push([5+21*Math.sin(a),38,-10+23*Math.cos(a)])
  }
  const geo=new T.BufferGeometry()
  const pos=new T.Float32BufferAttribute(rows.flat(),3)
  const rest=pos.array.slice()
  geo.setAttribute('position',pos)
  geo.setAttribute('palmRest',new T.Float32BufferAttribute(rows.flatMap(([x,y,z])=>[-x,-y,z,-1]),4))
  for(const key of ['thumb','tendon'])geo.setAttribute(key,new T.BufferAttribute(new Float32Array(rows.length),1))
  geo.computeVertexNormals()
  const scan=new T.Mesh(geo)
  const {p,rig,step}=worker(scan)
  const {hand,elbow}=rig.limbs[0]
  const v=new T.Vector3()
  for(const swappedHands of [false,true]){
    p.effect={...p.effect,swappedHands}
    for(const task of ['cut','carry','stir']){
      p.task=task
      for(let frame=0;frame<3;frame++){
        step()
        for(let i=0;i<pos.count;i++){
          elbow.worldToLocal(scan.localToWorld(v.fromBufferAttribute(pos,i))).sub(hand.position)
          assert.ok(Math.hypot(v.x,v.z)<19&&v.y>36,JSON.stringify({task,swappedHands,i,v}))
        }
      }
    }
    p.task='idle'
    step()
    assert.deepEqual(pos.array,rest)
  }
})

function shaftWorker(){
  const scans=[-1,1].map(sign=>{
    const geometry=new T.BufferGeometry()
    const rows=[]
    for(const z of [-24,-8,8,24])for(const d of [25,35,45,60,75,90,104]){
      for(const x of [-11,0,11])rows.push([x*sign,-d,z])
    }
    geometry.setAttribute('position',new T.Float32BufferAttribute(rows.flat(),3))
    geometry.setAttribute('thumb',new T.Float32BufferAttribute(rows.map(()=>0),1))
    geometry.setAttribute('tendon',new T.Float32BufferAttribute(rows.map(()=>1),1))
    geometry.computeVertexNormals()
    const scan=new T.Mesh(geometry)
    return {scan,rest:geometry.attributes.position.array.slice()}
  })
  const actor=worker(...scans.map(s=>s.scan))
  const {p}=actor
  const v=new T.Vector3()
  function check(point,axis,radius){
    for(const {scan} of scans){
      const {position,tendon}=scan.geometry.attributes
      scan.updateWorldMatrix(true,false)
      assert.ok(tendon.array.every(t=>t===0))
      let gap=Infinity
      for(let j=0;j<position.count;j++){
        scan.getVertexPosition(j,v).applyMatrix4(scan.matrixWorld)
        const d=v.sub(point).projectOnPlane(axis).length()*actorScale(p)
        gap=Math.min(gap,d-radius)
      }
      assert.ok(gap>=0&&gap<.4,JSON.stringify({heading:p.heading,gap,radius}))
    }
  }
  function relaxed(){
    for(const {scan,rest} of scans){
      const {position,tendon}=scan.geometry.attributes
      assert.deepEqual(position.array,rest)
      assert.ok(tendon.array.every(t=>t===1))
    }
  }
  return {...actor,check,relaxed}
}

test('双手沿斧柄滑动，举高和回落时仍贴柄，切换刀具后空手复原',()=>{
  const {rig,p,step,check,relaxed}=shaftWorker()
  Object.assign(p,{zone:'yard',x:blockCenter[0]-77,y:blockCenter[1]+5,heading:0,
    task:'tend',active:{started:true,chore:'split',duration:4.2}})
  for(const swappedHands of [false,true]){
    p.effect={...p.effect,swappedHands}
    for(const limb of rig.limbs)limb.hand.scale.setScalar(swappedHands?1.08:.916)
    for(const u of [.02,.11,.17,.225,.43,.64,.86,.99]){
      p.phase=p.active.duration*u
      const {right,axis,scale}=splitPose(p,u)
      const at=xyz=>new T.Vector3(...xyz).applyAxisAngle(new T.Vector3(0,1,0),p.heading-Math.PI/2)
      step()
      check(at(right).divideScalar(scale),at(axis),2.75)
    }
  }
  Object.assign(p,{zone:'hall',task:'cut',active:null,phase:0})
  step()
  assert.ok(rig.knife.visible)
  p.task='idle'
  step()
  relaxed()
})

test('扫帚、拖把在换向后只旋转一次，双手贴柄，重置归还手型',()=>{
  const {rig,p,step,check,reset,relaxed}=shaftWorker()
  for(const tool of ['broom','mop']){
    p.housework={tool,cleaning:true}
    for(const heading of [0,.5,-Math.PI/2,Math.PI]){
      p.heading=heading
      step()
      const {group,shaft}=rig.cleaners[tool]
      assert.ok(group.visible)
      assert.ok(Math.abs(group.rotation.y+Math.PI/2-heading)<1e-6)
      const point=shaft.localToWorld(new T.Vector3())
      const axis=new T.Vector3(0,1,0).transformDirection(shaft.matrixWorld)
      check(point,axis,2.06)
    }
  }
  reset()
  assert.ok(Object.values(rig.cleaners).every(tool=>!tool.group.visible))
  relaxed()
})

test('鱼叉入水和收回时贴近双手，放下后恢复手掌',()=>{
  const {p,check,step,relaxed}=shaftWorker()
  const [x,y]=sites.fishing.at
  const active={started:true,chore:'spear',tool:'spear',duration:1.6,hit:troutAt(.35),pull:1}
  Object.assign(p,{x,y,zone:'yard',active,task:'tend',heading:-Math.PI/2})
  for(const u of [.12,immersion,.55,.86]){
    p.phase=active.duration*u
    const {right,axis,scale}=fishingPose(p)
    step()
    const at=xyz=>new T.Vector3(...xyz).applyAxisAngle(new T.Vector3(0,1,0),p.heading-Math.PI/2)
    check(at(right).divideScalar(scale),at(axis),3.2)
  }
  Object.assign(p,{active:null,task:'idle'})
  step()
  relaxed()
})

function playerScan(){
  if(process.env.WRIST_MESH)return JSON.parse(readFileSync(process.env.WRIST_MESH,'utf8'))
  const mesh={xyz:[],uv:[],weights:[],index:[]}
  for(const y of [-106,-88,-71,-54,-38,-22,-10,0,14,25,36]){
    const i=mesh.xyz.length/3
    for(const z of [-11,11]){
      mesh.xyz.push(7,y,z)
      mesh.uv.push(0,0)
      mesh.weights.push(0,0,1,0,0)
    }
    if(i)mesh.index.push(i-2,i-1,i,i-1,i+1,i)
  }
  return mesh
}

function playerWorker(inspection){
  const world=newHousehold(0,true)
  world.tick(.02)
  const rig=actorRig(new T.Group(),'zhou')
  for(const obj of [rig.knife,rig.rifle,rig.bowl,rig.ladle,rig.handset])obj.visible=false
  const hands=rig.limbs.map(limb=>{
    const parts=sleeves(limb,'zhou',{cut:(node,key,rows)=>form(node,0x884433,rows)})
    limb.thumb=parts.thumb
    limb.fingers[4].visible=false
    return parts
  })
  const assets={mesh:playerScan(),map:null,normalMap:null,roughnessMap:null}
  const pose=bindPlayerHands(rig,hands,assets,{inspection})
  const p={...world.people.zhou.person,task:'idle',heading:0,target:0}
  pose(p)
  const scans=rig.limbs.map(({hand})=>{
    let scan
    hand.traverseVisible(node=>{if(node.geometry?.attributes.tendon)scan=node})
    return scan
  })
  return {rig,pose,scans,p}
}

test('主角握杯第一帧不会把杯把识别成另一根直柄',()=>{
  const {rig,p,pose,scans}=playerWorker(false)
  const sip=drinkingHand(rig,rig.limbs[0].thumb)
  Object.assign(p,{cupMotion:'drink',cupProgress:.6})
  rig.cupPose=cupPose(p,[{holder:p.id,place:'hand',ml:220}])
  rig.update(p,1/60)
  sip(rig.cupPose,1/60,p)
  pose(p)
  const pos=scans[0].geometry.attributes.position
  const first=pos.array.slice()
  pose(p)
  assert.deepEqual(pos.array,first)
})

test('主角的斧柄在日常与独立查验只求解一次，扫具各自在正确的朝向',()=>{
  for(const inspection of [false,true]){
    const {rig,p,pose,scans}=playerWorker(inspection)
    const motion=inspection?inspectionMotion({rig}):null
    const step=()=>{
      p.elapsed+=1/60
      if(inspection)motion(p,p.elapsed,{})
      else rig.update(p,1/60)
      const before=rig.limbs.map(l=>l.hand.quaternion.clone())
      const pos=scans.map(scan=>scan.geometry.attributes.position.array.slice())
      pose(p)
      if(inspection&&p.task!=='cut')for(const [i,scan] of scans.entries()){
        assert.ok(rig.limbs[i].hand.quaternion.equals(before[i]))
        // The open wrist seam follows the cuff after the solve. Only
        // the fingers and palm must be left untouched by the second pass.
        const {position,palmRest}=scan.geometry.attributes
        for(let j=0;j<position.count;j++)if(palmRest.getY(j)>0){
          for(let d=0;d<3;d++)assert.equal(position.array[j*3+d],pos[i][j*3+d])
        }
      }
    }
    p.task='cut'
    step()
    Object.assign(p,{zone:'yard',task:'tend',x:blockCenter[0]-77,y:blockCenter[1]+5,
      active:{chore:'split',duration:4.2,started:true}})
    for(const u of [.02,.17,.73]){
      p.phase=u*p.active.duration
      step()
      const {right,axis,scale}=splitPose(p,u)
      const rotate=xyz=>new T.Vector3(...xyz).applyAxisAngle(new T.Vector3(0,1,0),inspection?-Math.PI/2:0)
      const point=rotate(right).divideScalar(scale),dir=rotate(axis),v=new T.Vector3()
      for(const scan of scans){
        const {position}=scan.geometry.attributes
        scan.updateWorldMatrix(true,false)
        let closest=Infinity
        for(let i=0;i<position.count;i++){
          scan.getVertexPosition(i,v).applyMatrix4(scan.matrixWorld)
          closest=Math.min(closest,v.sub(point).projectOnPlane(dir).length()*scale)
        }
        assert.ok(closest>=2.75&&closest<3.3,JSON.stringify({inspection,u,closest}))
      }
    }
    Object.assign(p,{active:null,task:'idle',zone:'hall',heading:.65,housework:{tool:'broom',cleaning:true}})
    step()
    assert.equal(rig.cleaners.broom.group.rotation.y,inspection?p.heading-Math.PI/2:0)
    // A final palm turn must refit the cuff without re-solving the grip.
    const hand=rig.limbs[0].hand,{position,palmRest}=scans[0].geometry.attributes
    const before=position.array.slice()
    hand.rotateY(.45)
    const turned=hand.quaternion.clone()
    pose.fitWrist()
    assert.ok(hand.quaternion.equals(turned))
    assert.notDeepEqual(position.array,before)
    for(let i=0;i<position.count;i++)if(palmRest.getY(i)>0){
      for(let d=0;d<3;d++)assert.equal(position.array[i*3+d],before[i*3+d])
    }
  }
})
