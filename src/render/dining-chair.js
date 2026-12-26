import * as T from '/three/three.module.js'
import {joint,mesh} from './sculpt.js'
import {contact} from './interior-craft.js'
import {finishedWood} from './interior-wood.js'
import {linen} from './estate-textiles.js'
import {diningPadHeight,vertical} from './actor-contacts.js'
import {actorScale,depth} from '../core/gait.js'
import {feet} from '../core/walk-plane.js'

const sides=[-1,1]
const rounded=(v,p)=>Math.sign(v)*Math.abs(v)**p
const {sin,cos,PI}=Math

// Project the approach onto the chair's own axes. A diagonal approach
// needs both a longer pull and a small slide away from the walking leg.
function chairClearance(seat){
  const [x,y]=seat.at,[u,v]=seat.entry,c=cos(seat.face),s=sin(seat.face)
  const dx=u-x,dz=(feet({x:u,y:v})-feet({x,y}))/depth
  const rear=Math.max(0,-dx*c-dz*s)/Math.max(1,Math.hypot(dx,dz))
  // Allow room for the swinging knee while the planted foot turns.
  const stride=16*T.MathUtils.smoothstep(rear,0,.33)
  return {back:53+stride+30*rear*rear,side:-Math.sign(dx*s-dz*c)*20*rear}
}

// Keep the seat pulled out until the feet are clear of the cushion.
export function placeChair(part,seat,people){
  const owner=people.find(p=>!p.absent&&(p.seatContact===seat||p.seatGoal===part.root.name))
  if(owner)part.lastDiner=owner.id
  const p=owner??people.find(person=>person.id===part.lastDiner&&!person.absent)
  const [u,v]=seat.pad
  const foot=feet({x:seat.at[0],y:seat.at[1]})
  const d=p?Math.hypot(p.x-seat.at[0],(feet(p)-foot)/depth):Infinity
  const moving=1-T.MathUtils.smoothstep(d,60,117)
  if(!moving){
    if(!owner)part.lastDiner=null
    part.at=[u,v+diningPadHeight*vertical]
    return
  }
  const down=p.seatContact===seat?T.MathUtils.smoothstep(p.gait?.seat??0,.12,.78):0
  const pull=chairClearance(seat),c=cos(seat.face),s=sin(seat.face)
  const back=T.MathUtils.lerp(pull.back,seat.setback*actorScale(p),down)
  const side=pull.side*(1-down)
  const x=seat.at[0]-c*back+s*side
  const y=foot-depth*(s*back+c*side)
  part.at=[T.MathUtils.lerp(u,x,moving),T.MathUtils.lerp(v+diningPadHeight*vertical,y,moving)]
}

