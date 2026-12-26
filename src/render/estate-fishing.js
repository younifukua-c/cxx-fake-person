import * as T from '/three/three.module.js'
import {diveAt,immersion,troutAt,troutHeading} from '../core/river.js'
import {riverX} from '../core/valley-space.js'
import {facets} from '../core/branch-craft.js'
import {branchLocation} from './branch-motion.js'
import {depth,vertical,group,v} from './estate-craft.js'
import {noise} from './garden-craft.js'
import {bucketGrip,fishLevel,fishingPose,handleHeight,rackSegment,restAxis,shaftLength,spearStand,branchStand} from './fishing-motion.js'

const {PI,sin,cos}=Math
const steel=0x6c7370,brass=0xc69554,hide=0x784d2c
const shaft=v(0,0,1),sides=[-1,1]

function pail(a,yard){
  const p=group(yard),hinge=group(p,0,33-handleHeight,0),bucket=group(hinge,0,-33,0)
  p.name='River pail'
  const {beam,rod,piece,oval}=a
  const cylinder=new T.CylinderGeometry(1,1,1,36)
  piece(bucket,cylinder,'wood',hide,0,2,0,19,4,19)
  const boards=new T.CylinderGeometry(21.8,19.8,41,2,1,true,-PI/16,2*PI/16-.009)
  const back=boards.clone()
  const idx=back.index.array
  for(let i=0;i<idx.length;i+=3)[idx[i+1],idx[i+2]]=[idx[i+2],idx[i+1]]
  back.computeVertexNormals()
  for(let i=0;i<16;i++){
    const angle=i*PI/8
    piece(bucket,boards,'wood',i%3?0xba8452:0xe0a85d,0,21,0,1,1,1,0,angle)
    piece(bucket,back,'wood',0x916035,0,21,0,.925,1,.925,0,angle)
    beam(bucket,'wood',0xc49759,20.63*sin(angle),41.45,20.63*cos(angle),8.2,.8,2,0,angle)
  }
  for(const y of [6,32,40]){
    const r=20+y*.05
    piece(bucket,new T.CylinderGeometry(r+.05,r,y===40?2:4,32,1,true),'iron',steel,0,y,0,1,1,1)
    for(let i=0;i<8;i++)oval(bucket,'iron',brass,r*sin(i*PI/4),y,r*cos(i*PI/4),.82,.82,.82)
  }
  for(const s of sides){
    oval(bucket,'iron',steel,22*s,33,0,3,3,3)
    rod(p,'iron',steel,[22*s,33-handleHeight,0],[22*s,56-handleHeight,0],2)
    rod(p,'iron',steel,[22*s,56-handleHeight,0],[15*s,0,0],2)
  }
  rod(p,'wood',hide,[-15,0,0],[15,0,0],5)
  const water=group(bucket)
  piece(water,cylinder,'riverFill',0x7fadb3,0,0,0,19,.6,19)
  return (pose,taken)=>{
    p.visible=!taken
    p.position.fromArray(pose?.center??bucketGrip)
    p.rotation.x=pose?.handle??0
    hinge.rotation.x=(pose?.tilt??0)-p.rotation.x
    water.visible=pose?.fill>0&&pose.tilt<.62
    water.rotation.x=-(pose?.tilt??0)
    water.position.y=5+(pose?.fill??0)*30-(pose?.tilt??0)*26
  }
}

function rack(a,yard){
  const rest=group(yard,...spearStand)
  rest.name='River tool rest'
  const {rod}=a
  // Set the brackets along the shore on the worker's left, entirely
  // outside the arc of the forward hand in the side-on view.
  for(const d of [55,149]){
    const [x,h,z]=restAxis.map(n=>n*d)
    rod(rest,'wood',hide,[x,-159,z+11],[x,h+9,z+11],10)
    for(const at of [spearStand,branchStand]){
      const y=h+at[1]-spearStand[1],w=z+at[2]-spearStand[2]
      rod(rest,'wood',0x956039,[x,y-7,z+11],[x,y-7,w-9],5.6)
      rod(rest,'wood',hide,[x,y-24,z+11],[x,y-7,w-4],4.2)
      rod(rest,'wood',0xa37145,[x,y-7,w-9],[x,y-1,w-10],3)
      for(const k of [0,3,6])rod(rest,'iron',steel,[x,y-10-k,z+11],[x,y-8-k,z+11],11.4)
    }
  }
}

function mounted(tool,p){
  const idle=v(...rackSegment(tool)[0]),axis=v()
  return pose=>{
    const held=pose?.tool===tool
    if(held)p.position.fromArray(pose.center)
    else p.position.copy(idle)
    p.quaternion.setFromUnitVectors(shaft,axis.fromArray(held?pose.axis:restAxis))
  }
}

