// Offline build from local UE editing previews. Emit only the aligned
// differences used by the two editable shapes. No DNA or source actors.
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {join} from 'node:path'

const dir=process.argv[2]
assert.match(dir??'',/^E:[/\\]/i)
const art=new URL('../public/art/',import.meta.url)
const read=file=>JSON.parse(readFileSync(file,'utf8'))
const vertexData=name=>read(join(dir,name+'.json'))
const base=read(new URL('inspect-gu.json',art))
const {skin,shell}=read(new URL('inspect-topology.json',art))
const verts=new Int16Array(Uint8Array.from(Buffer.from(base.xyz,'base64')).buffer)
const triangles=vertexData('indices')
const face=[]
for(let i=0;i<triangles.length;i+=3){
  if(triangles[i]<skin)face.push(triangles[i],triangles[i+1],triangles[i+2])
}
assert.deepEqual(Buffer.from(new Uint16Array(face).buffer),Buffer.from(shell,'base64'))
function aligned(name){
 const p=vertexData(name)
 assert.equal(p.length,33845)
 const eyes=[28955,29725].map(start=>{
   const group=p.slice(start,start+770)
   return [0,1,2].map(i=>{
     const coords=group.map(v=>v[i])
     return (Math.min(...coords)+Math.max(...coords))*.5
   })
 })
 const up=(eyes[0][2]+eyes[1][2])*.5,front=(eyes[0][1]+eyes[1][1])*.5
 const toRig=([x,y,z])=>[x*10.35,83+(z-up)*10.35,62+(y-front)*10.35]
 const offset=eyes.map((v,i)=>toRig(v).map((n,j)=>n-base.eyes[i][j]))
 return p.slice(0,skin).flatMap(v=>{
   const xyz=toRig(v)
   // Register each socket to its own globe before mixing eyelid shapes.
   const [x,y,z]=xyz
   const radius=Math.hypot((Math.abs(x)-33)/22,(y-83)/14,(z-66)/25)
   const t=Math.max(0,Math.min(1,2.02-radius))
   return xyz.map((n,j)=>n-offset[+(x<0)][j]*t*t*(3-2*t))
 })
}
function blend(sources){
 const layers=Object.entries(sources).map(([key,n])=>[aligned(key),n])
 assert.equal(layers.reduce((s,[,n])=>s+n,0),100)
 const delta=new Int16Array(skin*3)
 for(let i=0;i<delta.length;i++){
   const n=layers.reduce((s,[a,w])=>s+w*a[i],0)-verts[i]
   assert.ok(Number.isFinite(n)&&Math.abs(n)<10000)
   delta[i]=Math.round(n)
 }
 return Buffer.from(delta.buffer).toString('base64')
}
const data={count:skin,rounded:blend({Bo:94,Kelvin:6}),angular:blend({Lorenzo:54,Orlando:31,Victor:15})}
writeFileSync(new URL('study-contours.json',art),JSON.stringify(data)+'\n')
