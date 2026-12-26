import * as T from '/three/three.module.js'
import {group} from './estate-craft.js'
import {oakWork} from './hearth-joinery.js'

// Top and bottom sashes run on separate tracks. At full lift the lower
// half is a clear opening. Neither leaf swings over a counter or headboard.
export function doubleHung(a,parent,window){
  const {id,x,width,low,high,count,facade}=window
  const side=facade?-1:1,bay=width/count
  const frame=group(parent,x,0,facade?10:-5)
  frame.name=id
  const lower=group(frame),upper=group(frame)
  lower.name=id+' lower sash'
  upper.name=id+' upper sash'
  const half=(high-low-8)/2
  lower.userData.travel=half-2
  if(!a.surfaces.sashPane)a.surfaces.sashPane=new T.MeshStandardMaterial({
    color:0x92b4be,roughness:.14,metalness:.17,opacity:.16,transparent:true,
    depthWrite:false,side:T.DoubleSide})
  for(const leaf of [lower,upper]){
    const centre=low+4+(leaf===lower?.5:1.5)*half
    const z=leaf===lower?8*side:0
    const timber=oakWork(a,leaf,leaf===lower?137:381)
    const colour=facade?0xffebc0:0x935a35
    for(let n=0;n<count;n++){
      const u=bay*(n-(count-1)/2)
      const glass=new T.PlaneGeometry(bay-12,half-5,16,16)
      const {position,uv}=glass.attributes
      for(let i=0;i<position.count;i++)
        position.setZ(i,.14*Math.cos(uv.getX(i)*12+u)*Math.sin(uv.getY(i)*15))
      glass.computeVertexNormals()
      a.piece(leaf,glass,facade?'casement':'sashPane',0xffffff,u,centre,z,1,1,1)
      for(const s of [-1,1]){
        timber.rail(u+s*(bay/2-6),centre,z,5,half,5,colour)
        timber.rail(u,centre+s*(half/2-2.25),z,bay-14,4.5,5,colour)
      }
      const cols=Math.max(2,Math.round(bay/36))
      for(let i=1;i<cols;i++){
        const col=u+(bay-15)*(i/cols-.5)
        timber.rail(col,centre,z,2.3,half-8,4.6,colour)
        timber.rail(col+.46,centre,z+side*2.4,.8,half-8,.8,0xce9a69)
      }
      if(half>54)timber.rail(u,centre,z,bay-15,2.6,5,colour)
      if(leaf===lower){
        const rail=centre-half/2+3
        for(const s of [-1,1])a.rod(leaf,'brass',0xbc8d5a,[u+s*8,rail,z],[u+s*8,rail,z+side*6],1.2)
        a.rod(leaf,'brass',0xc69254,[u-8,rail,z+side*6],[u+8,rail,z+side*6],1.35)
      }
    }
    timber.finish()
  }
  return lower
}
