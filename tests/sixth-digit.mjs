import {registerHooks} from 'node:module'
import {readFile} from 'node:fs/promises'
import {strict as assert} from 'node:assert'
import * as T from 'three'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {handsetGrip}=await import('../portrait-studio/phone-grip.js')
const {sixDigitMesh}=await import('../portrait-studio/sixth.js')
const {handControls}=await import('../portrait-studio/hands.js')
const {mountPhone}=await import('../src/render/inspection-gesture.js')
const source=JSON.parse(await readFile(process.env.WRIST_MESH||'E:/temp/Pineveil/Studio/wrist.json'))
const mesh=sixDigitMesh(source)
const pos=new T.Float32BufferAttribute(mesh.xyz,3)
const device=mountPhone(new T.Group(),1),pose=handsetGrip(pos,mesh,device,1)
const points=Array.from({length:pos.count},(_,i)=>new T.Vector3().fromBufferAttribute(pos,i))
const ray=new T.Ray(),hit=new T.Vector3()
function crosses([p,q,r],[a,b,c]){
 for(const [start,end] of [[p,q],[q,r],[r,p]]){
   ray.origin.copy(start)
   ray.direction.subVectors(end,start).normalize()
   if(ray.intersectTriangle(a,b,c,false,hit)&&hit.distanceToSquared(start)>1e-9&&
     hit.distanceToSquared(start)<start.distanceToSquared(end)-1e-9)return true
 }
 return false
}

// Count welded edges before motion. The wrist is the only allowed opening.
const edges=new Map(),faces=[],weld=new Map()
const ids=points.map((p,i)=>{
 const key=p.toArray().join(',')
 if(!weld.has(key))weld.set(key,i)
 return weld.get(key)
})
for(let i=0;i<mesh.index.length;i+=3){
 const indices=mesh.index.slice(i,i+3)
 const keys=indices.map(j=>ids[j])
 for(let k=0;k<3;k++){
   const a=keys[k],b=keys[(k+1)%3]
   if(!edges.delete(b+' '+a))edges.set(a+' '+b,[a,b])
 }
 faces.push({i,tri:indices.map(j=>points[j]),keys,box:new T.Box3(),added:i>=mesh.kept.length})
}
for(const [a,b] of edges.values())assert.ok(points[a].y>20&&points[b].y>20,'unexpected opening at '+a+','+b)
const turn=new T.Quaternion()
for(let frame=0;frame<=20;frame++){
 pose(frame/20,turn)
 points.forEach((p,i)=>p.fromBufferAttribute(pos,i))
 for(let j=0;j<points.length;j++)assert.ok(points[j].equals(points[ids[j]]),'detached edge '+j)
 for(const f of faces)f.box.setFromPoints(f.tri)
 faces.sort((a,b)=>a.box.min.z-b.box.min.z)
 for(let i=0;i<faces.length;i++){
   const a=faces[i]
   for(let j=i+1;j<faces.length&&faces[j].box.min.z<=a.box.max.z;j++){
     const b=faces[j]
     if(!(a.added||b.added)||!a.box.intersectsBox(b.box)||a.keys.some(k=>b.keys.includes(k)))continue
     if(crosses(a.tri,b.tri)||crosses(b.tri,a.tri))
       assert.fail('digit intersection at step '+frame+' '+JSON.stringify([a.keys,b.keys]))
   }
 }
}
// Reuse one actor as the game does. A change of finger count must not
// undo a mirrored wrist or leave a hidden duplicate hand in the hit test.
const neutral=new Proxy({},{get:()=>0})
for(const sign of [-1,1]){
 const hand=new T.Group()
 hand.position.x=sign*8
 const joints=Array.from({length:5},()=>{
   const j=new T.Group()
   j.position.y=-42;hand.add(j)
   return j
 })
 const controls=handControls(hand,{mesh:source,map:null,normalMap:null,roughnessMap:null})
 controls.set(neutral,{pigment:'base',texture:'original'})
 const device=mountPhone(new T.Group(),sign)
 for(const count of [5,6,5,6]){
   hand.scale.z=-1
   joints[4].visible=count===6
   controls.pose()
   const visible=hand.children.filter(o=>o.isMesh&&o.visible)
   assert.equal(visible.length,1)
   assert.equal(hand.scale.z,-1)
   const {position,tendon}=visible[0].geometry.attributes
   assert.equal(position.count,count===6?mesh.xyz.length/3:source.xyz.length/3)
   const rest=position.array.slice()
   if(count===6){
     for(let i=0;i<position.count;i++)assert.equal(tendon.getX(i),tendon.getX(ids[i]))
   }
   for(const amount of [.25,.5,.75,1,0])hand.userData.holdPhone(device,amount)
   assert.deepEqual(position.array,rest)
 }
}
console.log('PASS wrist opening only, welded web, no sixth finger intersections across 21 grip poses, actor reuse')
