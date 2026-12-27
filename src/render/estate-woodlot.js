import * as T from '/three/three.module.js'
import {ground,group,v} from './estate-craft.js'
import {noise} from './garden-craft.js'
import {axeEdge,blockCenter,cutHeight,handleLength,woodlotGrip} from './woodlot-motion.js'

export {woodlotGrip}
const {PI,sin,cos,sqrt}=Math
const bark=0x725640,heart=0xffce88,iron=0x52565a

function mesh(vertices,uv,index){
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(index)
  geo.computeVertexNormals()
  return geo
}

// Slice the curved bark at each kerf. All four pieces have real end grain,
// a separate split face and matching rings, even when viewed edge-on.
export function firewood(a,p,r,height,lo=-r,hi=r){
  const {piece,beam}=a
  const low=Math.asin(lo/r),high=Math.asin(hi/r)
  const steps=Math.ceil((high-low)*28)
  const xyz=[],uv=[],index=[],skin=[],buv=[],bi=[]
  for(let i=0;i<=steps;i++){
    const t=low+(high-low)*i/steps
    const z=r*sin(t),x=r*cos(t)
    for(const side of [-1,1]){
      for(const h of [0,height]){
        xyz.push(x*side,h,z)
        uv.push(.5+.5*side*cos(t),.5+.5*sin(t))
      }
      for(let j=0;j<=4;j++){
        const rad=r+(.8*sin(29*t+side+j*.42)+.39*cos(t*41+j*.76))*(j===4?.28:1)
        skin.push(side*rad*cos(t),height*j/4,rad*sin(t))
        buv.push(.413+t*.06,.22*j)
      }
    }
    if(!i)continue
    const k=i*4
    index.push(k-3,k+1,k-1,k+1,k+3,k-1, k-4,k-2,k,k,k-2,k+2)
    for(let j=0;j<4;j++){
      const b=i*10+j
      bi.push(b-10,b,b-9,b,b+1,b-9,b-5,b-4,b+5,b+5,b-4,b+6)
    }
  }
  piece(p,mesh(xyz,uv,index),'endWood',heart,0,0,0,1,1,1)
  piece(p,mesh(skin,buv,bi),'treeBark',bark,0,0,0,1,1,1)
  for(const z of [lo,hi])if(Math.abs(z)<r){
    const s=Math.sign(z===hi?-1:1)
    beam(p,'endWood',0xf3ce97,0,height/2,z+s*.14,2*sqrt(r*r-z*z),height-.03,.28)
  }
  const lines=[],coords=[],faces=[]
  for(let j=1;j<=12;j++){
    const radius=r*(j*.078+.016*sin(j*5))
    if(lo>=radius||hi<=-radius)continue
    const z0=Math.asin(Math.max(-1,lo/radius)),z1=Math.asin(Math.min(1,hi/radius))
    for(const side of [-1,1]){
      const count=Math.ceil((z1-z0)*13)
      for(let i=0;i<=count;i++){
        const t=z0+(z1-z0)*i/count
        const z=radius*sin(t),x=side*radius*cos(t)
        const u=x*(1+.018*cos(t*5))+.7*sin(j*.46)
        const k=lines.length/3
        lines.push(u,height+.065,z,u+side*(j%4?.24:.5),height+.065,z)
        coords.push(0,i/count,1,i/count)
        if(i)faces.push(k-2,k,k-1,k-1,k,k+1)
      }
    }
  }
  piece(p,mesh(lines,coords,faces),'sawRing',0xb17948,0,0,0,1,1,1)
}

function stackedWood(a,p){
  const {beam,piece,shade}=a
  const shell=new T.CylinderGeometry(1,1,1,15,1,true)
  const face=new T.CircleGeometry(1,20)
  const coil=new T.TorusGeometry(1,.033,6,28)
  const rng=noise(128)
  function stick(x,y,z,r,len){
    piece(p,shell,'treeBark',rng()>.5?0x67513e:0x897059,x,y,z,r,len,r,PI/2)
    for(const side of [-1,1]){
      const front=z+len*side/2
      piece(p,face,'endWood',heart,x,y,front,r,r,1,0,side<0?PI:0)
      if(side===1)for(const n of [.4,.75])piece(p,coil,'sawRing',0xaf7646,x+.3,y+.2,front+.12,r*n,r*n,3)
    }
  }
  for(const s of [-1,1]){
    beam(p,'wood',bark,0,5,-21+28*s,109,10,10)
    beam(p,'wood',bark,56*s,36,-17,8,77,9)
  }
  for(let i=0;i<4;i++)for(let j=0;j<5-i;j++){
    stick((j-(4-i)/2)*20,20+i*17.6,-21,9.8,59+rng()*12)
  }
  for(const x of [-27,22]){
    stick(x,17,48,5.6,52)
    for(let i=0;i<6;i++)stick(x+11.7*cos(i*PI/3),17+11.7*sin(i*PI/3),48,5.7,48+rng()*8)
    for(const k of [-1,1])for(let j=0;j<3;j++){
      piece(p,coil,'matte',0xbb9159,x,17,48+k*12+j*1.3,17.4,17.4,19)
    }
  }
  shade(p,0,7,212,198,.4)
}

