import * as T from '/three/three.module.js'
import {penWater,penCapacity,spigot,penValve} from '../core/pen-water.js'
import {group} from './estate-craft.js'
import {trackHandle} from './house-reach.js'

// The downpipe enters a covered, banded tank on the inside of the rail.
// The spindle passes through the fence and the lever stays on the path.
export function troughSupply(a,pen,tub){
  const {beam,rod}=a
  const iron=0x63574c,zinc=0x989994,copper=0xb08048
  const tank=group(pen,230,0,-23)
  tank.name='Byre rain cistern'
  for(const z of [-24,24])beam(tank,'wood',0x714c34,0,9,z,51,17,10)
  beam(tank,'iron',zinc,0,67,0,46,101,68)
  for(const y of [17,40,92,118])beam(tank,'iron',iron,0,y,0,48,3,70)
  beam(tank,'iron',0x767878,0,121,0,49,3,71)
  for(const z of [-32,32])for(const x of [-22,22])rod(tank,'iron',iron,[x,17,z],[x,119,z],4)
  for(const h of [40,92])for(const x of [-18,18])
    rod(tank,'brass',copper,[x,h,34],[x,h,36],2.1)
  rod(pen,'iron',zinc,[272,214,-29],[272,158,-29],9)
  rod(pen,'iron',zinc,[272,158,-29],[234,139,-29],9)
  rod(pen,'iron',zinc,[234,139,-29],[234,120,-29],9)
  rod(pen,'iron',iron,[234,122,-29],[234,127,-29],15)
  const {x,h,z}=spigot
  rod(pen,'brass',copper,[247,h,z],[x,h,z],6)
  rod(pen,'iron',iron,[x-6,h,z],[x,h,z],12)
  const lever=group(pen,x,h,z)
  rod(lever,'brass',copper,[0,0,0],[0,0,18],4)
  rod(lever,'wood',0x89522a,[0,0,10],[0,0,22],6)
  const grip=group(lever,0,0,16)
  grip.name='Trough valve grip'
  rod(pen,'brass',copper,[211,61,-24],[160,61,-24],6)
  rod(pen,'brass',copper,[160,61,-24],[160,49,-24],6)
  for(const u of [202,193,166])rod(pen,'iron',iron,[u,61,-24],[u+4,61,-24],9)
  beam(tub,'wood',0x654b38,0,6,0,94,3,46)
  const water=new T.MeshStandardMaterial({color:0x829693,roughness:.16,transparent:true,depthWrite:false,vertexColors:true})
  const surface=new T.Mesh(new T.PlaneGeometry(91,42,36,18).rotateX(-Math.PI/2),water)
  surface.name='Trough water'
  surface.receiveShadow=true
  tub.add(surface)
  const pos=surface.geometry.attributes.position
  const colors=new T.BufferAttribute(new Float32Array(3*pos.count),3)
  const ripple=new Float32Array(pos.count),meniscus=new Float32Array(pos.count)
  for(let i=0;i<pos.count;i++){
    const x=Math.abs(pos.getX(i)),z=Math.abs(pos.getZ(i))
    const gap=Math.min(45.5-x,21-z)
    ripple[i]=Math.hypot(x,z)
    meniscus[i]=.32*Math.exp(-1.8*gap)
    const light=.4+.6*T.MathUtils.smoothstep(gap,0,11)
    colors.setXYZ(i,light,light,light)
    pos.setY(i,meniscus[i])
  }
  surface.geometry.setAttribute('color',colors)
  const clear=new T.MeshStandardMaterial({color:0xccdedd,roughness:.12,transparent:true,opacity:.64,depthWrite:false})
  const stream=new T.Mesh(new T.CylinderGeometry(1.64,1.12,1,12),clear)
  stream.name='Trough inlet'
  pen.add(stream)
  let lastFlow=-Infinity,rippling=false
  return (t,life,action,phase)=>{
    const {open,tub:litres}=penWater(life)
    const using=action?.farmFixture===penValve.id
    const turn=using?T.MathUtils.smoothstep(phase,.31,.76):0
    lever.rotation.x=(open?1-turn:turn)*Math.PI*.46
    if(using)trackHandle(action.homeReach,grip,pen.parent)
    surface.visible=litres>0
    water.opacity=.22+.46*Math.sqrt(litres/penCapacity.tub)
    surface.position.y=7.7+28*litres/penCapacity.tub
    stream.visible=open
    if(open){
      lastFlow=t
      stream.scale.y=49-(surface.position.y+tub.position.y)
      stream.position.set(160,49-stream.scale.y/2,-24)
    }
    if(!open&&!rippling)return
    const amplitude=Math.exp(-2.6*Math.max(0,t-lastFlow))
    rippling=amplitude>.01&&surface.visible
    for(let i=0;i<pos.count;i++){
      const r=ripple[i]
      const wave=rippling?.68*amplitude*Math.sin(.78*r-11*t)*Math.exp(-.076*r):0
      pos.setY(i,meniscus[i]+wave)
    }
    pos.needsUpdate=true
    surface.geometry.computeVertexNormals()
  }
}
