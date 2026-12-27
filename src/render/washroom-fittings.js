import * as T from '/three/three.module.js'
import {ground,group} from './estate-craft.js'
import {centimeters} from '../core/home-scale.js'
import {primaryPassage} from '../core/primary-bath.js'
import {bathroom,primaryBathroom,vanityRim,bathCaddy,dispensers} from '../core/wash-layout.js'
import {bathMode,doses} from '../core/bath-care.js'
import {bathTowels} from './bath-linen.js'
import {cutSlab,drain,mixer,runningWater,vessel,waterSurface} from './plumbing.js'

const china=0xfff9ea,walnut=0x57301f,oak=0x996542,brass=0xdbaa74
const sides=[-1,1]
function fixture(a,layout,name){
  const p=ground(a.scene,...layout.origin)
  p.name=name
  p.rotation.y=layout.yaw
  return p
}

// The label, pump collar, neck and nozzle are separate from the bottle
// colour. A spent pump stays on its shelf with its plunger locked down.
function dispenser(a,p,x,z,tint,name){
  const base=group(p,x,0,z)
  base.name=name
  a.shade(base,0,0,12,12,.12)
  a.turn(base,'enamel',tint,0,0,0,[[0,0],[3.3,0],[4,1],[4.1,3],[4.1,15],
    [4,16],[3.8,17],[3.2,17.6],[2.1,18.1],[2,19],[0,19]])
  a.turn(base,'matte',0xffefcc,0,0,0,[[4.16,4],[4.16,13.2]])
  for(const y of [4.35,12.66])a.turn(base,'brushed',brass,0,y,0,[[4.18,0],[4.18,.19]])
  // A leaf and a small flower read from either the doorway or the tub.
  for(const angle of [-1.46,0,Math.PI]){
    const seal=group(base,0,8.55,0)
    seal.rotation.y=angle
    if(name==='Shampoo'){
      for(const k of sides)a.oval(seal,'matte',tint,k*.58,k*.58,4.15,.8,1.82,.11,0,0,-.55*k)
      a.rod(seal,'matte',tint,[0,-1.95,4.19],[0,1,4.19],.13)
    }else{
      for(let j=0;j<5;j++){
        const t=j*2*Math.PI/5
        a.oval(seal,'matte',tint,-Math.sin(t),Math.cos(t),4.11,.74,1.18,.14,0,0,t)
      }
      a.oval(seal,'brushed',brass,0,0,4.18,.76,.76,.09)
    }
  }
  a.turn(base,'brushed',brass,0,18.6,0,[[0,0],[2.3,0],[2.35,.3],[2.35,2.4],[2,2.7],[0,2.7]])
  const pump=group(base,0,20.8,0)
  a.rod(pump,'nickel',china,[0,0,0],[0,3,0],1.6)
  a.rounded(pump,'blackiron',0x38241a,0,3.3,1.6,2.7,1.55,7,.7)
  a.rod(pump,'blackiron',0x33231c,[0,3.2,4.6],[0,2,4.6],1.15)
  return pump
}

