import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {detailLens,mountDetail,obstructed,skinInScene,solveInRigSpace}=await import('../src/render/eye-detail.js')
const {standingFloor}=await import('../src/render/footwear.js')
const {nearbyDetails}=await import('../src/render/eye-detail-nearby.js')
const {eyeCamera}=await import('../src/render/eye-camera.js')
const {W,H}=await import('../src/render/lens.js')

function fixture(){
  const root=new T.Group(),head=new T.Mesh(new T.BoxGeometry(140,220,135)),node=new T.Group()
  head.position.y=1100
  root.add(head)
  const person={root,rig:{head},pose(){}}
  const subject={id:'resident',height:206,heading:.71,visibility:1}
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(65,16/9,1.7,7200)
  const field={scene,camera,focus(p){field.subject=p}}
  node.position.set(221,18,-450)
  return {field,node,subject,person,head}
}

test('the detailed figure stands on the same floor at the declared height and follows moving feet',()=>{
  const {field,node,subject,person,head}=fixture()
  const detail=mountDetail(field,person,subject)
  assert.equal(field.subject,subject)
  assert.equal(field.detail,detail)
  let calls=0
  detail.pose(()=>{
    const sole=person.root.localToWorld(new T.Vector3(0,standingFloor,0))
    assert.ok(sole.distanceTo(node.position)<1e-6)
    calls++
  })
  detail.update(node)
  assert.equal(calls,1)
  assert.equal(detail.root.parent,field.scene)
  const crown=new T.Box3().setFromObject(head,true).max.y
  assert.ok(Math.abs(crown-node.position.y-subject.height)<1e-6)
  const originalScale=detail.root.scale.x
  node.position.set(-98,-21,267)
  subject.heading-=1.93
  head.position.y-=330
  detail.update(node)
  assert.equal(calls,2)
  assert.equal(detail.root.scale.x,originalScale)
  const front=person.root.getWorldDirection(new T.Vector3())
  assert.ok(front.distanceTo(new T.Vector3(Math.cos(subject.heading),0,Math.sin(subject.heading)))<1e-6)
  detail.dispose()
  assert.equal(field.detail,null)
  assert.equal(field.subject,null)
  assert.equal(person.root.parent,null)
  assert.equal(field.scene.children.length,0)
  assert.equal(person.root.scale.y,1)
  const revisit=mountDetail(field,person,subject)
  revisit.update(node)
  assert.equal(revisit.root.scale.x,originalScale)
})

test('disabled hairstyles do not shorten a walker and an already planted gait receives no second sole offset',()=>{
  const {field,node,subject,person,head}=fixture()
  const oldHair=new T.Group()
  oldHair.visible=false
  oldHair.add(new T.Mesh(new T.BoxGeometry(100,750,170)))
  head.add(oldHair)
  person.motion={usesGait:p=>p.gait?.legs?.length===2}
  subject.gait={legs:[{},{}]}
  const detail=mountDetail(field,person,subject)
  const floor=()=>person.root.getWorldPosition(new T.Vector3()).y-node.position.y
  detail.update(node)
  assert.ok(Math.abs(floor())<1e-6)
  const top=()=>head.localToWorld(new T.Vector3(0,110,0)).y-node.position.y
  assert.ok(Math.abs(top()-subject.height)<1e-6)
  const scale=detail.root.scale.x
  head.position.y-=180
  detail.update(node)
  assert.equal(detail.root.scale.x,scale)
  assert.ok(top()<subject.height-25)
  head.position.y+=180
  subject.gait=null
  detail.update(node)
  assert.ok(Math.abs(floor()+standingFloor*detail.root.scale.x)<1e-6)
  assert.ok(Math.abs(top()-subject.height)<1e-6)
  detail.dispose()
})

test('a hidden walker leaves no close-up silhouette or interaction target in the scene',()=>{
  const {field,node,subject,person}=fixture()
  const detail=mountDetail(field,person,subject)
  detail.update(node)
  assert.ok(detail.root.visible)
  detail.update(null)
  assert.ok(!detail.root.visible)
  node.visible=false
  detail.update(node)
  assert.ok(!detail.root.visible)
  node.visible=true
  subject.visibility=.2
  detail.update(node)
  assert.ok(!detail.root.visible)
  subject.visibility=1
  detail.update(node)
  assert.ok(detail.root.visible)
})

test('hand contacts see rig units and the clipping plane gets world units back after a cancelled solve',()=>{
  const {field,node,subject,person,head}=fixture()
  const detail=mountDetail(field,person,subject)
  detail.update(node)
  const measure=()=>head.getWorldPosition(new T.Vector3())
  const expected=measure()
  assert.notDeepEqual(expected,head.position)
  assert.deepEqual(solveInRigSpace(person.root,measure),head.position)
  assert.deepEqual(measure(),expected)
  assert.throws(()=>solveInRigSpace(person.root,()=>{throw Error('cancelled')}))
  assert.deepEqual(measure(),expected)
})

