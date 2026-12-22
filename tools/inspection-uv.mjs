// Validate and register the UE LOD0 skin atlas against our three exported sculpts.
// Use UV indices, not welded vertex IDs, where the back of the scalp is split.
import {readFileSync,writeFileSync} from 'node:fs'
import {ok,equal} from 'node:assert/strict'
import {join} from 'node:path'
const engine=process.argv[2]
if(!engine)throw Error('Provide the installed UE Engine folder')
const template=join(engine,'Plugins/MetaHuman/MetaHumanAnimator/Content/MeshFitting/Template/mean.obj')
const asset=name=>new URL('../public/art/inspect-'+name+'.json',import.meta.url)
const {skin,shell}=JSON.parse(readFileSync(asset('topology'),'utf8'))
const cells=new Uint16Array(Uint8Array.from(Buffer.from(shell,'base64')).buffer)
const tex=[],corners=new Map(),polygons=new Map(),offsets=new Uint16Array(skin)
let count=0
for(const line of readFileSync(template,'utf8').split(/\r?\n/)){
  if(line.startsWith('vt ')){
    const [,u,v]=line.split(/\s+/).map(Number)
    ok(u>=0&&u<=1&&v>=0&&v<=1)
    tex.push(Math.round(65535*u),Math.round(65535*v))
  }
  if(!line.startsWith('f '))continue
  const polygon=line.trim().split(/\s+/).slice(1).map(item=>item.split('/').slice(0,2).map(n=>+n-1))
  for(let i=0;i<polygon.length;i++){
    const [idx,t]=polygon[i]
    if(!corners.has(idx))corners.set(idx,new Set())
    corners.get(idx).add(t)
    if(!polygons.has(idx))polygons.set(idx,[])
    polygons.get(idx).push({t,ids:polygon.map(([j])=>j)})
  }
}
equal(corners.size,skin)
const chart=new Uint16Array(cells.length)
let unknown=0
for(let i=0;i<cells.length;i++){
  const v=cells[i],a=cells[3*Math.floor(i/3)+(i+1)%3],b=cells[3*Math.floor(i/3)+(i+2)%3]
  const matches=polygons.get(v).filter(({ids})=>ids.includes(a)&&ids.includes(b))
  if(matches.length!==1){unknown++;continue}
  chart[i]=matches[0].t
  if(corners.get(v).size>1)count++
  offsets[v]++
}
equal(unknown,0,'Face triangles must belong to the matching LOD0 UV polygons')
ok(offsets.every(n=>n>0))
const packed=arr=>Buffer.from(new Uint16Array(arr).buffer).toString('base64')
const verts=new Uint16Array(tex.length/2).fill(65535)
for(const [id,uv] of corners)for(const j of uv){
  ok(verts[j]===65535||verts[j]===id)
  verts[j]=id
}
ok(verts.every(id=>id<skin))
writeFileSync(asset('atlas'),JSON.stringify({tex:packed(tex),source:packed(verts),index:packed(chart)})+'\n')
console.log(skin,'vertices,',tex.length/2,'UV points,',count,'seam corners,',chart.length/3,'verified triangles')