function vanity(a,unit,master=false){
  const p=fixture(a,unit,master?'Family washstand':'Washstand')
  const {width:w,length:d}=unit,r=vanityRim
  const span=master?44:61,front=d/2+8,aperture=master?30:41
  const counter=group(p,0,r,d/2+5)
  counter.name='Undermount basin'
  cutSlab(a,counter,'worktop',0xf0e4ce,w,d,5.6,[[span,aperture,12,0,4]],.55)
  const bowl=group(counter,0,0,4)
  vessel(a,bowl,'enamel',china,[
    [span+12,aperture+11,15,-5.61],[span-.6,aperture-.6,12,-5.61],
    [span-1.2,aperture-1.2,12,-6.2],[span-2,aperture-2,12,-7.5],
    [span-5,aperture-5,11,-14],[span-9,aperture-9,10,-18],[span-15,aperture-15,9,-21],
    [span-25,aperture-22,6,-22.3],[15,11,5,-23],[8,8,4,-23.4]])
  drain(a,bowl,0,-23.4,0)
  const {tap,spout,reach}=mixer(a,counter,0,-d/2+7)
  const water=runningWater(tap,spout,reach,22)
  const soap=dispenser(a,counter,w/2-9,-d/2+11,0x587e73,'Hand soap')
  soap.parent.scale.setScalar(.83)
  const crock=group(counter,-w/2+10,-.1,-d/2+11)
  a.turn(crock,'enamel',0xe1dfcf,0,0,0,[[0,0],[4,0],[5,1],[5,12],[4.3,12.4],[4.1,11.9],[4,2],[0,2]])
  for(const k of sides){
    const brush=group(crock,k,2,0)
    brush.rotation.z=-.13*k
    a.rod(brush,'enamel',k<0?0x457276:0xab6451,[0,0,0],[0,19,0],1.28)
    a.rounded(brush,'enamel',china,0,20,.55,1.4,3.5,1.3,.55)
  }
  // Recess the cupboard carcass around the bowl rather than filling it.
  const depth=d+1
  a.shade(p,0,front,w*1.45,d*1.65,1.1)
  a.rounded(p,'wood',walnut,0,5,front-2,w-12,10,d-12,1.2)
  a.beam(p,'wood',walnut,0,(r-15)/2,front-2,w-6,r-35,d-5)
  for(const k of sides){
    a.beam(p,'wood',oak,k*(w/2-5),r/2-2,front-2,5,r-7,d-2)
    const u=k*(w-9)/4
    a.rounded(p,'wood',oak,u,(r-16)/2,depth+2,(w-9)/2-1,r-34,4,1)
    a.rounded(p,'wood',walnut,u,(r-16)/2,depth+4,(w-9)/2-9,r-43,1.5,.7)
    a.rounded(p,'wood',0x825031,u,(r-16)/2,depth+5,(w-9)/2-13,r-47,1.6,.7)
    a.oval(p,'brushed',brass,k*7,r-35,depth+7,2.2,2.2,2.1)
  }
  a.rounded(p,'wood',oak,0,r-15,depth+2,w-6,18,4,1)
  a.rounded(p,'wood',walnut,0,r-15,depth+4,w-16,11,1.2,.5)
  return {p,water}
}

function closet(a,unit,name){
  const p=fixture(a,unit,name)
  const seat=centimeters(43),tank=centimeters(80)
  const {rounded,turn,rod,oval}=a
  a.shade(p,0,40,76,94,1)
  rounded(p,'enamel',china,0,seat*.5,20,29,seat,28,5)
  rounded(p,'enamel',china,0,(seat+tank-9)/2,18,47,tank-seat+2,22,4)
  rounded(p,'enamel',china,0,tank-2,18,49,4,24,1.9)
  turn(p,'nickel',0xdbc6a0,0,tank,18,[[0,0],[4,0],[3.8,.64],[0,.64]])
  for(const s of sides)oval(p,'brushed',brass,1.52*s,tank+.68,18,1.44,.35,2.4)
  turn(p,'enamel',china,0,0,54,[[0,0],[14,0],[14,2],[12,5],[10,seat-26],[13,seat-22],
    [19,seat-17],[22,seat-10],[22,seat-6],[21,seat-5],[16,seat-5],[15,seat-10],[12,seat-18],
    [6,seat-26],[0,seat-26]],1,1,1.28)
  for(const s of sides){
    rod(p,'nickel',brass,[s*10,seat-6,30],[s*10,seat,30],3)
    oval(p,'enamel',china,s*9,seat-4,37,3,2,3)
  }
  turn(p,'enamel',0xf9ead4,0,seat-4,54,[[15,0],[21,0],[22,1],[22,3],[21,4],[15,4],[14,3],[14,1],[15,0]],1,1,1.28)
  oval(p,'enamel',0x799da1,0,seat-17,54,11,.22,14)
  rod(p,'nickel',brass,[-34,68,1],[-34,68,13],2)
  rod(p,'nickel',brass,[-34,68,12],[-53,68,12],2)
  rod(p,'matte',0xf3e7d0,[-36,68,12],[-50,68,12],13)
  rounded(p,'matte',0xefe2c9,-43,63,18.4,14,11,.43,.16)
}