function trident(a,yard){
  const p=group(yard)
  p.name='Three tine gig'
  const {rod,beam,piece,oval}=a
  const socket=shaftLength-36
  rod(p,'wood',0xbb8150,[0,0,0],[0,0,socket],5.8)
  oval(p,'iron',brass,0,0,0,3,3,3)
  for(let i=0;i<18;i++){
    const z=26+i*3
    rod(p,'iron',i%2?0x724632:0x503c30,[0,0,z],[0,0,z+2.8],6.4)
  }
  rod(p,'iron',steel,[0,0,socket-14],[0,0,socket+5],7.4)
  for(const d of [-14,-11,1])rod(p,'iron',brass,[0,0,socket+d],[0,0,socket+d+2],8)
  beam(p,'iron',steel,0,0,socket+4,21,4,5)
  const point=new T.ConeGeometry(2.6,10,7).rotateX(PI/2)
  for(const n of [-1,0,1]){
    const x=n*9,end=shaftLength-Math.abs(n)*3
    rod(p,'iron',steel,[x,0,socket+4],[x,0,end-9],3.5)
    piece(p,point,'iron',0xa3a697,x,0,end-5,1,1,1)
    rod(p,'iron',steel,[x,0,end-8],[x+3,0,end-13],1.4)
  }
  return mounted('spear',p)
}

// A split sapling with intact bark, two pruned buds and a whittled point.
// Keep the grip straight and the point on axis even as the bark wanders.
function branch(a,yard,loose=false){
  const p=group(yard)
  p.name=loose?'Field sapling':'Sharpened branch'
  const {rod,piece}=a,rng=noise(5817)
  const bark=new T.CylinderGeometry(3.05,4.25,shaftLength-24,16,32,true).rotateX(PI/2)
  const {position,uv}=bark.attributes
  for(let i=0;i<position.count;i++){
    const z=position.getZ(i)+(shaftLength-24)*.5
    const angle=uv.getX(i)*2*PI
    const grain=1+.05*sin(angle*7+z*.038)+.023*cos(z*.51+3*angle)
    const curve=T.MathUtils.smoothstep(z,104,175)*sin((z-104)*.044)
    position.setXYZ(i,position.getX(i)*grain+curve*1.61,position.getY(i)*grain-.76*curve,z)
    uv.setXY(i,uv.getX(i)*.28,z/147)
  }
  bark.computeVertexNormals()
  piece(p,bark,'wood',0xdba55f,0,0,0,1,1,1)
  rod(p,'matte',0xc09053,[0,0,0],[0,0,.34],8.7)
  for(const [z,s] of [[131,1],[215,-1]]){
    rod(p,'wood',0xaf7c4c,[0,0,z],[s*6,1,z+6],4.4)
    rod(p,'matte',0xb29261,[s*6,1,z+6],[s*6.3,1,z+6.3],4.1)
  }
  for(let i=0;i<7;i++){
    const angle=2*PI*i/7
    const x=cos(angle),y=sin(angle),end=239+rng()*11
    rod(p,'matte',0xb99662,[x*3.16,y*3.16,end],[x*2.68,y*2.68,252],1.2)
  }
  if(loose)return whittle(a,yard,p)
  const point=new T.ConeGeometry(3.59,25,7).rotateX(PI/2)
  piece(p,point,'matte',0xe2bb7b,0,0,shaftLength-12.5,1,1,1)
  return mounted('branch',p)
}