export function axeModel(a,p){
  const {piece,beam,rod,surfaces}=a
  // The tool can be built on the barn rack before the logging clearing.
  // Reuse its steel across rack, belt and block regardless of build order.
  if(!surfaces.axeSteel){
    surfaces.axeSteel=surfaces.iron.clone()
    surfaces.axeSteel.setValues({roughness:.44,metalness:.51,side:T.DoubleSide})
    surfaces.axeSteel.normalScale.setScalar(.23)
  }
  const shaft=new T.CatmullRomCurve3([v(-10,1,0),v(0,0,0),v(18,0,0),v(40,.45,0),v(handleLength+3,0,0)])
  piece(p,new T.TubeGeometry(shaft,24,2.75,10),'wood',0xe0a569,0,0,0,1,1,1)
  rod(p,'wood',0xb58050,[-11,1,0],[-9,1,0],7)
  rod(p,'iron',iron,[43,.4,0],[49,.2,0],6.3)
  for(let i=0;i<7;i++){
    const x=34+i*1.3
    rod(p,'matte',i%2?0x774c31:0x60381c,[x,.38,0],[x+1.15,.38,0],5.9)
  }
  const steel=group(p,handleLength,0,0)
  beam(steel,'iron',iron,0,2,0,9,9,9)
  beam(steel,'iron',0x888783,0,6,0,10,2,10)
  const head=[],uv=[],index=[]
  for(let i=0;i<=14;i++){
    const u=i/7-1
    for(const side of [-1,1]){
      for(const [x,y,z] of [[4.5,-2,4.5],[5,-9,2.8],[7.3,1.8-axeEdge+u*u*2,.95],[8,-axeEdge+u*u*2,.14]]){
        head.push(u*x,y,z*side)
        uv.push((1+u)*.5,-y/axeEdge)
      }
    }
    if(i===0||i===14)for(let j=0;j<3;j++){
      const k=i*8+j
      index.push(k,k+1,k+4,k+4,k+1,k+5)
    }
    if(!i)continue
    const edge=i*8+3
    index.push(edge-8,edge-4,edge,edge,edge-4,edge+4)
    for(let j=0;j<3;j++){
      const k=i*8+j
      index.push(k-8,k,k-7,k,k+1,k-7,k-4,k-3,k+4,k+4,k-3,k+5)
    }
  }
  piece(steel,mesh(head,uv,index),'axeSteel',0x7c8388,0,0,0,1,1,1)
  for(let i=-6;i<6;i++){
    rod(steel,'iron',0xd3d7da,[i*1.3,-axeEdge+i*i*.054,0],[(i+1)*1.3,-axeEdge+(i+1)**2*.054,0],.65)
  }
}

export function woodSurfaces(surfaces){
  if(surfaces.sawRing)return
  surfaces.treeBark=surfaces.bark.clone()
  surfaces.treeBark.normalScale.set(1.3,1.3)
  surfaces.endWood=surfaces.wood.clone()
  surfaces.endWood.normalScale.set(.27,.27)
  surfaces.sawRing=surfaces.endWood.clone()
  surfaces.sawRing.setValues({roughness:.88,side:T.DoubleSide})
  surfaces.sawRing.color.multiplyScalar(1.72)
}

export function woodlot(a,yard){
  const {surfaces}=a
  woodSurfaces(surfaces)
  const block=ground(yard,...blockCenter)
  block.name='Chopping block'
  const foot=group(block,0,-3,0)
  // A storm lantern hangs on the stack's end post, outside the swing.
  a.beam(foot,'wood',0x846444,50,68,-83,8,136,8)
  a.beam(foot,'wood',0x937355,37,133,-83,42,6,7)
  a.lamp(foot,22,106,-83,.78)
  firewood(a,foot,36,54)
  a.shade(foot,0,0,140,133,.31)
  const pieces=[]
  const cuts=[-23,-10,0,10,23]
  for(let i=0;i<4;i++){
    const piece=group(block,0,51,0)
    firewood(a,piece,23,cutHeight-51,cuts[i],cuts[i+1])
    pieces.push(piece)
  }
  stackedWood(a,group(foot,110,0,-43))
  const axe=group(block)
  axe.name='Splitting axe'
  axeModel(a,axe)
  const rng=noise(376)
  for(let i=0;i<47;i++){
    const t=rng()*PI*2,r=38+39*rng()
    a.beam(foot,'wood',i%3?heart:bark,cos(t)*r,.51,sin(t)*r,2+rng()*7,1,1.1+rng()*2,0,rng()*PI)
  }
  const chips=Array.from({length:7},(_,i)=>{
    const chip=group(block)
    a.beam(chip,'endWood',heart,0,0,0,2.5+3*rng(),.88,1.2)
    return {chip,dx:14+rng()*31,dz:(i%2?1:-1)*(32+rng()*34),speed:49+rng()*31}
  })
  function update(t,progress,done){
    const pose=woodlotGrip(done?1:progress)
    const [far,mid,near]=pose.split
    const distance=[-2*mid-4*far,-2*mid,2*mid,2*mid+4*near]
    pieces.forEach((part,i)=>{part.position.z=distance[i]})
    axe.position.set(pose.x,pose.y,pose.z)
    axe.rotation.z=pose.angle
    // Launch from the active kerf, with each splinter following its own arc.
    const age=pose.u-.72
    for(const {chip,dx,dz,speed} of chips){
      chip.visible=progress!=null&&!done&&age>0
      if(!chip.visible)continue
      chip.position.set(age*dx,cutHeight+age*(speed-305*age),pose.z+age*dz)
      chip.rotation.set(age*19,age*dx,age*23)
    }
  }
  update(0,null,false)
  return update
}
