import * as T from '/three/three.module.js'
import {joint,mesh,seam} from './sculpt.js'
import {turned,ring,finish} from './interior-craft.js'
import {cupSize} from '../core/drinking.js'

const glaze=finish('glaze',0xe8debf),blue=finish('glaze',0x214454)
const gold=finish('brass',0xce9751),wear=finish('hide',0x986845)
const water=new T.MeshStandardMaterial({color:0x78afba,roughness:.12,metalness:.25,side:T.DoubleSide})
export const lip=60,radius=29
export const fraction=cup=>T.MathUtils.clamp((cup.ml||0)/cupSize,0,1)

// One enamel vessel in actor units, origin at the foot. The table pass
// scales this same profile rather than drawing a second kind of cup.
export function enamelCup(parent){
  const root=joint(parent)
  turned(root,glaze,0,0,0,[[0,1],[20,1],[21,0],[24,0],[26,3],[27,10],[29,58],
    [29,60],[27,60],[26.5,57],[24,8],[21,5],[0,5]],40)
  ring(root,blue,0,lip,0,radius-1,2)
  ring(root,blue,0,4,0,25.8,1.55)
  ring(root,blue,0,50,0,28.7,1.3)
  ring(root,gold,0,46,0,28.6,.57)
  const handle=seam(root,blue,4.3,[[-26,49,0],[-41,50,0],[-51,42,0],[-51,22,0],[-43,14,0],[-25,11,0]])
  handle.userData.wallRadius=radius
  // A fired spruce sprig on both sides.
  for(const side of [-1,1]){
    seam(root,blue,1.23,[[0,15,27.4*side],[0,37,28.2*side]])
    for(let i=0;i<3;i++){
      const w=11-i*2,h=19+i*6
      seam(root,blue,1.55,[[-w,h,26.6*side],[0,h+6,28.1*side],[w,h,26.6*side]])
    }
  }
  const residue=joint(root)
  ring(residue,wear,0,44,0,25.84,.88)
  for(const a of [.65,2.7,3.1]){
    const spot=mesh(residue,new T.SphereGeometry(1,8,6),wear,Math.sin(a)*28.75,54,Math.cos(a)*28.75)
    spot.scale.set(1.6,2+Math.sin(a*5),1.5)
  }
  const level=mesh(root,new T.CircleGeometry(1,36),water)
  level.castShadow=false
  const pos=level.geometry.attributes.position
  // Offset the free surface against the tilt of the cup. Cap it at the
  // low lip and trim its far edge to the inside of the base when sipping.
  function fill(amount,dirty,tilt=0){
    residue.visible=!!dirty
    level.visible=amount>0
    if(!level.visible)return
    const slope=Math.tan(tilt),y=Math.min(6+49*amount,59-26*Math.abs(slope))
    for(let i=0;i<pos.count;i++){
      const a=(i-1)*Math.PI/18
      const z=i?26*Math.sin(a):0,h=Math.max(5.3,y+z*slope)
      const r=23.5+(h-5)*.05
      pos.setXYZ(i,i?r*Math.cos(a):0,h,i?r*Math.sin(a):0)
    }
    pos.needsUpdate=true
    level.geometry.computeVertexNormals()
    level.geometry.computeBoundingSphere()
  }
  return {root,fill,handle}
}