function whittle(a,yard,p){
  // Taper a little further on every pass. End grain, bark and broken
  // side shoots travel with this one stem from the ground to the creek.
  const fork=[[0,0,10],[7,2,15],[13,3,24],[24,4,30],[30,5,39]]
  for(let j=1;j<fork.length;j++)a.rod(p,'wood',0xaf8658,fork[j-1],fork[j],5.7-j)
  a.rod(p,'wood',0x906238,fork[2],[15,5,36],2)
  a.rod(p,'wood',0x9d7246,[0,0,89],[-14,3,97],5.5)
  a.rod(p,'matte',0xd6ad7e,[-14,3,97],[-15,3.2,97.6],5.3)
  for(const [z,size] of [[17,13],[73,7],[141,16],[178,9]]){
    const r=4.24-z*.0045
    a.rod(p,'matte',0xb58959,[1,r-.29,z],[.38,r-.48,z+size],1.22)
  }
  const ends=[]
  for(let j=0;j<=facets;j++){
    const tip=group(p),radius=3.24*(1-j/facets)
    const end=new T.CylinderGeometry(radius,3.25,25,j===0?12:7).rotateX(PI/2)
    a.piece(tip,end,j?'matte':'wood',j?0xffda92:0xdba55f,0,0,shaftLength-12.5,1,1,1)
    if(radius>0)a.rod(tip,'matte',0xd7ae6e,[0,0,shaftLength],[0,0,shaftLength+.16],radius*2)
    ends.push(tip)
  }
  const blade=group(yard),axis=v()
  blade.name='Folding knife'
  a.rod(blade,'wood',0xc78752,[0,10,-3.8],[0,-7,2.66],6)
  for(const d of [-7,9])a.rod(blade,'iron',brass,[0,d,-d*.38],[0,d+1.4,-(d+1.4)*.38],6.5)
  const edge=new T.Shape()
  edge.moveTo(-3,0);edge.lineTo(3,0);edge.lineTo(3,11)
  edge.quadraticCurveTo(3.5,19,-2,21)
  edge.lineTo(-3,0)
  const bevel=new T.ExtrudeGeometry(edge,{depth:.52,bevelSegments:2,bevelSize:.33,bevelThickness:.25})
  a.piece(blade,bevel,'iron',0xd6dcde,0,-7,2.66,1.25,1,1,2.77)
  a.rod(blade,'iron',0xfffcdd,[3.84,-7,2.67],[3.84,-18,6.9],.96)
  const curl=group(blade)
  for(let i=0;i<12;i++){
    const pt=t=>[2.9+2.5*(1-cos(t)), -26+t*.53+2*sin(t),10+t*.52]
    a.rod(curl,'matte',0xffda92,pt(i*.52),pt((i+1)*.52),.93)
  }
  return (pose,hero,life)=>{
    const at=branchLocation(life,hero,pose)
    p.visible=!!at
    blade.visible=!!pose?.knife
    if(!at)return
    p.position.fromArray(at.center)
    p.quaternion.setFromUnitVectors(shaft,axis.fromArray(at.axis))
    const n=life?.sapling?.cuts??0
    for(const [i,end] of ends.entries())end.visible=i===n
    if(!blade.visible)return
    blade.position.fromArray(pose.rear)
    blade.scale.setScalar(pose.knife)
    curl.visible=pose.stroke>.06
    curl.scale.setScalar(Math.sqrt(pose.stroke))
  }
}

function trout(a,yard){
  const p=group(yard),tail=group(p,-24,0,0)
  p.name='Brook trout'
  const {piece,oval}=a,rng=noise(1351)
  const profile=[[-25,2.7],[-20,3.3],[-15,5.7],[-8,7.9],[0,8.8],[11,8.4],[18,7.6],[23,6],[29,3.3],[32,.7]]
  const body=new T.BufferGeometry(),xyz=[],uv=[],tri=[],rgb=[]
  for(const [j,[x,r]] of profile.entries()){
    for(let i=0;i<=24;i++){
      const angle=PI*i/12,h=cos(angle),w=sin(angle)
      xyz.push(x,h*r,w*r*.76)
      uv.push((x+25)/57,i/24)
      const color=new T.Color(0xcac6a7).lerp(new T.Color(0x182e27),.5+h*.5)
      color.lerp(new T.Color(0xb36b50),.47*Math.exp(-31*(h+.06)**2))
      rgb.push(color.r,color.g,color.b)
      const k=xyz.length/3-1
      if(i&&j)tri.push(k-26,k-25,k,k-26,k,k-1)
    }
  }
  body.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  body.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  body.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  body.setIndex(tri);body.computeVertexNormals()
  piece(p,body,'trout',0xffffff,0,0,0,1,1,1)
  // Match the surface radius of the flank, including the narrow wrist
  // of the tail. The speckles remain on the body through every turn.
  for(let i=0;i<68;i++){
    const x=rng()*37-19,j=profile.findIndex(([px])=>px>x)
    const [x0,r0]=profile[j-1],[x1,r1]=profile[j]
    const r=r0+(r1-r0)*(x-x0)/(x1-x0),angle=(rng()-.5)*3.98
    const s=.37+rng()*.6
    oval(p,'iron',i%4?0x252923:0xe8bd74,x,r*cos(angle),r*.76*sin(angle),s,s*.74,s*.84)
  }
  for(const s of sides){
    oval(p,'iron',0xd9ba67,24,2,4*s,1.8,1.8,1.1)
    oval(p,'iron',0x0e1618,24.3,2.1,4.7*s,1.2,1.2,.76)
    oval(p,'iron',0x9b6948,11,-2,7*s,7,1,2,.3,s*.59)
    oval(p,'iron',0xb88d5c,-12,-4,4*s,5,1,1.7,.15,s*.55)
    oval(tail,'iron',0x9d734b,-6,s*3,0,9,3,.88,0,0,-s*.5)
  }
  oval(p,'scales',0x9ca7a1,-2,8.2,0,6,2.4,.72,0,0,-.31)
  for(const s of sides){
    oval(p,'scales',0xb2c2af,6,6.7,s*4.1,7,1.12,.85,.4*s)
    oval(p,'scales',0x83927d,-6,6.6,s*3.15,5,.83,.7,.3*s,0,.16)
  }
  oval(p,'iron',0x39342b,29,-1,0,3.3,.36,2.7)
  const wake=a.surfaces.stream?.userData.wake
  let heading=0
  return (t,pose,caught,disturbance)=>{
    p.visible=!caught
    const [x,y]=troutAt(t,disturbance)
    const dive=diveAt(t,disturbance)
    if(!pose?.hooked){
      heading=-troutHeading(t,disturbance)
      const h=fishLevel+.61*sin(t*1.44)+.3*cos(t*3.2)-dive*10
      p.position.set(x,h,(y+fishLevel*vertical)/depth)
    }else{
      heading=-(pose.heading??0)
      p.position.fromArray(pose.tip)
      p.position.addScaledVector(v(...pose.axis),-4)
    }
    const shade=.82+.29*sin(t*.8+x*.041)+.09*sin(t*1.7+y*.12)
    a.surfaces.trout.color.setScalar(pose?.hooked?1:shade)
    const beat=sin(t*(pose?.hooked?23:9.7))
    const silver=.5+.5*sin(t*3.7+heading+.27*beat)
    const flash=Math.max(0,1-3*dive)*silver**4
    a.surfaces.scales.emissiveIntensity=pose?.hooked ? .08 : (.32+2.35*flash)*(1-dive)
    tail.rotation.y=beat*.49
    p.rotation.set(.1*beat+(pose?.hooked?pose.haul*1.07:.36*flash),heading+.095*beat,-.035*beat,'YXZ')
    if(caught||pose?.hooked||dive>.32)wake?.set(0,0,0,0)
    else wake?.set(x-riverX(0),p.position.z,cos(p.rotation.y),-sin(p.rotation.y))
  }
}

