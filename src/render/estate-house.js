import * as T from '/three/three.module.js'
import {ground,depth,vertical,group} from './estate-craft.js'
import {portico} from './estate-portico.js'
import {porchDoor} from './porch-door.js'
import {modeledRooms} from './estate-rooms.js'
import {kitchenAndBath} from './estate-kitchen.js'
import {hoodState} from '../core/range-hood.js'
import {bedroomDoors} from './estate-bedroom-doors.js'
import {parlourTV} from './parlour-tv.js'
import {hearth} from '../core/hearth.js'
import {wallHeight} from '../core/home-scale.js'

// Fit to the same wall axes as the room. Measurements along the wall use
// unprojected depth, and the original interaction pins refer to case centres.
function appliances(a){
  const {scene,beam,rod}=a
  const oak=0xb38353,walnut=0x6c4126,black=0x211b17,gold=0xc69454
  const dial=(p,x,y,z,r)=>{
    for(const [offset,radius,color] of [[0,r+1,gold],[1,r,black],[3,r*.63,0x604632]]){
      rod(p,'iron',color,[x,y,z+offset],[x,y,z+offset+2],radius*2)
    }
    beam(p,'iron',0xffdfa1,x+1,y+r*.5,z+5,r*.18,r*.72,.5,0,0,-.39)
  }
  const cabinet=(name,x,y,line,distance)=>{
    const [x0,y0,x1,y1]=line,gradient=(y1-y0)/(x1-x0)
    const angle=-Math.atan(gradient/depth)
    const base=y0+(x-x0)*gradient+depth*distance/Math.cos(angle)
    const p=ground(scene,x,base)
    p.rotation.y=angle
    p.name=name
    return [p,(base-y)/vertical]
  }

  // Shortwave set on a wall bracket, just under the front desk window.
  // Bring the front edge beyond the loose lower folds of the muslin.
  const [radio,r]=cabinet('ReceptionRadio',1337,514,[1171,483,1494,600],49)
  beam(radio,'wood',oak,0,r-20,-17,74,4,66)
  for(const s of [-1,1]){
    const x=s*23
    rod(radio,'iron',black,[x,r-43,-46],[x,r-22,10],2.5)
    beam(radio,'iron',black,x,r-32,-48,4,24,5)
    beam(radio,'matte',black,x,r-17,0,8,3,13)
    beam(radio,'wood',oak,0,r+s*15,0,62,3,21)
    rod(radio,'iron',gold,[s*12,r+16,0],[s*12,r+22,0],2)
  }
  rod(radio,'iron',black,[-12,r+22,0],[12,r+22,0],3.6)
  beam(radio,'wood',walnut,0,r,0,60,28,20)
  beam(radio,'matte',black,0,r,10,56,25,1.8)
  for(let i=0;i<9;i++)beam(radio,'wood',oak,-10,r+10-i*2.5,11,31,1.1,1.5)
  beam(radio,'bulb',0xffbd65,16,r+6,11,19,5,1)
  for(let i=0;i<10;i++)beam(radio,'iron',black,8+i*1.7,r+7,11.8,.46,i%3?1.5:3,.5)
  beam(radio,'iron',0xc64126,18,r+6,12,.8,5,.45)
  for(const x of [11,22])dial(radio,x,r-5,11,3.4)
  return parlourTV(a)
}

