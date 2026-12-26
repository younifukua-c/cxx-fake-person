// Inspect the exported take, including its inverse bind matrices, without a renderer.
import {readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {Matrix4,Vector3,Quaternion} from 'three'

const root=process.env.UE_PINEVEIL_OUTPUT||'E:/temp/Pineveil/ManorLight/Unreal'
const table=process.argv.includes('--table')
const name=table?'Table':'Father'
const take=JSON.parse(await readFile(join(root,name+'.json')))
const file=await readFile(join(root,name+'.glb'))
const start=20+file.readUInt32LE(12)
const doc=JSON.parse(file.subarray(20,start))
const clip=doc.animations[0],skin=doc.skins[0]
function data(id){
  const a=doc.accessors[id],block=doc.bufferViews[a.bufferView]
  const Type=a.componentType===5126?Float32Array:Uint16Array
  const size={SCALAR:1,VEC3:3,VEC4:4,MAT4:16}[a.type]
  assert(!a.sparse&&(!block.byteStride||block.byteStride===Type.BYTES_PER_ELEMENT*size))
  return new Type(file.buffer,file.byteOffset+start+8+block.byteOffset+(a.byteOffset||0),a.count*size)
}
const attributes=doc.meshes[0].primitives[0].attributes
const xyz=data(attributes.POSITION),ids=data(attributes.JOINTS_0),weights=data(attributes.WEIGHTS_0)
const inverses=data(skin.inverseBindMatrices)
const parent=[]
const joints=doc.nodes.map(({name,translation,rotation,scale,children},id)=>{
  for(const child of children||[])parent[child]=id
  const p=new Vector3(...(translation||[0,0,0])),q=new Quaternion(...(rotation||[0,0,0,1]))
  const s=new Vector3(...(scale||[1,1,1])),world=new Matrix4()
  return {name,p,q,s,world}
})
const byName=Object.fromEntries(joints.map(joint=>[joint.name,joint]))
const sets=skin.joints.map((id,i)=>({
  joint:joints[id],inverse:new Matrix4().fromArray(inverses,i*16),points:[]
}))
for(let i=0;i<xyz.length/3;i++){
  assert.equal(weights[i*4],1)
  const {joint,inverse,points}=sets[ids[i*4]]
  if(joint.name.startsWith('Boot_'))points.push(new Vector3().fromArray(xyz,i*3).applyMatrix4(inverse))
}
const soles=sets.filter(s=>s.points.length)
assert.equal(soles.length,2)
const tracks=clip.channels.map(({sampler,target})=>{
  const {input,output}=clip.samplers[sampler]
  assert.equal(doc.accessors[input].count,take.frames)
  assert.equal(doc.accessors[output].count,take.frames)
  const key=target.path==='rotation'?'q':'p'
  return {values:data(output),object:joints[target.node][key],stride:key==='q'?4:3}
})
let low=Infinity,high=-Infinity,contact=0,gripError=0,restError=0,lift=0
const rigScale=byName.Head.p.y/412
for(let frame=0;frame<take.frames;frame++){
  for(const {values,object,stride} of tracks)object.fromArray(values,stride*frame)
  for(const [id,{world,p,q,s}] of joints.entries()){
    world.compose(p,q,s)
    if(parent[id]!=null)world.premultiply(joints[parent[id]].world)
  }
  let y=Infinity
  for(const {joint,points} of soles){
    const m=joint.world.elements
    for(const v of points)y=Math.min(y,m[1]*v.x+m[5]*v.y+m[9]*v.z+m[13])
  }
  low=Math.min(y,low);high=Math.max(y,high)
  const mug=byName.EnamelCup.world
  const wrist=new Vector3(-70,31,-47).multiplyScalar(rigScale).applyMatrix4(mug)
  if(!table||frame>=3*take.fps&&frame<=7.4*take.fps){
    gripError=Math.max(gripError,wrist.distanceTo(new Vector3().setFromMatrixPosition(byName.Hand_R.world)))
  }
  if(table){
    // Measure the baked clip in cm, after the same scale and translation as the UE actor.
    const point=new Vector3().setFromMatrixPosition(mug).multiplyScalar(take.scale*100)
    const world=new Vector3(point.x,point.z,point.y).add(new Vector3(...take.start))
    const target=new Vector3(...take.tableCm)
    lift=Math.max(lift,world.z-target.z)
    if(frame<=3*take.fps||frame>=7.4*take.fps)restError=Math.max(restError,world.distanceTo(target))
  }
  const rim=new Vector3(0,60,-29).multiplyScalar(rigScale).applyMatrix4(mug)
  const mouth=new Vector3(0,15,88).multiplyScalar(rigScale).applyMatrix4(byName.Head.world)
  if(rim.distanceTo(mouth)<.012)contact++
}
console.log({minimumSoleMetres:low,highestSupportMetres:high,lipContactFrames:contact,maxGripErrorMetres:gripError})
assert(low>-.012&&high<.02,'Sole fails to remain grounded')
assert(contact>=12,'Cup never held at mouth')
assert(gripError<.004,'Wrist has separated from handle')
if(table){
  console.log({restErrorCm:restError,heightAboveTableCm:lift})
  assert(restError<.05,'Cup is sliding on the table')
  assert(lift>30&&lift<75,'Cup failed to lift from the table')
  await writeFile(join(root,'Table.verified'),createHash('sha256').update(file).digest('hex'))
}
