import * as T from '/three/three.module.js'
import {noise} from './garden-craft.js'
import {finishSurface} from './estate-surfaces.js'
import {roofLift} from '../core/home-scale.js'
import {entrance} from './entry-bay.js'

function courses(seed){
  const rng=noise(seed)
  const xyz=[],uv=[],rgb=[],indices=[]
  const color=new T.Color()
  function quad(corners,shade,offset,depth){
    const i=xyz.length/3
    for(const [j,pt] of corners.entries()){
      xyz.push(...pt)
      uv.push(offset+(j===0||j===3?0:.116),depth+(j<2?0:.114))
      const k=shade*(j<2?1:.77)
      rgb.push(color.r*k,color.g*k,color.b*k)
    }
    indices.push(i,i+1,i+2,i,i+2,i+3)
  }
  // A broken lower lip makes the thickness of the courses visible.
  // Trim both ends against the hip instead of leaving stepped box corners.
  function face(rows,limits,point,weather){
    for(let row=0;row<rows;row++){
      const t=row/rows,b=(row+1)/rows
      const [l,r]=limits(t),[lo,hi]=limits(b)
      const pitch=20.3
      for(let x=Math.floor(Math.min(l,lo)/pitch)*pitch-row%2*pitch/2;x<Math.max(r,hi);){
        const end=x+pitch+2.6*(rng()-.5)
        if(end<=Math.min(l,lo)){x=end;continue}
        const x0=T.MathUtils.clamp(x,l,r),x1=T.MathUtils.clamp(end,l,r)
        const a0=T.MathUtils.clamp(x,lo,hi),a1=T.MathUtils.clamp(end,lo,hi)
        const tilt=rng()*.57,lip=1.42+tilt
        const A=point(x0,t,lip),B=point(x1,t,lip+rng()*.31)
        const C=point(a1,b,.23),D=point(a0,b,.23)
        const u=rng(),v=row*.157+rng()*.56
        const stain=Math.sin(x/41+row*.29)+Math.cos(x*.063-row*.37)
        const shade=(.78+.41*rng())*(1-.083*stain)*(weather?weather(...A):1)
        color.setHex(0x8d8e8d).lerp(moss,Math.max(0,stain+rng()*.67-1.5)*.65)
        quad([A,B,C,D],shade,u,v)
        const drop=pt=>[pt[0],pt[1]-3.1,pt[2]]
        quad([drop(A),drop(B),B,A],shade*.72,u,v)
        quad([B,drop(B),drop(C),C],shade*.34,u,v)
        x=end
      }
    }
  }
  const moss=new T.Color(0x938f74)
  return {face,build:(p,name)=>mountSlates(p,name,xyz,uv,rgb,indices)}
}

export function porchSlates(a,canopy){
  const {face,build}=courses(4189)
  const run=165*Math.cos(.4),rise=165*Math.sin(.4)
  for(const s of [-1,1]){
    face(10,()=>[-134,134],(u,t,h)=>[s*run*(1-t),272-rise*(1-t)+h,-s*u])
    a.beam(canopy,'wood',0x594234,s*run/2,269-rise/2,0,165,4,268,0,0,-s*.4)
  }
  build(canopy,'Porch slate')
}

