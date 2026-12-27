import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
import * as T from 'three'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {actorRig}=await import('../src/render/actor-rig.js')
const {newHousehold}=await import('../src/core/household.js')
const {sleeves,dress,miniatureLeg}=await import('../src/render/miniature-costume.js')
const {form,batchParts}=await import('../src/render/sculpt.js')
const {miniatureGrip}=await import('../src/render/miniature-grip.js')
const {huntingProp}=await import('../src/render/hunting-prop.js')
const world=newHousehold(0,true),p=world.people.dad.person
const id=p.profile.appearance.model
const rig=actorRig(new T.Group(),id)
const {limbs,rifle,root}=rig
const clothes={cut:(parent,key,rows,sign,fold=.036)=>{
  const garment=form(parent,new T.MeshBasicMaterial(),rows,fold)
  garment.name=key
  return garment
}}
rig.drape=dress(rig.spine,rig.pelvis,id,clothes)
const shoes=limbs.map(limb=>miniatureLeg(limb,clothes))
const hands=limbs.map(limb=>sleeves(limb,id,clothes))
batchParts(root)
huntingProp(rifle)
const fit=miniatureGrip(rig,hands)
const relative=new T.Matrix4(),v=new T.Vector3()
const errors={},counts={},points=[]
let f=0,nearest,worstGap=0
function violation(label,d){
  if(d<=0)return
  counts[label]=(counts[label]??0)+1
  if(d>(errors[label]?.d??0))errors[label]={d:+d.toFixed(2),f,at:v.toArray().map(Math.round)}
}
function measure(node,part,check){
  const pos=node.geometry.attributes.position
  relative.copy(part.matrixWorld).invert().multiply(node.matrixWorld)
  for(let i=0;i<pos.count;i++){
    v.fromBufferAttribute(pos,i).applyMatrix4(relative)
    points[i]??=new T.Vector3()
    points[i].copy(v)
    check(v.x,v.y,v.z)
  }
  // Ring caps and knuckle edges can cut through a corner even when
  // their endpoints clear it. Also sample edges and triangle centres.
  if(part!==rifle||f%6&&!(f>410&&f<470||f>3100&&f<3200))return
  const indices=node.geometry.index.array
  for(let i=0;i<indices.length;i+=3){
    const a=points[indices[i]],b=points[indices[i+1]],c=points[indices[i+2]]
    v.copy(a).add(b).add(c).divideScalar(3);check(v.x,v.y,v.z)
    v.lerpVectors(a,b,.5);check(v.x,v.y,v.z)
    v.lerpVectors(b,c,.5);check(v.x,v.y,v.z)
    v.lerpVectors(a,c,.5);check(v.x,v.y,v.z)
  }
}
// Independent sections inside the actual prop solids. A grip socket can
// be exactly correct while all five fingertips still pass through steel.
function check(name,node){
  measure(node,rifle,(x,y,z)=>{
    if(name.startsWith('holding')&&!name.endsWith('cuff')){
      if(x>=-55&&x<=32)nearest=Math.min(nearest,Math.hypot(Math.max(0,-y-11,y-22),Math.max(0,Math.abs(z)-18)))
      if(x>=34&&x<140)nearest=Math.min(nearest,Math.hypot(Math.max(0,-y-10,y-14),Math.max(0,Math.abs(z)-16)))
      if(x>25&&x<295)nearest=Math.min(nearest,Math.hypot(y-19,z)-9)
    }
    if(x>=-55&&x<=32)violation(name+' receiver',Math.min(y+8,21-y,17-Math.abs(z)))
    if(x>=34&&x<140)violation(name+' wood',Math.min(y+6,11-y,15-Math.abs(z)))
    if(x>25&&x<295)violation(name+' steel',8.85-Math.hypot(y-19,z))
    if(x>=-235&&x<-56){
      const top=x<-118?19:Math.max(11,19-(x+118)*.31)
      const bottom=Math.min(-7,-8+(x+103)*.24)
      violation(name+' stock',Math.min(top-y,y-bottom,16-Math.abs(z)))
    }
  })
}
const tunic=root.getObjectByName('body')
const base=hands[1].palm.geometry.attributes.position.array.slice()
for(f=1;f<=54*60;f++){
  world.tick(1/60)
  rig.update(p,1/60)
  if(!process.argv.includes('--baseline')){
    rig.pelvis.updateMatrix()
    shoes.forEach((plant,i)=>plant(p.gait.legs[i].lift))
    fit()
  }
  root.updateMatrixWorld(true)
  nearest=Infinity
  for(const [index,{palm,thenar,digits,cuff}] of hands.entries()){
    const side=index?'holding':'free'
    let sole=Infinity
    measure(limbs[index].boot.getObjectByName('outsole'),root,(x,y)=>{sole=Math.min(sole,y)})
    violation(side+' sole',(p.gait.legs[index].lift===0?Math.abs(sole):-sole)-.001)
    check(side+' palm',palm)
    check(side+' thumb',thenar)
    check(side+' thumbnail',thenar.children[0])
    for(const part of cuff)check(side+' cuff',part)
    for(const {pad,plate} of digits.slice(0,4)){
      check(side+' nail',plate)
      check(side+' finger',pad)
      measure(pad,limbs[index].thigh,(x,y,z)=>{
        if(y<-25&&y>-299)violation(side+' thigh',1-Math.hypot(x/52,z/60))
      })
    }
    measure(tunic,limbs[index].thigh,(x,y,z)=>{
      if(y<-25&&y>-220&&z>0)violation('hem',1-Math.hypot(x/61,z/70))
    })
  }
  worstGap=Math.max(worstGap,nearest)
}
console.log(JSON.stringify({counts,errors,worstGap}))
rifle.visible=false
fit()
assert.deepEqual(hands[1].palm.geometry.attributes.position.array,base)
assert.ok(hands.every(h=>h.digits.every(d=>d.plate.matrixAutoUpdate)))
if(process.argv.includes('--baseline')){
  assert.ok(counts['holding palm receiver']&&counts['free finger stock'])
  console.log('PASS reproduced the old grip intersections')
  process.exit(0)
}
assert.deepEqual(Object.keys(errors),[])
assert.ok(worstGap<3.5,'Hand lost contact with the prop')
console.log('PASS carrying, standing, walking, returning, release')
