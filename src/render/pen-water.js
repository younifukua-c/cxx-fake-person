import * as T from '/three/three.module.js'
import {penWater,penCapacity,spigot,penValve,tubLevel,drinkingTub} from '../core/pen-water.js'
import {channel,waterPose} from '../core/pen-sips.js'
import {group} from './estate-craft.js'
import {trackHandle} from './house-reach.js'
import {waterJet} from './water-jet.js'

function lowTrough({beam,rod},pen,zinc,iron){
  const {x,z,width,level}=channel
  const trough=group(pen,x,0,z)
  trough.name='Poultry drinking channel'
  beam(trough,'iron',iron,0,4,0,width,2,15)
  for(const side of [-1,1]){
    beam(trough,'iron',zinc,0,7,side*7,width,7,1)
    rod(trough,'iron',iron,[-width/2,10,side*7],[width/2,10,side*7],1.8)
    beam(trough,'iron',zinc,side*width/2,7,0,1.5,7,15)
  }
  const end=x+width/2
  rod(pen,'iron',zinc,[end,8,z],[241,8,z],4)
  rod(pen,'iron',zinc,[241,8,z],[241,8,5],4)
  rod(pen,'iron',zinc,[241,8,5],[241,23,5],4)
  const water=new T.Mesh(new T.PlaneGeometry(width-1.5,13).rotateX(-Math.PI/2),
    new T.MeshStandardMaterial({color:0x6a8582,transparent:true,opacity:.72,roughness:.17}))
  water.position.y=level
  water.receiveShadow=true
  trough.add(water)
  return water
}

// The downpipe enters a covered, banded tank on the inside of the rail.
// The spindle passes through the fence and the lever stays on the path.
export function troughSupply(a,pen,tub){
  const {beam,rod}=a
  const iron=0x63574c,zinc=0x989994,copper=0xb08048
  const shallow=lowTrough(a,pen,zinc,iron)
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
  // Feed from the far end, leaving the cow's cheek and nose clear.
  const {width,depth}=drinkingTub
  const jetX=-width*14/36,jetZ=depth*6/18
  const outlet=new T.Vector3(jetX,43,jetZ).applyAxisAngle(new T.Vector3(0,1,0),drinkingTub.turn)
  outlet.x+=drinkingTub.x
  outlet.z+=drinkingTub.z
  rod(pen,'brass',copper,[217,51,4],[202,51,outlet.z],6)
  rod(pen,'brass',copper,[202,51,outlet.z],[outlet.x,51,outlet.z],6)
  rod(pen,'brass',copper,[outlet.x,51,outlet.z],outlet.toArray(),6)
  for(const u of [198,178])rod(pen,'iron',iron,[u,51,outlet.z],[u+4,51,outlet.z],9)
  beam(tub,'wood',0x654b38,0,tubLevel(0)-tub.position.y-1.5,0,width,3,depth)
  const water=new T.MeshStandardMaterial({color:0x829693,roughness:.16,transparent:true,depthWrite:false,vertexColors:true})
  const surface=new T.Mesh(new T.PlaneGeometry(width,depth,36,18).rotateX(-Math.PI/2),water)
  surface.name='Trough water'
  surface.receiveShadow=true
  tub.add(surface)
  const pos=surface.geometry.attributes.position
  const colors=new T.BufferAttribute(new Float32Array(3*pos.count),3)
  const ripple=new Float32Array(pos.count),meniscus=new Float32Array(pos.count)
  const mouth=new Float32Array(pos.count)
  for(let i=0;i<pos.count;i++){
    const x=Math.abs(pos.getX(i)),z=Math.abs(pos.getZ(i))
    const gap=Math.min(width/2-x,depth/2-z)
    ripple[i]=Math.hypot(pos.getX(i)-jetX,pos.getZ(i)-jetZ)
    mouth[i]=Math.hypot(pos.getX(i)-26,pos.getZ(i)-9)
    meniscus[i]=.32*Math.exp(-1.8*gap)
    const light=.4+.6*T.MathUtils.smoothstep(gap,0,11)
    colors.setXYZ(i,light,light,light)
    pos.setY(i,meniscus[i])
  }
  surface.geometry.setAttribute('color',colors)
  const stream=waterJet(pen,'Trough inlet')
  let lastFlow=-Infinity,lastSip=-Infinity,rippling=false
  return (t,life,action,phase)=>{
    const {open,tub:litres}=penWater(life)
    const using=action?.farmFixture===penValve.id
    const turn=using?T.MathUtils.smoothstep(phase,.31,.76):0
    lever.rotation.x=(open?1-turn:turn)*Math.PI*.46
    if(using)trackHandle(action.homeReach,grip,pen.parent)
    shallow.visible=surface.visible=litres>0
    water.opacity=.22+.46*Math.sqrt(litres/penCapacity.tub)
    surface.position.y=tubLevel(litres)-tub.position.y
    stream.mesh.visible=open
    if(open){
      lastFlow=t
      stream.update(outlet,outlet.y-surface.position.y-tub.position.y,125,1.64,1.05,0,t)
    }
    const sipping=waterPose(life)?.dip>.94
    if(sipping)lastSip=t
    if(!open&&!rippling&&!sipping)return
    const amplitude=Math.exp(-2.6*Math.max(0,t-lastFlow))
    const sip=Math.exp(-3.3*Math.max(0,t-lastSip))
    rippling=(amplitude>.01||sip>.01)&&surface.visible
    for(let i=0;i<pos.count;i++){
      const r=ripple[i]
      const swell=.68*Math.sin(.78*r-11*t)
      const wake=.18*Math.sin(.57*r-8*t)*Math.sin(r*.31)
      const wave=rippling?amplitude*(swell+wake)*Math.exp(-.076*r):0
      const ring=rippling&&sip>.01?.56*sip*Math.sin(.63*mouth[i]-10*t)*Math.exp(-.085*mouth[i]):0
      pos.setY(i,meniscus[i]+wave+ring)
    }
    pos.needsUpdate=true
    surface.geometry.computeVertexNormals()
  }
}