export function house(a){
  const {scene,beam,rod,glow,shade}=a
  const wood=0xb48153,dark=0x724b33,iron=0x48382d
  const foundation=ground(scene,0,0)
  foundation.name='Lodge'
  const flicker=modeledRooms(a),kitchen=kitchenAndBath(a)
  const updateDoors=bedroomDoors(a)
  const updateTV=appliances(a)

  // Physical timber caps, masonry, uprights and lintels at cut edges.
  function beamBetween([x,y],[u,w],h,size,colour=wood){
    const dz=(w-y)/depth
    beam(foundation,'wood',colour,(x+u)/2,h,(y+w)/2/depth,Math.hypot(u-x,dz),size,size*1.3,0,-Math.atan2(dz,u-x))
  }
  for(const [p,q] of [[[20,217],[504,150]],[[504,150],[947,92]],[[920,121],[1380,57]],[[1380,57],[1559,389]]]){
    beamBetween(p,q,wallHeight,9,dark)
    for(const [x,y] of [p,q])beam(foundation,'wood',dark,x,wallHeight/2,y/depth,14,wallHeight,16)
  }
  // Uprights and caps must follow the section of wall they belong to.
  for(const [name,[x,y,u,w]] of [['Hearth room',hearth.wall],['Store shelves',[55,793,406,732]]]){
    const parent=scene.getObjectByName(name)
    const span=Math.hypot(u-x,(w-y)/depth)
    beam(parent,'wood',dark,span/2,wallHeight,0,span,9,12)
    for(const edge of [0,span])beam(parent,'wood',dark,edge,wallHeight/2,0,14,wallHeight,16)
  }
  for(let i=0;i<4;i++)beamBetween([150,938+i*4],[1236,729+i*4],-9+i*7,8,i===3?wood:dark)
  for(let i=0;i<28;i++){
    const x=176+39*i
    beam(foundation,'stone',i%3?0x463e37:0x655448,x,-17,(942-(x-150)*.19)/depth,43,24,32,0,.39)
  }
  const surround=ground(scene,1290,774)
  surround.rotation.y=-.46
  beam(surround,'wood',dark,0,-14,0,173,18,93)
  for(let i=0;i<4;i++)beam(surround,'wood',i%2?wood:dark,0,-4,i*22-33,173,9,21.4)
  for(const x of [170,425,625,813,1226]){
    const z=(938-(x-150)*.19)/depth
    beam(scene,'wood',dark,x,5,z,32,52,33)
    beam(scene,'stone',0x615045,x,33,z,45,9,44)
  }
  const hearthWall=scene.getObjectByName('Hearth room')
  const fire=group(hearthWall,hearth.center,46,42)
  const flame=glow(fire,0,2,16,168,0xff7e26,.32)
  const ember=new T.PointLight(0xff963c,21400,320)
  ember.position.set(0,1,36);fire.add(ember)
  const deck=ground(scene,1470,793)
  beam(deck,'wood',dark,0,-15,-1,265,15,221)
  deck.name='Entry porch'
  deck.rotation.y=.43
  const porch=group(deck)
  porch.name='Porch uprights'
  for(let i=0;i<13;i++)beam(deck,'wood',i%3?wood:0x94613e,0,-6,i*17-110,266,12,16.7)
  // Raise the roof assembly as one piece, leaving the deck and rails at grade.
  const canopy=group(porch,0,104,0)
  portico(a,porch,canopy,deck)
  for(const s of [-1,1]){
    beam(porch,'wood',dark,s*127,155,-108,15,314,15)
    for(const h of [15,307])beam(porch,'iron',iron,s*127,h,-108,20,13,20)
    rod(canopy,'wood',wood,[s*127,156,-108],[s*73,218,-108],9)
    if(s===1){
      for(let i=0;i<10;i++)beam(porch,'wood',wood,127,36,90-i*20,6,73,6)
      beam(porch,'wood',wood,127,75,-5,10,9,194)
    }
    const roof=group(canopy)
    roof.position.y=272;roof.rotation.z=-s*.4
    for(let i=0;i<=4;i++)beam(roof,'wood',dark,s*78,-7,112-i*58,158,11,11)
  }
  beam(canopy,'iron',0x3b3535,0,276,0,11,9,269)
  const light=a.lamp(canopy,91,178,105)
  for(const side of [-1,1]){
    shade(porch,side*127,106,89,93,1.2)
  }
  for(let i=-7;i<=7;i++)rod(canopy,'iron',0x78604c,[0,275,i*18-8],[0,275,i*18+10],13)
  for(let i=0;i<3;i++)shade(porch,0,115+i*21,464,35,-2.4-i*6)
  for(const z of [-89,103])shade(porch,0,z,510,143,1.4)
  // Iron gutter with rolled lip and downspout, supported off the timber.
  for(const s of [-1,1]){
    const x=s*151
    rod(canopy,'iron',0x47413a,[x,206,-136],[x,206,137],9)
    rod(canopy,'iron',0x968572,[x,209,-136],[x,209,137],2)
    for(const z of [-109,-57,0,55,108])
      rod(canopy,'iron',0x362f26,[s*126,198,z],[x,203,z],3)
    rod(canopy,'iron',iron,[x,205,-109],[s*139,177,-109],7)
    rod(porch,'iron',iron,[s*139,281,-109],[s*139,-1,-109],7)
  }
  // The right return is fixed panelling. The actual door swings on
  // the shared hall / yard sill and is animated by the walking motor.
  const front=porchDoor(a)
  for(let i=0;i<7;i++)beam(porch,'wood',dark,i*15+23,149,-113,14.8,298,9)
  for(const y of [25,269])beam(porch,'wood',wood,68,y,-104,105,12,9)
  beam(porch,'wood',wood,0,305,-112,253,15,16)
  return (t,cooking,exterior=true,tvOn=false,darkness=0,people=[],life)=>{
    updateDoors(t,people)
    front(life,exterior)
    updateTV(t,tvOn,darkness)
    porch.visible=exterior
    fire.visible=hearthWall.visible
    flicker(t,life,people);kitchen(cooking,life?.pantry?.held,people,hoodState(life,cooking),life)
    const f=Math.sin(t*8)*.09+Math.sin(t*17)*.06+Math.sin(t*3.7)*.12
    flame.material.opacity=.31+f*.52
    ember.intensity=21400*(1+f)
    light.intensity=347000*(1+f*.16)
  }
}
