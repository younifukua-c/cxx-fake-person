import * as T from '/three/three.module.js'

// One plant can span several instance batches. The rule layer supplies
// stable IDs and never needs to know the order of any GPU buffer.
const yards=new WeakMap()
function register(yard,id,mesh,index,base){
  if(!yards.has(yard))yards.set(yard,{slots:new Map(),altered:new Map()})
  const state=yards.get(yard)
  // Most clumps are a single instance. Store only extra links for plants
  // whose stem, blades, petals or shadow occupy another material batch.
  state.slots.set(id,{mesh,index,base,next:state.slots.get(id)})
  state.altered.delete(id)
  state.revision=-1
}

export function attachPlant(yard,site,matrix,base){
  matrix.onInstance=(mesh,i)=>register(yard,site.id,mesh,i,base)
}
export function attachLawn(yard,mesh,ids){
  for(let i=0;i<ids.length;i++)register(yard,ids[i],mesh,i)
}

export function rollingGrass(yard){
  const ids=[]
  return {
    add(id,mesh,i){
      ids.push(id)
      register(yard,id,mesh,i)
    },
    clear(){
      const state=yards.get(yard)
      for(const id of ids){
        state.slots.delete(id)
        state.altered.delete(id)
      }
      ids.length=0
    }
  }
}

// Compress along the local vertical about the root. Leave blade spread
// intact and push the overhanging tips in the actual direction of travel.
export function bendPlant(matrix,color,mark,base){
  if(mark.pulled||mark.wash>=1){
    const e=matrix.elements,x=e[12],y=e[13],z=e[14]
    matrix.makeScale(.0001,.0001,.0001).setPosition(x,y-60,z)
    return
  }
  const e=matrix.elements,wear=mark.wear
  const flex=Math.max(mark.bend*.88,wear*.79)
  const root=base??e[13]
  for(let k=0;k<=12;k+=4){
    const delta=(e[k+1]-(k===12?root:0))*flex
    e[k]+=delta*mark.dx
    e[k+1]-=delta
    e[k+2]+=delta*mark.dz
  }
  // Fresh pressure bends the blades. Only sustained tissue loss dries
  // their colour, leaving visible straw even after the roots die.
  const dry=T.MathUtils.smoothstep(wear,.12,.99)
  color.r*=1+dry*.93
  color.g*=1-dry*.55
  color.b*=1-dry*.8
  // Water drags the flattened blades together, then covers them in silt.
  // Retain enough spread to see fragments that settle along the way.
  if(mark.wash){
    const {dx,dz,drop}=mark.runoff,f=mark.wash,cover=f*f
    for(let k=0;k<12;k+=4){
      e[k]*=1-.63*cover
      e[k+1]*=1-cover
      e[k+2]*=1-.63*cover
    }
    e[12]+=dx*f
    e[13]-=drop*f+3.5*cover
    e[14]+=dz*f
    color.multiplyScalar(1-.58*cover)
  }
}

const pose=new T.Matrix4(),tint=new T.Color()
// Merge dirty spans also while the tile is culled. A queue of per-frame
// ranges would otherwise grow for as long as a recovering stand is hidden.
function upload(attribute,index){
  const n=attribute.itemSize,start=index*n,range=attribute.updateRanges[0]
  if(range){
    const end=Math.max(range.start+range.count,start+n)
    range.start=Math.min(start,range.start)
    range.count=end-range.start
  }else attribute.addUpdateRange(start,n)
  attribute.needsUpdate=true
}
function apply(slot,mark){
  const {mesh,index,base}=slot
  if(!slot.original){
    mesh.getMatrixAt(index,pose)
    mesh.getColorAt(index,tint)
    slot.original=[...pose.elements,tint.r,tint.g,tint.b]
  }
  pose.fromArray(slot.original)
  tint.fromArray(slot.original,16)
  if(mark)bendPlant(pose,tint,mark,base)
  else slot.original=null
  mesh.setMatrixAt(index,pose)
  mesh.setColorAt(index,tint)
  upload(mesh.instanceMatrix,index)
  upload(mesh.instanceColor,index)
}

export function plantChange(m){
  if(!m)return -2
  if(m.pulled||m.wash>=1)return -1
  if(m.wash)return -3-Math.round(m.wash*512)
  return (Math.round(m.bend*255)*256+Math.round(m.wear*255))*1024+
    Math.round((Math.atan2(m.dz,m.dx)+Math.PI)*100)
}

export function updatePlants(yard,life){
  const state=yards.get(yard)
  if(!state)return
  const field=life?.trampled
  if(state.last===field&&state.revision===field?.revision)return
  const {slots,altered}=state
  const marks=field?.marks
  for(const id of altered.keys()){
    if(marks?.[id])continue
    for(let slot=slots.get(id);slot;slot=slot.next)apply(slot,null)
    altered.delete(id)
  }
  if(field)for(const id in marks){
    const m=marks[id]
    const list=slots.get(id)
    if(!list)continue
    const key=plantChange(m)
    if(state.last===field&&altered.get(id)===key)continue
    altered.set(id,key)
    for(let slot=list;slot;slot=slot.next)apply(slot,m)
  }
  state.last=field
  state.revision=field?.revision
}
