import * as T from '/three/three.module.js'
import {ground,depth,vertical,locate,group} from './estate-craft.js'
import {roofSlope} from './estate-surfaces.js'
import {modeledRooms} from './estate-rooms.js'
import {kitchenAndBath} from './estate-kitchen.js'
import {television} from '../core/estate-layout.js'

// Fit to the same wall axes as the room. Measurements along the wall use
// unprojected depth, and the original interaction pins refer to case centres.
function appliances(a){
  const {scene,beam,rod,piece,shade,surfaces}=a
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

  const tv=ground(scene,...television.base),h=television.height
  tv.name='ParlourTV'
  tv.rotation.y=television.yaw
  shade(tv,-6,1,142,83)
  const shelf=h-34
  for(const s of [-1,1]){
    for(const z of [-13,13])rod(tv,'wood',walnut,[-6+s*29,0,z],[-6+s*26,22,z],7)
    beam(tv,'wood',walnut,-6+s*32,(shelf+16)/2,0,5,shelf-16,34)
    const x=-6+s*15
    beam(tv,'wood',oak,x,53,16,29,61,4)
    beam(tv,'wood',walnut,x,53,18,24,55,3)
    beam(tv,'wood',oak,x,53,19.6,21,51,2)
    dial(tv,-6+s*6,67,21,2)
  }
  beam(tv,'wood',walnut,-6,shelf/2+6,-16,63,shelf-17,4)
  for(const y of [18,86,shelf])beam(tv,'wood',oak,-6,y,0,72,6,37)
  beam(tv,'matte',0x211810,-6,(shelf+86)/2,14,59,shelf-90,3)
  for(let k=-8;k<=8;k++)beam(tv,'wood',oak,-6+k*3.3,(shelf+86)/2,17,1.9,shelf-90,3)
  beam(tv,'wood',walnut,0,h,0,88,63,39)
  for(const s of [-1,1]){
    beam(tv,'wood',oak,0,h+s*31,0,92,4,43)
    beam(tv,'wood',oak,s*43,h,0,4,60,42)
    beam(tv,'iron',gold,0,h+s*28,20,83,1,1)
  }
  beam(tv,'matte',black,-9,h,20,63,54,4)
  surfaces.crt=surfaces.windowGlass.clone()
  surfaces.crt.setValues({color:0x87a4a0,emissive:0x173239,roughness:.28,metalness:.08})
  const glass=new T.PlaneGeometry(1,1,24,20)
  const pos=glass.attributes.position
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i)*2,y=pos.getY(i)*2
    pos.setXYZ(i,x*29*(1-.15*y**6),y*23*(1-.18*x**6),4*(1-x*x)*(1-y*y))
  }
  glass.computeVertexNormals()
  piece(tv,glass,'crt',0xffffff,-9,h,22.2,1,1,1)
  beam(tv,'matte',0x32241b,32,h,20,17,54,3)
  for(const dy of [17,1])dial(tv,32,h+dy,22,5.5)
  for(let i=0;i<6;i++)beam(tv,'iron',gold,32,h-11-2*i,22,13,.8,1)
  for(let i=-3;i<=3;i++)beam(tv,'matte',black,i*5,h+33.1,-8,2,.5,13)

  // Shortwave set on a wall bracket, just under the front desk window.
  // Bring the front edge beyond the loose lower folds of the muslin.
  const [radio,r]=cabinet('ReceptionRadio',1337,514,[1171,483,1494,600],49)
  beam(radio,'wood',oak,0,r-20,-15,74,4,60)
  for(const s of [-1,1]){
    const x=s*23
    rod(radio,'iron',black,[x,r-43,-43],[x,r-22,10],2.5)
    beam(radio,'iron',black,x,r-32,-43,4,24,3)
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
}

