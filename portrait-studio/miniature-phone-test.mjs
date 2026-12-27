import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
import * as T from 'three'
registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':
  id.startsWith('/studio/')?new URL(id.slice(8),import.meta.url).href:id,ctx)})
const {actorRig}=await import('../src/render/actor-rig.js')
const {newHousehold}=await import('../src/core/household.js')
const {sleeves}=await import('../src/render/miniature-costume.js')
const {form,batchParts}=await import('../src/render/sculpt.js')
const {miniaturePhone}=await import('../src/render/miniature-phone.js')
const {stepPhone}=await import('../src/core/phone-actions.js')

const box=new T.Box3(new T.Vector3(-27.5,-55,-3.9),new T.Vector3(27.5,55,3.9))
const tri=new T.Triangle(),relative=new T.Matrix4()
const seen=new Set(),errors={}
let frames=0
function check(node,device,label,frame){
  const {index,attributes:{position}}=node.geometry
  relative.copy(device.matrixWorld).invert().multiply(node.matrixWorld)
  const points=Array.from({length:position.count},(_,i)=>new T.Vector3().fromBufferAttribute(position,i).applyMatrix4(relative))
  for(let i=0;i<index.count;i+=3){
    tri.set(points[index.getX(i)],points[index.getX(i+1)],points[index.getX(i+2)])
    if(!box.intersectsTriangle(tri))continue
    errors[label]??={first:frame,count:0}
    errors[label].count++
    break
  }
}
for(const variant of ['normal','explicit'])for(const side of ['left','right']){
  const world=newHousehold(0,true)
  world.tick(.04)
  const p=world.people.gu.person
  p.phoneHand=side
  if(variant==='explicit')p.effect={...p.effect,swappedHands:true,fingers:6,crookedThumb:true}
  const touches={tap:[],swipe:[]}
  const id=p.profile.appearance.model
  const rig=actorRig(new T.Group(),id)
  const hands=rig.limbs.map(l=>sleeves(l,id,{cut:(parent,key,rows)=>form(parent,new T.MeshBasicMaterial(),rows)}))
  batchParts(rig.root)
  const fit=miniaturePhone(rig,hands)
  const index=side==='left'?1:0
  const {palm,thenar,digits}=hands[index]
  const rest=palm.geometry.attributes.position.array.slice()
  for(let f=0;f<256;f++){
    p.elapsed+=1/24
    p.gesture=f<147?'phone':null
    stepPhone(p,1/24)
    fit.prepare(p.effect)
    rig.update(p,1/24)
    fit.finish()
    rig.root.updateMatrixWorld(true)
    const device=rig.handset
    if(!device.visible)continue
    frames++
    seen.add(p.phonePose.phase)
    assert.equal(device.parent,rig.limbs[index].hand)
    assert.equal(digits[4].pad.parent.visible,variant==='explicit')
    assert.equal(Math.sign(device.parent.scale.z),variant==='explicit'?-1:1)
    check(palm,device,side+' palm',f)
    check(thenar.children[0],device,side+' thumbnail',f)
    check(thenar,device,side+' thumb',f)
    if(variant==='normal'&&p.phonePose.press>.95&&touches[p.phonePose.phase]){
      const point=new T.Vector3(),skin=thenar.geometry.attributes.position
      let closest
      for(let i=0;i<skin.count;i++){
        point.fromBufferAttribute(skin,i).applyMatrix4(relative)
        if(Math.abs(point.x)<26&&point.z>0&&(!closest||point.z<closest.z))closest=point.clone()
      }
      assert.ok(closest&&closest.z<5,'Thumb must meet the screen during contact')
      touches[p.phonePose.phase].push(closest.y)
    }
    for(const [j,{pad,plate}] of digits.entries()){
      if(!pad.parent.visible)continue
      check(pad,device,side+' pad '+j,f)
      check(plate,device,side+' nail '+j,f)
    }
  }
  assert.deepEqual(palm.geometry.attributes.position.array,rest)
  assert.ok(digits.every(d=>d.plate.matrixAutoUpdate))
  if(variant==='normal'){
    assert.ok(touches.tap.length>0)
    assert.ok(Math.max(...touches.swipe)-Math.min(...touches.swipe)>12)
  }
}
console.log({frames,seen,errors})
assert.ok(frames>200&&seen.has('present')&&seen.has('swipe')&&seen.has('tap'))
assert.deepEqual(errors,{})
