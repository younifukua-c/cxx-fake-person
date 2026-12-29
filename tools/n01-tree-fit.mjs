// Authoring measurements only. No renderer, map writes, gameplay state or texture decoding.
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {fruitTrees} from '../src/core/orchard-branches.js'
import {bindLeaves,rectangles} from '../src/render/leaf-master.js'

const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8')
const {unitCm}=JSON.parse(read('Unreal/Content/Python/daily_standard.json')).camera
const xyz=([x,up,z])=>{
  if(![x,up,z].every(Number.isFinite)||!(unitCm>0))throw Error('Invalid tree coordinate')
  return [x*unitCm,z*unitCm,up*unitCm]
}
const along=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t)

// Read existing authoring dimensions. If a joint changes, require a new fit review.
function junction(){
  const wood=read('src/render/orchard-wood.js')
  const crown=read('src/render/orchard-canopy.js')
  const bend=wood.match(/const mid=v\(\.\.\.base\)\.lerp\(v\(\.\.\.anchor\),([\d.]+)\)\s+mid\.y\+=([\d.]+)/)
  const shoot=crown.match(/const p=along\(v\(\.\.\.base\),v\(\.\.\.anchor\),([\d.]+)\)\s+spray\(p,/)
  const t=Number(bend?.[1]),rise=Number(bend?.[2]),root=Number(shoot?.[1])
  if(!(0<t&&t<root&&root<1&&Number.isFinite(rise))||!wood.includes('trunk.grow([v(...base),mid,v(...anchor)]'))
    throw Error('Recheck fruit spur path')
  return (base,end)=>{
    const mid=along(base,end,t)
    mid[1]+=rise
    const seat=along(mid,end,(root-t)/(1-t))
    return {shootCm:xyz(seat),chordCm:xyz(along(base,end,root))}
  }
}

// Z up, local to the mature tree. Keep individual fruit keys even for a shared spur.
export function fruitMounts(trees=fruitTrees){
  const locate=junction(),ids=new Set()
  return trees.map(tree=>{
    const joints=new Map(),spurs=[]
    for(const arm of tree.arms){
      if(!tree.trunk.includes(arm.path[0]))throw Error('Detached branch')
      for(const {base,anchor} of arm.spurs){
        if(!arm.path.includes(base)||joints.has(anchor))throw Error('Invalid spur')
        const spur={baseCm:xyz(base),socketCm:xyz(anchor),...locate(base,anchor),fruit:[]}
        joints.set(anchor,spur)
        spurs.push(spur)
      }
    }
    for(const f of tree.fruit){
      const spur=joints.get(f.anchor)
      if(!spur||!f.id||ids.has(f.id)||f.treeId!==tree.id||f.species!==tree.species||
         !(f.anchor[1]>f.height&&Number.isFinite(f.size)&&f.size>0))throw Error('Invalid fruit attachment')
      ids.add(f.id)
      spur.fruit.push({sourceId:f.id,centreCm:xyz([f.dx,f.height,f.dz]),sizeCm:f.size*unitCm})
    }
    return {source:tree.id,species:tree.species,spurs}
  })
}

// UV0 for one complete, ordered current blade. Convert bottom-up source UVs
// to the original top-left texture coordinates, retaining UV0 for the species stencil.
export function leafRegion(atlas,uv){
  if(!Object.hasOwn(rectangles,atlas))throw Error('Unknown leaf sheet')
  const cols=atlas==='orchard'?5:uv.length===9?3:5
  const rows=atlas==='orchard'?6:cols===3?3:7
  if(uv.length!==cols*rows)throw Error('Incompatible blade grid')
  const count=rectangles[atlas].length,slot=Math.floor(uv[0][0]*count)
  const rect=bindLeaves({},atlas).bladeRect.value.slice(slot*4,slot*4+4)
  const [x,y,w,h]=rect
  const sourceUV=uv.map(([u,v],i)=>{
    const s=u*count-slot
    if(!(slot>=0&&slot<count&&s>0&&s<1&&v>0&&v<1)||
       (i%cols&&u<=uv[i-1][0])||(i>=cols&&v<=uv[i-cols][1]))throw Error('Invalid leaf island or orientation')
    return [x+s*w,1-(y+v*h)]
  })
  return {slot,sourceUV}
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  for(const {source,spurs} of fruitMounts()){
    const fruit=spurs.flatMap(s=>s.fruit)
    const h=fruit.map(f=>f.centreCm[2])
    const delta=spurs.map(s=>s.shootCm[2]-s.chordCm[2])
    console.log(source,spurs.length,fruit.length,Math.min(...h).toFixed(2),Math.max(...h).toFixed(2),
      Math.max(...delta).toFixed(4))
  }
}