function bath(a,unit,name){
  const p=fixture(a,unit,name)
  const {width:w,length:d}=unit,h=bathCaddy.height
  a.shade(p,0,0,w*1.65,d*1.45,1)
  a.rounded(p,'wood',walnut,0,5,0,w-15,10,d-21,4)
  vessel(a,p,'enamel',china,[
    [w-14,d-18,22,8],[w-9,d-13,22,9],[w-6,d-9,21,13],[w-3,d-5,20,h-7],
    [w-1,d-2,20,h-6],[w,d,20,h-4],[w,d,20,h-2],[w-2,d-2,20,h],
    [w-15,d-17,20,h],[w-18,d-20,20,h-1],[w-20,d-22,22,h-3],
    [w-28,d-43,26,27],[w-32,d-55,24,20],[w-40,d-64,22,16],
    [w-47,d-76,19,14],[w-56,d-86,17,13],[1,1,.4,13]])
  drain(a,p,0,13.2,-54)
  const filler=group(p,0,h,-d/2+5)
  const {tap,spout,reach}=mixer(a,filler,0,0)
  const stream=runningWater(tap,spout,reach,h-21)
  const water=group(p)
  water.name='Bath water'
  waterSurface(water,w-21,d-25,23)
  const shelf=group(p,0,h,bathCaddy.z)
  const top=4
  for(const x of [-w*.43,w*.43])a.rounded(shelf,'wood',oak,x,1,0,6,2,25,1)
  for(const z of [-9,0,9])a.rounded(shelf,'wood',0xe9b17a,0,3,z,w+2,2,8.4,.65)
  for(const x of [-w*.43,w*.43])for(const z of [-9,9])
    a.oval(shelf,'brushed',brass,x,top,z,1.26,.29,1.26)
  const pumps=[
    dispenser(a,shelf,dispensers.shampoo.x,1,0x5b877d,'Shampoo'),
    dispenser(a,shelf,dispensers.gel.x,1,0xad643a,'Body wash')
  ]
  for(const head of pumps)head.parent.position.y=top
  bathTowels(a,shelf,top)
  return {water,stream,pumps}
}

function fittings(a,layout,key){
  const master=key==='primary'
  const sink=vanity(a,layout.basin,master)
  closet(a,layout.wc,master?'En suite toilet':'Water closet')
  const tub=bath(a,layout.tub,master?'En suite bathtub':'Bathtub')
  function update(people,life){
    const use=life?.plan?.[key],ritual=bathMode(use?.mode)
    const progress=use?T.MathUtils.clamp(((life.bodyMinute??use.started)-use.started)/(use.until-use.started||1),0,1):0
    sink.water.visible=!!use&&!ritual&&(use.mode==='wash'||progress>.76)||
      master&&people.some(p=>p.active?.washing==='familyBasin'&&p.active.started)||
      people.some(p=>p.active?.cupSource===(master?'familyBasin':'bathVanity')&&p.cupProgress>.36&&p.cupProgress<.86)
    tub.stream.visible=!!ritual&&(progress<.26||progress>.76&&progress<.9)
    tub.water.visible=!!ritual&&progress>0
    const full=ritual?.uses.includes('gel')
    const fill=Math.min(1,progress/.25,(1-progress)/.16)*(full?1:.16)
    tub.water.position.y=16+fill*38
    tub.water.scale.set(.74+fill*.26,1,.78+fill*.22)
    for(const [i,item] of ['shampoo','gel'].entries()){
      const push=ritual?.uses.includes(item)&&Math.abs(progress-(.32+i*.14))<.036
      tub.pumps[i].position.y=life&&(!doses(life,item,key)||push)?18.7:20.8
    }
  }
  return {vanity:sink.p,update}
}

export function washroomFittings(a){
  const shared=fittings(a,bathroom,'indoor'),family=fittings(a,primaryBathroom,'primary')
  return {vanity:shared.vanity,family:family.vanity,update(people,life){
    shared.update(people,life)
    family.update(people,life)
  }}
}

// The shared washroom retains its occupancy lamp. The en suite has a
// separate, manually switched frosted tube on the inside of the partition.
export function familyMirrorLamp(a,mirror){
  const base=group(mirror,0,50,12)
  base.name='Family mirror light'
  const id=base.userData.lightId='mirror:family'
  a.rounded(base,'brushed',brass,0,0,-2,52,7,9,1.3)
  for(const sign of sides){
    const x=sign*24
    a.rod(base,'brushed',brass,[x,0,1],[x,0,9],4)
    a.rod(base,'brushed',brass,[x-sign*2,0,9],[x+sign*1,0,9],7)
    a.oval(base,'nickel',0x60472f,x,0,11,1.3,1.3,1.3)
  }
  const glass=new T.MeshStandardMaterial({color:0xfff4df,roughness:.34,emissive:0xffdb9b,emissiveIntensity:0})
  const tube=new T.Mesh(new T.CapsuleGeometry(3,40,5,20),glass)
  tube.rotation.z=Math.PI/2
  tube.position.z=9
  const light=new T.PointLight(0xffdbac,8800,174)
  light.position.set(0,-7,23)
  light.userData.id=id
  light.userData.applyPower=on=>{glass.emissiveIntensity=on?1.1:0}
  // The switch faces the basin aisle. Its stance clears the vanity front.
  const [along]=primaryPassage.local(...primaryBathroom.basin.at)
  light.userData.wallPlate=[primaryPassage.name,along,centimeters(113),12.5]
  base.add(tube,light)
}
