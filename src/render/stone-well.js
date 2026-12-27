import * as T from '/three/three.module.js'
import {joint,oval,seam} from './sculpt.js'
import {block,contact,finish,turned,ring} from './interior-craft.js'
import {depth,smooth} from '../core/gait.js'
import {vertical} from './actor-contacts.js'
import {wellFoot,wellTurn,wellScale,wellPail} from '../core/well-site.js'

const {PI,sin,cos}=Math
export {wellFoot}
const yaw=wellTurn,size=wellScale,axleHeight=115,throwRadius=23,gripX=82
export const gripYaw=PI/2+yaw
const turn=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),yaw)
const project=v=>[wellFoot[0]+v.x,wellFoot[1]+depth*v.z-vertical*v.y]
export const axleFoot=project(new T.Vector3(72,axleHeight,0).applyQuaternion(turn).multiplyScalar(size))

// Both passes use the very same point on the rotating wooden pin.
export function crankPhase(p){
  return 4*PI*smooth(.16,.82,p?.cupProgress||0)
}
export function crankContact(angle){
  const grip=new T.Vector3(gripX,axleHeight-throwRadius*cos(angle),-throwRadius*sin(angle))
  return project(grip.applyQuaternion(turn).multiplyScalar(size))
}
export function crankHandle(){
  const root=new T.Group()
  root.quaternion.copy(turn)
  root.scale.setScalar(size)
  const lever=joint(root)
  block(lever,iron,0,-throwRadius*.5,0,5,throwRadius+5,5,1.5)
  const pin=joint(lever,0,-throwRadius,0)
  pin.rotation.z=-PI/2
  turned(pin,oak,0,0,0,[[0,0],[3,0],[3.7,15],[4.4,17],[4,19],[0,19]])
  ring(pin,iron,0,17,0,4,1)
  return {root,lever}
}
const wood=finish('oak',0x69462f),oak=finish('oak',0x895337)
const iron=finish('steel',0x393439),rope=finish('linen',0xab8150)
const stone=[0x696961,0x535557,0x686564,0x777468,0x57544e,0x605d56].map(c=>finish('stone',c))

// Bend a bevelled masonry block into a wedge. The gap and stagger are
// measured along the arc so the inside of the shaft has real joints too.
function course(parent,y,h,r,count,row){
  const radius=(r+40)*.5
  const span=2*PI/count
  for(let i=0;i<count;i++){
    const k=i+row*count,angle=(i+.48*(row%2))*span
    const brick=block(parent,stone[(i*5+row*3)%stone.length],0,y+h/2,0,
      radius*span-.72,h-.58,r-40,1.8)
    const geo=brick.geometry=brick.geometry.clone()
    const pos=geo.attributes.position
    for(let j=0;j<pos.count;j++){
      const a=angle+pos.getX(j)/radius
      const dist=radius+pos.getZ(j)+.83*sin(19*a+row)+.6*cos(41*a+k)
      pos.setXYZ(j,sin(a)*dist,pos.getY(j)+.54*sin(a*21+row)+.38*cos(a*5+k),cos(a)*dist)
    }
    geo.computeVertexNormals()
  }
}

function pail(parent){
  const base=joint(parent,...wellPail)
  base.name='Well pail'
  const dark=finish('oak',0x3c261d)
  turned(base,dark,0,0,0,[[0,0],[11,0],[13,20],[11,20],[9,3],[0,3]])
  const water=new T.MeshStandardMaterial({color:0x486365,roughness:.12,metalness:.13})
  turned(base,water,0,16,0,[[0,-1],[10.5,-1],[10.5,.1],[0,0]],32)
  for(let i=0;i<13;i++){
    const a=2*PI*i/13
    const stave=block(base,i%3?oak:wood,sin(a)*12.1,10,cos(a)*12.1,5.9,20,1.6,.3)
    stave.rotation.order='YXZ'
    stave.rotation.set(.105,a,0)
  }
  for(const y of [3,16])ring(base,iron,0,y,0,12.4+y*.1,1.12)
  seam(base,iron,.93,[[0,17,14],[0,28,13],[0,35,6],[0,35,-6],[0,28,-13],[0,17,-14]])
  contact(base,0,0,0,15,15)
}

function windlass(parent){
  const axle=joint(parent,0,axleHeight,0)
  axle.rotation.z=-PI/2
  turned(axle,wood,0,0,0,[[0,-68],[7,-68],[7,75],[0,75]])
  for(const side of [-1,1]){
    const post=joint(parent,side*57,0,-3)
    block(post,wood,0,105,0,12,112,13,1.4)
    for(const y of [73,135])block(post,iron,0,y,0,13,5,14,.6)
    for(const z of [-1,1])block(post,oak,0,143,z*17,6,42,7,.7).rotation.x=z*.81
    ring(axle,iron,0,side*47,0,7.6,1.4)
    oval(post,iron,0,115,7,2,2,1)
  }
  for(let i=-7;i<=6;i++)ring(axle,rope,0,i*2.3,0,8.4+.32*sin(i),1.37)
  seam(parent,rope,1.36,[[-15,115,8],[-15.7,88,9],[-15.3,28,9]])
}

function roof(parent){
  const slate=[0x303337,0x45464a,0x373b41,0x383635].map(c=>finish('slate',c))
  block(parent,wood,0,164,0,161,11,11,1.5)
  for(const sign of [-1,1]){
    const pitch=joint(parent,0,187,0)
    pitch.rotation.x=sign*.53
    for(const x of [-66,-46,46,66])block(pitch,wood,x,-6,sign*35,7,9,73,.8)
    for(let row=0;row<5;row++){
      const start=row%2?-1:0
      for(let n=start;n<10;n++){
        const left=Math.max(-80,n*16-80+(row%2)*8)
        const right=Math.min(80,n*16-64+(row%2)*8)
        const tile=block(pitch,slate[(n+row*3+4)%4],(left+right)/2,2.5-row*.5,sign*(row*14+8),
          right-left-.35,2.8,16+sin(n*3+row),.68)
        tile.rotation.x=-sign*.07
      }
    }
    block(pitch,wood,0,-4,sign*70,162,7,6,1)
  }
  block(parent,iron,0,190,0,165,7,9,2)
}

export function stoneWell(){
  const root=new T.Group()
  root.quaternion.copy(turn)
  root.scale.setScalar(size)
  contact(root,0,0,0,92,89)
  turned(root,finish('stone',0x363438),0,0,0,[[42,2],[55,2],[55,64],[42,64],[42,2]],64)
  const wet=new T.MeshStandardMaterial({color:0x101f22,roughness:.21,metalness:.3})
  turned(root,wet,0,0,0,[[0,28],[40,28],[40,25],[0,25]],48)
  for(let row=0;row<4;row++)course(root,1+row*13,13,61-row*.7,15,row)
  course(root,53,14,65,13,4)
  for(let i=0;i<27;i++){
    const a=2.4*i,r=61+5*sin(i)
    oval(root,finish('stone',i%2?0x414533:0x33352b),sin(a)*r,2,cos(a)*r,5+i%6,2+i%4,5)
  }
  windlass(root)
  pail(root)
  roof(root)
  return root
}