// Sweep a closed profile through shaped sections. Shared vertices across
// the radial seam keep the rounded edges smooth in specular light.
function loft(steps,sections,sample){
  const positions=[],uv=[],faces=[]
  for(const [i,section] of sections.entries()){
    for(let j=0;j<steps;j++){
      const a=j*2*PI/steps
      const [x,y,z,u,v]=sample(section,cos(a),sin(a))
      positions.push(x,y,z)
      uv.push(u,v)
      if(!i)continue
      const a0=(i-1)*steps+j,b0=(i-1)*steps+(j+1)%steps
      faces.push(a0,a0+steps,b0,b0,a0+steps,b0+steps)
    }
  }
  for(let j=1,last=(sections.length-1)*steps;j<steps-1;j++){
    faces.push(0,j,j+1,last,last+j+1,last+j)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(faces)
  g.computeVertexNormals()
  return g
}

// A thin bent lamination. The lower edge scoops down between the rear
// stiles. At either end the wings sweep forward to meet the shoulder.
function backrest(offset,lumbar=false){
  return loft(64,[
    [.12,1.38],[.36,1.41],[.54,1.42],[.72,1.4],[.87,1.38],[.95,1.35],
    [.984,1.16],[1,.74],[1,-.74],[.984,-1.16],[.95,-1.35],[.87,-1.38],
    [.72,-1.4],[.54,-1.42],[.36,-1.41],[.12,-1.38]
  ],([r,d],c,s)=>{
    const u=r*rounded(c,.79),v=r*rounded(s,.79)
    const x=u*(lumbar?17.35:21.7)*(1+.045*v)
    const y=(lumbar?88:119)+3.5*u*u+(lumbar?7.2:13.5)*v*(1-.35*u*u)
    const z=(lumbar?-22.8+3.5*u*u:-26.5+5.7*u*u)-.105*(y-(lumbar?88:119))+d
    return [x,y,z,offset+(y-(lumbar?88:119))/133,x/156+offset*.77]
  })
}

function leg(side,rear){
  // y, distance from centre, depth, half-width, half-depth
  const path=rear?[
    [0,19,-20.4,1.2,1.45],[.4,19,-20.4,1.5,1.68],[13,18.1,-18.7,1.68,1.84],
    [34,16.9,-17,1.99,2.18],[47,16.45,-16.9,2.15,2.42],[53,16.35,-17,2.12,2.34],
    [65,16,-17.65,1.78,2.17],[78,15.9,-18.9,1.68,2.03],[89,15.8,-20.35,1.78,1.9],
    [99,15.85,-21,1.74,1.98],[111,16.15,-22.4,1.82,2.06],[120,16.5,-23.4,1.75,1.92]
  ]:[
    [0,19.2,19.9,1.22,1.34],[.4,19.2,19.9,1.46,1.5],
    [42,16.95,16.95,2.16,2.18],[50.7,16.5,16.4,2.22,2.25],[51.6,16.5,16.4,2,2]
  ]
  return loft(16,path,([y,x,z,w,d],c,s)=>{
    const u=rounded(c,.52),v=rounded(s,.52)
    return [x*side+w*u,y,z+d*v,.28+side*.11+(rear?.33:0)+(u*w+v*d*.42)/145,y/156+.14]
  })
}

function padEdge(r,c,s){
  const z=rounded(s,.4)*r
  return [rounded(c,.43)*r*(20.2+z*.75),1.4+z*19.65]
}

function pad(){
  return loft(64,[
    [.3,-6.3],[.88,-6.3],[.96,-5.85],[.993,-5],[1,-3.75],
    [.996,-2.54],[.98,-1.59],[.946,-.89],[.88,-.36],[.78,-.05],
    [.66,.06],[.52,.03],[.36,.01],[.18,0]
  ],([r,h],c,s)=>{
    const [x,z]=padEdge(r,c,s)
    const crown=r*r*(.58+.22*c*c-.37*s)
    return [x,diningPadHeight+h+crown,z,x/49,z/49]
  })
}

function welt(){
  const path=[]
  for(let j=0;j<80;j++){
    const a=j*2*PI/80,c=cos(a),s=sin(a)
    const [x,z]=padEdge(.999,c,s)
    path.push(new T.Vector3(x,diningPadHeight-3.27+.22*c*c-.37*s,z))
  }
  return new T.TubeGeometry(new T.CatmullRomCurve3(path,true),96,.21,6,true)
}

function stretcher(length,w,h,strip){
  return loft(16,[-length/2,0,length/2],(x,c,s)=>{
    const z=-rounded(s,.38)*w/2,y=rounded(c,.38)*h/2
    return [x,y,z,strip+(y+z*.42)/152,x/160]
  })
}

let parts
function workshop(){
  const cloth=linen()
  cloth.color.setHex(0xe2dac5)
  cloth.name='oat linen'
  const piping=cloth.clone()
  piping.name='linen welt'
  piping.color.setHex(0xab9476)
  const wood=finishedWood(0x875a3e,1.78)
  return {wood,cloth,piping,seat:pad(),edge:welt(),shell:[.18,.42,.66,.82].map(offset=>backrest(offset)),
    lumbar:backrest(.61,true),apron:stretcher(33,3.4,7.9,.72),rail:stretcher(36,2.35,3.1,.37),
    front:sides.map(s=>leg(s,false)),rear:sides.map(s=>leg(s,true))}
}

export function diningChair(parent,id,seat){
  const base=joint(parent)
  base.rotation.y=PI/2-seat.face
  base.scale.set(1.29,1,1.14)
  const back=joint(base)
  const {wood,apron,rail,cloth,piping,seat:cushion,edge,shell,front,rear}=parts??=workshop()
  mesh(back,shell[Math.floor(Math.abs(seat.face)*7)%shell.length],wood)
  mesh(back,parts.lumbar,wood)
  mesh(base,cushion,cloth)
  mesh(base,edge,piping)
  for(const [i,s] of sides.entries()){
    mesh(back,rear[i],wood)
    mesh(base,front[i],wood)
    contact(base,s*19,0,-20.4,8,8)
    contact(base,s*19.2,0,19.9,8,8)
    mesh(base,apron,wood,16.5*s,47.55,0).rotation.y=s*PI/2
    mesh(base,apron,wood,0,47.55,s*16.5)
    mesh(base,rail,wood,17.65*s,22,0).rotation.y=s*PI/2
    mesh(s<0?back:base,rail,wood,0,18.8,18.25*s)
  }
  return {chair:id,chairBack:sin(seat.face)<-.5?back:null}
}