test('a nearer wall or another body blocks clothes while nearer folds stay selectable',()=>{
  const {field,node,subject,person,head}=fixture()
  const detail=mountDetail(field,person,subject)
  detail.update(node)
  const wall=new T.Mesh(new T.BoxGeometry(160,270,8))
  assert.equal(obstructed(detail,{distance:30,object:wall},80),true)
  assert.equal(obstructed(detail,{distance:30,object:head},80),false)
  assert.equal(obstructed(detail,{distance:120,object:wall},80),false)
  assert.equal(obstructed(detail,null,80),false)
})

test('person detail controls reuse the walking lens and release only their own subject',()=>{
  const {field,node,subject,person}=fixture()
  const actions=[]
  field.pan=(dx,dy)=>actions.push([dx,dy])
  field.zoom=(factor,x,y)=>actions.push([factor,x,y])
  const a=mountDetail(field,person,subject)
  const lens=detailLens(field)
  lens.focus(75,301,'hand')
  lens.turn('left')
  lens.pan(15,20)
  lens.rotate(-15,-20)
  lens.track({yaw:.3})
  field.camera.zoom=3
  assert.deepEqual(actions,[[1.7,75,301],[-110,0],[15,20],[-15,-20]])
  assert.equal(lens.frame().yaw,.3)
  assert.equal(lens.frame().scale,3)
  const other={...subject,id:'guest'}
  const b=mountDetail(field,fixture().person,other)
  b.update(node)
  a.dispose()
  assert.equal(field.detail,b)
  assert.equal(field.subject,other)
  lens.cut()
  assert.equal(field.subject,other)
})

test('detailed skin keeps scan composition while correcting world-scale pore slopes',()=>{
  const mat=new T.MeshStandardMaterial({normalMap:new T.Texture()})
  mat.onBeforeCompile=shader=>{shader.fragmentShader='vec3 poreSlope=normalMatrix*vec3(-qPore*.23*opening,0.);'}
  const compiled=mat.onBeforeCompile
  mat.userData.roomSkin=true
  skinInScene(mat)
  assert.equal(mat.onBeforeCompile,compiled)
  mat.userData.roomSkin=false
  skinInScene(mat)
  const shader={}
  mat.onBeforeCompile(shader)
  assert.match(shader.fragmentShader,/normalMatrix\/max\(\.001,length\(normalMatrix\[0\]\)\)/)
})

test('everyday views stream visible free walkers once and keep hands, tools and seats on their task rig',async()=>{
  const {field,node,subject,person}=fixture()
  let loads=0,poses=0
  Object.assign(subject,{task:'idle',profile:{appearance:{model:'resident'}}})
  Object.assign(person,{motion(){poses++},complexion(){}})
  const nearby=nearbyDetails(field,async()=>{loads++;return person})
  function step(changes={}){
    field.beginNearby()
    return field.nearby(node,Object.assign(subject,changes),1,{},0)
  }
  node.position.set(0,-160,320)
  assert.equal(step(),undefined)
  node.position.z=-1300
  assert.equal(step(),undefined)
  assert.equal(loads,0)
  node.position.z=-250
  assert.equal(step(),undefined)
  await Promise.resolve()
  const outer=step()
  assert.ok(outer.visible)
  assert.equal(loads,1)
  assert.equal(poses,1)
  for(const key of ['holding','transfer','active','houseCarry','seat','bed','cupMotion','doorAction']){
    assert.equal(step({[key]:true}),undefined)
    assert.equal(outer.visible,false)
    subject[key]=null
  }
  assert.equal(step({task:'serve'}),undefined)
  assert.equal(outer.parent,null)
  assert.equal(step({task:'look',walking:true}),outer)
  assert.equal(loads,1)
  assert.equal(poses,2)
  assert.equal(field.subject,undefined)
  nearby.release('resident')
  assert.equal(outer.parent,null)
  const detail=mountDetail(field,person,subject)
  detail.update(node)
  assert.equal(step(),undefined)
  assert.equal(field.scene.children.length,1)
  assert.equal(field.subject,subject)
  detail.dispose()
  assert.ok(step().visible)
  assert.equal(loads,1)
})

test('estate picking sees the detailed actor at the real lens, then the doorway blocks the very same ray',()=>{
  const {field:{scene},node,subject,person,head}=fixture()
  const eyes=eyeCamera()
  const list={opaque:[{object:head,material:head.material}]}
  const renderer={renderLists:{get:()=>list}}
  const detail=mountDetail(eyes,person,subject)
  node.position.set(0,-185,-175)
  eyes.mount(scene,renderer,[node],[subject],1,{})
  scene.updateMatrixWorld(true)
  assert.equal(node.visible,false)
  assert.equal(eyes.nodes.get(subject.id),detail.root)
  assert.equal(eyes.hit(W/2,H/2).id,subject.id)
  const door=new T.Mesh(new T.BoxGeometry(110,260,8))
  scene.add(door)
  door.position.z=-115
  door.updateMatrixWorld(true)
  list.opaque.push({object:door,material:door.material})
  const obstructing=eyes.hit(W/2,H/2)
  assert.equal(obstructing.object,door)
  assert.equal(obstructed(detail,obstructing,165),true)
  eyes.mount(scene,renderer,[],[],2,{})
  assert.equal(detail.root.visible,false)
  detail.dispose()
  assert.equal(eyes.detail,null)
})