// Roof coordinates are local to FarmhouseFront. Each hip shares an edge
// with its neighbour. The parlour ridge ends where it meets the main pitch.
export function slateRoof(a,p,length,peak){
  const {face,build}=courses(9137)
  const {rod,beam}=a
  const left=-19,right=length+19,eave=57,run=406,hip=287
  const base=228,high=411,ridge=eave-run,far=ridge-run
  const verge=198,crown=345,valley=(crown-base)*run/(high-base)
  // Darkened slate and lead at the stack and the attic window. Measure in
  // roof space so the weathering stays attached through a cutaway.
  const attic=164,stack=peak+359
  function weather(x,y,z){
    const below=Math.max(0,z+193)
    const vent=Math.abs(x-stack+10)
    const damp=.34*Math.exp(-Math.max(0,vent-33)/24-Math.abs(z+193)/80)
    const streaks=.16*Math.exp(-Math.abs(vent-36)/14-below/182)
    const ledge=.55*Math.exp(-Math.max(0,Math.abs(x-attic+10)-54)/18-Math.abs(z+43)/38)
    return 1-damp-streaks-ledge
  }
  const bed=base+(eave+193)*(high-base)/run
  beam(p,'iron',0x585757,stack,bed+2,-193,87,7,81,Math.atan2(high-base,run))
  beam(p,'iron',0x715c4d,stack,bed+12,-193,71,19,59,Math.atan2(high-base,run))
  for(const s of [-1,1]){
    // Front and rear roof planes, and the two hipped ends.
    const x=s<0?left:right
    // Split along both valleys. Carrying the front courses through the
    // gable would put the eaves through the round attic vent.
    face(24,t=>{
      const opening=Math.max(0,verge*(1-run*t/valley)-2)
      return s<0?[left+hip*t,peak-opening]:[peak+opening,right-hip*t]
    },(u,t,h)=>[u,base+t*(high-base)+h,eave-run*t],weather)
    face(18,t=>[-run*(1-t),run*(1-t)],
      (u,t,h)=>[x-s*hip*t,base+t*(high-base)+h,ridge-s*u])
    for(const z of [far,eave])
      rod(p,'iron',0x67747b,[x,base+3,z],[x-s*hip,high+3,ridge],8)
    // Each jack rafter of the central gable terminates on a lead valley.
    face(13,t=>s>0?[0,valley*t]:[-valley*t,0],
      (u,t,h)=>[peak+s*verge*(1-t),base+(crown-base)*t+h,eave-s*u])
    rod(p,'iron',0x736e5e,[peak+s*verge,base+2,eave],[peak,crown+2,eave-valley],7)
    beam(p,'wood',0x4c3a2f,x,base-4,ridge,10,9,run*2)
  }
  face(24,t=>[-right+hip*t,-left-hip*t],
    (u,t,h)=>[-u,base+t*(high-base)+h,far+run*t])
  // A narrow projecting verge meets the front fascia.
  for(const s of [-1,1]){
    const from=peak+s*verge
    beam(p,'wood',0x43352c,peak+s*verge/2,(base+crown)/2-3,eave+3,
      Math.hypot(verge,crown-base),8,11,0,0,-s*Math.atan2(crown-base,verge))
    rod(p,'iron',0x707576,[from,base+2,eave+7],[peak,crown+2,eave+7],5)
  }
  rod(p,'iron',0x59656a,[left+hip,high+2,ridge],[right-hip,high+2,ridge],10)
  rod(p,'iron',0x59656a,[peak,crown+2,eave-valley],[peak,crown+2,eave+9],8)
  // The stairwell over the entry turns across the main roof. Carry only
  // this wing back to the original reception wall.
  // This cross gable sits on its own jambs, independent of the parlour.
  const entry=1340,entryRun=226,entryRidge=402-roofLift,entryRise=107,lip=entrance.z+26
  for(const s of [-1,1]){
    face(14,()=>s<0?[-655,lip]:[-lip,655],
      (u,t,h)=>[entry+s*entryRun*(1-t),entryRidge-entryRise*(1-t)+h,-s*u])
    const x=entry+s*entryRun
    rod(p,'iron',0x4c514e,[x,294-roofLift,lip+1],[x,294-roofLift,-655],8)
    beam(p,'enamel',0xe5dcc8,entry+s*113,342-roofLift,lip-1,251,10,9,0,0,-s*Math.atan2(entryRise,entryRun))
  }
  rod(p,'iron',0x59656a,[entry,entryRidge+2,lip+5],[entry,entryRidge+2,-655],10)
  // Narrow lead flashings where the roof meets the sides of the dormer.
  for(const s of [-1,1]){
    const x=attic+s*62
    face(5,t=>{
      const back=eave-(345+39*t-base)*run/(high-base)
      return s<0?[back,-19]:[19,-back]
    },(u,t,h)=>[attic+s*62*(1-t),345+39*t+h,-s*u])
    beam(p,'enamel',0xe1d6bf,attic+s*31,361,-18,74,7,8,0,0,-s*Math.atan2(39,62))
    rod(p,'iron',0x66615d,[x,345,-20],[x,345,-201],5)
    const cheek=attic+s*54
    rod(p,'iron',0x595751,[cheek,273,-36],[cheek,347,-200],6)
  }
  rod(p,'iron',0x59656a,[attic,385,-14],[attic,385,-290],6)
  build(p,'Hipped roof')
}

function mountSlates(p,name,xyz,uv,rgb,indices){
  const g=new T.BufferGeometry()
  for(const [k,data,n] of [['position',xyz,3],['uv',uv,2],['color',rgb,3]])
    g.setAttribute(k,new T.Float32BufferAttribute(data,n))
  g.setIndex(indices)
  g.computeVertexNormals()
  const mat=finishSurface('slate')
  mat.name='Blue slate'
  mat.vertexColors=true
  mat.normalScale.setScalar(.48)
  mat.roughness=.78
  mat.side=T.DoubleSide
  const roof=new T.Mesh(g,mat)
  roof.name=name
  roof.castShadow=roof.receiveShadow=true
  p.add(roof)
}