function splash(a,yard){
  const p=group(yard)
  const rings=[0,1].map(()=>{
    const wave=group(p)
    a.piece(wave,new T.TorusGeometry(1,.016,4,40),'riverFill',0xb2d6e2,0,0,0,1,1,1,PI/2)
    return wave
  })
  const droplets=group(p)
  for(let i=0;i<15;i++){
    const r=14+11*cos(i*12.45)
    a.oval(droplets,'riverFill',0xd5e4ea,r*cos(i*2.4),.6+sin(i*4.2)*.35,r*sin(i*2.4),.9,.075,.9)
  }
  return (at,u)=>{
    p.visible=u>0&&u<1
    if(!p.visible)return
    p.position.set(at[0],.45,at[2])
    rings.forEach((wave,j)=>{
      const t=u-j*.14
      wave.visible=t>0
      wave.scale.set(8+t*36,1,8+t*30)
      wave.position.y=-2.5*t**3
    })
    droplets.visible=u<.59
    droplets.scale.set(.4+u*2,Math.max(.01,32*4*u*(.59-u)/.3481),.4+u*2)
  }
}

export function fishing(a,yard){
  a.surfaces.riverFill=new T.MeshPhongMaterial({transparent:true,opacity:.81,specular:0xc8ebf4,shininess:63})
  a.surfaces.trout=new T.MeshPhongMaterial({vertexColors:true,specular:0x647879,shininess:31})
  a.surfaces.scales=new T.MeshPhongMaterial({specular:0xdff5eb,emissive:0x90b5af,shininess:15})
  rack(a,yard)
  const bucket=pail(a,yard),spear=trident(a,yard),stick=branch(a,yard)
  const sapling=branch(a,yard,true)
  const fish=trout(a,yard),spray=splash(a,yard)
  return (time,hero,life,nearRiver=true)=>{
    const pose=fishingPose(hero)
    sapling(pose,hero,life)
    if(!nearRiver)return
    const draw=pose?.chore==='draw'?pose:null,cast=pose?.chore==='spear'?pose:null
    bucket(draw,life?.riverBucket)
    spear(cast)
    stick(cast)
    fish(time,cast,life?.plan?.chores?.spear?.quiet>0,hero?.disturbance)
    if(cast)spray(cast.strike,(cast.progress-immersion)/.46)
    else spray([bucketGrip[0],0,966/depth],draw?(draw.progress-.39)/.44:0)
  }
}
