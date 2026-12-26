import * as T from '/three/three.module.js'
import {mergeGeometries} from '/three/utils/BufferGeometryUtils.js'

const {PI,sin,cos}=Math
const tau=2*PI
const bowX=-31
const brass=0xca9349,light=0xf2c97f,patina=0x684427
const torus=(r,w)=>new T.TorusGeometry(r,w,8,36)
const relief=(r,z,x=0,y=0)=>new T.CylinderGeometry(r,r*1.07,.55,32)
  .rotateX(PI/2).translate(x,y,z)
const turned=section=>new T.LatheGeometry(section.map(p=>new T.Vector2(...p)),32).rotateZ(-PI/2)
const cut=(shape,depth,edge)=>new T.ExtrudeGeometry(shape,{
  depth:depth-2*edge,bevelThickness:edge,bevelSize:edge,bevelOffset:-edge,
  bevelSegments:3,curveSegments:14
}).translate(0,0,-depth/2+edge)

function pierce(shape,x,y,r){
  const hole=new T.Path()
  hole.absarc(x,y,r,0,tau,true)
  shape.holes.push(hole)
}

// Raised lips catch the light. Darken the recesses and vary the polished
// surfaces in part coordinates so the wear follows the metal as it turns.
function casting(parts,metalness=.46,roughness=.34){
  const pieces=parts.map(([part,tone,edge=tone])=>{
    const g=part.index?part.toNonIndexed():part
    const {position:p,normal:n}=g.attributes
    const rgb=new Float32Array(p.count*3)
    const color=new T.Color(),base=new T.Color(tone),lip=new T.Color(edge)
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i),nz=n.getZ(i)
      const scuff=sin(7.1*x+2*y+15*z)*cos(3.2*y+x)*.11
      const high=nz>.17&&nz<.97
      color.copy(high?lip:base).multiplyScalar((nz<.15?.56:1)+scuff)
      color.toArray(rgb,i*3)
    }
    g.setAttribute('color',new T.BufferAttribute(rgb,3))
    return g
  })
  const mat=new T.MeshStandardMaterial({vertexColors:true,metalness,roughness})
  return new T.Mesh(mergeGeometries(pieces),mat)
}

function makeBow(parts){
  const points=[],border=[]
  for(let i=0;i<96;i++){
    const a=tau*i/96,r=17.65-3.12*cos(a*3)-.64*cos(a*6)
    points.push(new T.Vector2(bowX+r*cos(a),r*sin(a)))
    border.push(new T.Vector3(bowX+(r-1.92)*cos(a),(r-1.92)*sin(a),2.49))
  }
  const bow=new T.Shape(points)
  for(let i=0;i<3;i++){
    const a=PI+i*tau/3,x=bowX+10.8*cos(a),y=10.8*sin(a)
    pierce(bow,x,y,5.45)
    parts.push([torus(6.65,.38).translate(x,y,2.54),light])
  }
  parts.push([cut(bow,5.1,1.04),brass,light],
    [new T.TubeGeometry(new T.CatmullRomCurve3(border,true),96,.36,6,true),0x98612d,light],
    [relief(4.35,2.74,bowX),patina],
    [torus(4,.63).translate(bowX,0,3.1),light],
    [new T.SphereGeometry(1,20,10).scale(2.52,2.52,1.18).translate(bowX,0,3.08),brass,light])
}

function skeletonKey(){
  const parts=[]
  makeBow(parts)
  parts.push([turned([[0,-21],[3.8,-21],[4.2,-18],[5,-17],[5.6,-15.6],[5.5,-13.4],
    [4.1,-11.9],[4.2,-10.5],[3.13,-9],[3.13,23],[3.6,24],[3.6,26],
    [3.08,27],[3.08,44.1],[2.46,45.5],[1.48,45.5],[1.48,40],[0,40]]),brass,0xe4b566])
  for(const [x,r,w,tint] of [[-15.1,5.48,.63,light],[-11.7,4.4,.67,patina],[-9.6,3.91,.71,light],
    [-6.3,3.11,.24,patina],[-5.1,3.11,.24,patina],[20.5,3.1,.28,patina],[23.7,3.74,.68,light],
    [25.9,3.63,.43,patina],[43.5,3.12,.4,light]]){
    parts.push([torus(r,w).rotateY(PI/2).translate(x,0,0),tint])
  }
  // The wards are cut through the bit itself, including the two stepped slots.
  const bit=new T.Shape([[26,-1],[42.8,-1],[42.8,-7],[39.5,-7],[39.5,-9.5],[42.8,-9.5],
    [42.8,-14.7],[37.2,-14.7],[37.2,-11.6],[34.6,-11.6],[34.6,-15.6],
    [29.8,-15.6],[29.8,-10],[26,-10],[26,-7.2],[32.6,-7.2],[32.6,-5.1],[26,-5.1]]
    .map(p=>new T.Vector2(...p)))
  parts.push([cut(bit,4.2,.6),brass,light])
  return casting(parts)
}

function fob(){
  // Anchor the fob at the eyelet, not its centre. Its swing is independent
  // from the key, and the link threads both the eyelet and the lower leaf.
  const tag=new T.Group()
  const hide=new T.Shape()
  hide.moveTo(-8.75,-5)
  hide.lineTo(-5.1,3.3)
  hide.quadraticCurveTo(0,6.8,5.1,3.3)
  hide.lineTo(8.75,-5)
  hide.lineTo(8.75,-24.6)
  hide.quadraticCurveTo(8.75,-28.8,0,-30.8)
  hide.quadraticCurveTo(-8.75,-28.8,-8.75,-24.6)
  hide.closePath()
  pierce(hide,0,0,2.66)
  const leather=[[cut(hide,2.32,.7),0x8b2921,0xc26240]]
  for(const side of [-1,1]){
    for(let i=0;i<8;i++){
      leather.push([new T.BoxGeometry(.42,1.57,.29).translate(7.1*side,-5.7-2.6*i,1.18),0xe2aa74])
    }
  }
  const seal=new T.Shape([[0,-8.7],[1.32,-14.3],[4.6,-16],[1.32,-17.7],[0,-23.3],
    [-1.32,-17.7],[-4.6,-16],[-1.32,-14.3]].map(p=>new T.Vector2(...p)))
  tag.add(casting(leather,.025,.69),casting([
    [torus(2.64,.84).translate(0,0,1.08),brass,light],
    [cut(seal,.33,.09).translate(0,0,1.24),0xd6a35b],
    [relief(1.1,1.48,0,-16),0x8b4a28]
  ]))
  return tag
}

export function makeKey(parent){
  const frame=new T.Group(),key=skeletonKey(),tag=fob()
  key.rotation.z=-PI/6
  const x=bowX*cos(key.rotation.z),y=bowX*sin(key.rotation.z)-10.8
  const link=casting([[torus(7.6,.89).rotateY(1.06),brass,light]])
  link.position.set(x,y-7.6,0)
  tag.position.set(x,y-15.2,0)
  frame.rotation.set(-.29,-.24,0)
  frame.add(key,link,tag)
  parent.add(frame)
  return (focus,time)=>{
    tag.rotation.z=.25+focus*(.13+.21*sin(time*4.3))
    tag.rotation.y=-.12+.13*focus*cos(time*4.3)
    frame.rotation.y=-.24+.25*focus
  }
}
