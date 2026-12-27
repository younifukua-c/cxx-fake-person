import * as T from '/three/three.module.js'
import {surface} from './estate-surfaces.js'
import {roofLift} from '../core/home-scale.js'

// Fired masonry is confined to the chimney above the timber siding.
const wallSpan=375
export function chimney({beam,rod},p,centre){
  const stack=new T.Group()
  stack.position.y=roofLift
  p.add(stack)
  const body=new T.BoxGeometry(66,185,53,8,18,7)
  const {position,normal,uv:coords}=body.attributes
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
    const u=normal.getX(i)?z:x
    coords.setXY(i,.46+u/wallSpan,.43+y/wallSpan)
  }
  const flue=surface('oldbrick',{prop:true,tint:0xeaafb0,normal:1.04,rough:1.04})
  flue.name='Fired brick and mortar'
  flue.aoMapIntensity=1.18
  flue.vertexColors=false
  const shaft=new T.Mesh(body,flue)
  shaft.name='Chimney stack'
  shaft.castShadow=shaft.receiveShadow=true
  const x=centre+359,z=-193
  shaft.position.set(x,399,z)
  stack.add(shaft)
  for(const [y,w,h] of [[473,72,5],[482,76,6],[492,81,8]])
    beam(stack,'stone',0x95806b,x,y,z,w,h,w-12)
  for(const t of [-1,1]){
    rod(stack,'iron',0x765042,[x+t*16,495,z],[x+t*16,517,z],21)
    rod(stack,'iron',0x8a5b46,[x+t*16,512,z],[x+t*16,519,z],25)
    rod(stack,'matte',0x171514,[x+t*16,518,z],[x+t*16,519.4,z],18)
  }
}