export function house(a){
  const {scene,beam,rod,glow,shade,oval}=a
  const wood=0xb48153,dark=0x724b33,iron=0x48382d
  const foundation=ground(scene,0,0)
  foundation.name='Lodge'
  const flicker=modeledRooms(a),kitchen=kitchenAndBath(a)
  appliances(a)

  // Physical timber caps, masonry, uprights and lintels at cut edges.
  function beamBetween([x,y],[u,w],h,size,colour=wood){
    const dz=(w-y)/depth
    beam(foundation,'wood',colour,(x+u)/2,h,(y+w)/2/depth,Math.hypot(u-x,dz),size,size*1.3,0,-Math.atan2(dz,u-x))
  }
  for(const [p,q] of [[[40,285],[500,221]],[[500,221],[947,164]],[[1010,208],[1190,182]],
    [[1190,182],[1559,389]],[[128,557],[654,441]],[[55,793],[406,732]]]){
    const h=(p[1]===557?251:p[1]===793?224:171)
    beamBetween(p,q,h,9,dark)
    for(const [x,y] of [p,q])beam(foundation,'wood',dark,x,h/2,y/depth,14,h,16)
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
  // Separate logs, fireguard, and stacked mantle stones stand proud of the brickwork.
  for(let i=0;i<7;i++){
    const x=401+i*16,z=(515-i*3.6)/depth
    rod(scene,'iron',iron,[x,7,z],[x,62,z],2)
  }
  rod(scene,'iron',iron,[400,62,515/depth],[499,62,493/depth],3)
  for(let i=0;i<4;i++)for(let j=0;j<5-i;j++){
    const x=292+j*13+i*6,y=515-i*12-j*3
    const log=locate(group(scene),x,y,8+i*13)
    rod(log,'wood',0x8d5739,[0,0,-28],[0,0,0],13)
    rod(log,'matte',0xb5784b,[0,0,0],[0,0,1],10)
  }
  const fire=locate(group(scene),435,444,45)
  const flame=glow(fire,0,8,28,241,0xff6619,.55)
  const ember=new T.PointLight(0xff862e,57000,400)
  ember.position.set(0,6,54);fire.add(ember)
  for(const [x,y] of [[639,366],[779,109],[186,440],[1296,404],[175,726],[343,358],[1130,139]]){
    const o=locate(group(scene),x,y,100)
    glow(o,0,3,6,145,0xff9c3f,.33)
  }
  const porch=ground(scene,1470,793)
  beam(porch,'wood',dark,0,-15,-1,265,15,221)
  porch.name='Entry porch'
  porch.rotation.y=.43
  for(let i=0;i<13;i++)beam(porch,'wood',i%3?wood:0x94613e,0,-6,i*17-110,266,12,16.7)
  for(let s=0;s<3;s++){
    beam(porch,'wood',dark,0,-7-s*6,120+s*21,269,8,22)
    beam(porch,'wood',wood,0,-4-s*6,130+s*21,269,4,5)
  }
  // Raise the roof assembly as one piece, leaving the deck and rails at grade.
  const canopy=group(porch,0,104,0)
  for(const s of [-1,1]){
    for(const z of [-108,99]){
      beam(porch,'wood',dark,s*127,161,z,15,326,15)
      for(const h of [15,307])beam(porch,'iron',iron,s*127,h,z,20,13,20)
      rod(canopy,'wood',wood,[s*127,156,z],[s*73,218,z],9)
    }
    if(s===1){
      for(let i=0;i<10;i++)beam(porch,'wood',wood,127,36,90-i*20,6,73,6)
      beam(porch,'wood',wood,127,75,0,10,9,222)
    }
    const roof=group(canopy)
    roof.position.y=272;roof.rotation.z=-s*.4
    const deck=group(roof)
    deck.rotation.y=s*Math.PI/2
    roofSlope(a,deck,268,165,8)
    beam(roof,'wood',dark,s*80,-6,127,169,13,14)
    for(let i=0;i<=4;i++)beam(roof,'wood',dark,s*78,-7,112-i*58,158,11,11)
  }
  beam(canopy,'iron',0x3b3535,0,276,0,11,9,269)
  beam(canopy,'wood',dark,0,214,100,269,11,12)
  beam(canopy,'wood',wood,0,241,99,9,51,10)
  const light=a.lamp(canopy,91,178,105)
  for(const side of [-1,1]){
    const x=side*126
    for(const y of [8,19,295,308])beam(porch,'wood',wood,x,y,99,23,4,23)
    for(const z of [109,124,148])oval(porch,'iron',0xb18d61,x,-(z-109)*.34,z,1.7,1,1.7)
    beam(porch,'stone',0x877763,x,1,99,27,14,29)
    shade(porch,x,106,89,93,1.2)
    for(let i=1;i<6;i++)beam(canopy,'wood',dark,side*18*i,218+(6-i)*3.5,99,14,6*(6-i),8)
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
    for(const z of [91,108])for(const y of [41,144,197]){
      oval(porch,'iron',0x9c8966,127*s,y,z,2,2,2)
    }
  }
  // The path from the counter crosses the left half of the threshold.
  // Park the door against the right wall, clear of that approach.
  for(let i=0;i<7;i++)beam(porch,'wood',dark,i*15+23,149,-113,14.8,298,9)
  for(const y of [25,269])beam(porch,'wood',wood,68,y,-104,105,12,9)
  beam(porch,'wood',wood,0,305,-112,253,15,16)
  oval(porch,'iron',iron,31,118,-100,5,5,6)
  return (t,cooking)=>{
    flicker(t);kitchen(cooking)
    const f=Math.sin(t*8)*.09+Math.sin(t*17)*.06+Math.sin(t*3.7)*.12
    flame.material.opacity=.45+f
    ember.intensity=54000*(1+f)
    light.intensity=347000*(1+f*.16)
  }
}
