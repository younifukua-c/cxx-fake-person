import * as T from '/three/three.module.js'
import {surface} from './estate-surfaces.js'

const {sin,cos,PI}=Math
const prunus=species=>['cherry','peach','plum'].includes(species)

// Choose the side facing the camera in each seamless scan. Keep the stump
// registered with the removed tree, including the grain below a saw cut.
const grainOrigins={
  fuji:[.61,.23],golden:[.17,.31],bartlett:[.78,.02],
  cherry:[.43,.32],peach:[.86,.21],plum:[.28,.03]
}

// Share texture objects through surface(), but give each scene its own
// materials. The wind and shadow passes add scene-local uniforms to them.
export function orchardBark(species){
  const key=prunus(species)?'orchard-bark-sakura':'orchard-bark-brown'
  const mat=surface(key,{normal:1,rough:1})
  mat.name=key
  mat.userData.windKind='orchard'
  return mat
}

// Interpolate between existing joints, retaining every support, pruning
// point and stem. Do not add rings to the many thin fruit-bearing spurs.
function centres(path,widths){
  if(widths[0]<3||path.length<3)return path.map((p,i)=>({p,r:widths[i]}))
  const spine=new T.CatmullRomCurve3(path)
  const rings=[{p:path[0],r:widths[0]}]
  for(let i=1;i<path.length;i++){
    const span=path[i].distanceTo(path[i-1])
    const steps=Math.min(9,Math.ceil(span/(widths[i-1]>10?9:16)))
    for(let j=1;j<=steps;j++){
      const t=j/steps
      const p=j===steps?path[i]:spine.getPoint((i-1+t)/(path.length-1))
      const r=T.MathUtils.lerp(widths[i-1],widths[i],t)
      rings.push({p,r})
    }
  }
  return rings
}

function contour(angle,r,along,phase,foot){
  const turn=phase+along*.012
  const flute=sin(angle*3+turn)*.059+cos(angle*5-turn*.37)*.042
  const rib=cos(angle*9-turn)*.024+sin(angle*14+turn*.3)*.015
  // The lower courses swell out towards the visible roots. Taper this
  // extra relief before the first load-bearing branch.
  const flare=foot?Math.max(0,1-along/42)*Math.max(0,cos(6*angle+phase))**3:0
  const ridge=rib*T.MathUtils.smoothstep(r,5,10)
  return r*(1+flute+ridge+.22*flare)
}

function smoothSeams(geo,seams){
  const n=geo.attributes.normal
  const smooth=new T.Vector3(),right=new T.Vector3()
  for(const [a,b] of seams){
    smooth.fromBufferAttribute(n,a).add(right.fromBufferAttribute(n,b)).normalize()
    n.setXYZ(a,smooth.x,smooth.y,smooth.z)
    n.setXYZ(b,smooth.x,smooth.y,smooth.z)
  }
}

// Poly Haven Bark Brown 02 and Sakura Bark cover 1 and 1.6 m respectively.
// The orchard uses 8 mm per unit. Project a consistent section of the scan
// around the cambium and place its UV cut on the side away from the camera.
export function limbs(species,id){
  const period=prunus(species)?200:125
  const [originU,originV]=grainOrigins[id]??[.52,.24]
  const xyz=[],uv=[],index=[],seams=[],bearing=[]
  function grow(path,widths,n,hasFruit=false){
    const rings=centres(path,widths)
    const foot=widths[0]>15&&path[0].y<=0
    const sawn=foot&&widths.at(-1)>12
    const sides=foot?32:widths[0]>8?16:widths[0]>4?10:n
    const origin=path[0]
    const phase=.0831*origin.x+.046*origin.y+.077*origin.z+originU*2*PI
    const start=path[1]
    const u=foot?originU:start.x*.031+start.z*.058+origin.y*.029
    const v=foot?originV:start.y*.083+phase
    const normal=new T.Vector3(0,-.45,-.89)
    const tangent=new T.Vector3(),cross=new T.Vector3(),point=new T.Vector3()
    let along=0
    for(let j=0;j<rings.length;j++){
      const {p,r}=rings[j]
      const prev=rings[j-1]?.p??p
      tangent.subVectors(rings[j+1]?.p??p,prev).normalize()
      const rim=sawn&&j===rings.length-1
      if(rim)tangent.set(0,1,0)
      if(Math.abs(normal.dot(tangent))>.985){
        if(Math.abs(tangent.x)<.9)normal.set(1,0,0)
        else normal.set(0,0,1)
      }
      cross.crossVectors(tangent,normal).normalize()
      normal.crossVectors(cross,tangent)
      along+=p.distanceTo(prev)
      const base=xyz.length/3
      seams.push([base,base+sides])
      for(let k=0;k<=sides;k++){
        const angle=k===sides?0:k*2*PI/sides
        // The independently shaded end grain must cover the complete rim.
        const radius=rim?r:contour(angle,r,along,phase,foot)
        point.copy(p).addScaledVector(normal,radius*cos(angle)).addScaledVector(cross,radius*sin(angle))
        xyz.push(point.x,point.y,point.z)
        bearing.push(hasFruit?1:0)
        uv.push(u+2*PI*(k/sides-.5)*r/period,v+along/period)
        const i=base+k
        if(j&&k)index.push(i-sides-2,i-sides-1,i-1,i-1,i-sides-1,i)
      }
    }
  }
  function mesh(){
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geometry.setAttribute('fruitWood',new T.Uint8BufferAttribute(bearing,1))
    geometry.setIndex(index)
    geometry.computeVertexNormals()
    smoothSeams(geometry,seams)
    return geometry
  }
  return {grow,mesh}
}
