import {valleyOffset} from '../core/valley-space.js'
import * as T from '/three/three.module.js'
import {ground,group,depth} from './estate-craft.js'
import {noise} from './garden-craft.js'
import {gateDesk} from '../core/grounds.js'
import {surface,roofSlope,finishSurface} from './estate-surfaces.js'
import {verge} from './estate-verge.js'
import {yardSoil,yardGrass} from './estate-soil.js'
import {straw} from './estate-textiles.js'
import {buildBarn} from './estate-barn.js'
import {livestock} from './estate-animals.js'
import {ironEntry} from '../core/property-line.js'
import {fortify} from './estate-perimeter.js'
import {orchard} from './estate-orchard.js'
import {valley} from './estate-river.js'
import {hills} from './estate-hills.js'
import {woodlot} from './estate-woodlot.js'
import {fishing} from './estate-fishing.js'

// Centre lines in yard coordinates. The last value is the width worn
// either side of a route, measured in the unprojected walking plane.
const walks=[
  [[449,394,138],[483,493,161],[643,505,157],[824,478,182],[1024,456,141],
    [1189,497,116],[1354,640,128],[1542,811,93]],
  [[643,505,112],[696,392,99],[755,281,70]],
  [[824,478,126],[913,331,132],[955,191,109]],
  [[931,340,88],[1083,365,76],[1296,387,76]],
  [[1024,456,104],[1030,584,77],[1164,606,78]],
  [[483,493,95],[337,544,74],[179,564,68],[136,513,58]],
  [[536,506,92],[489,598,77],[419,660,61]]
]

function courtyardGround(a,yard){
  const litter=surface('duff',{tint:0x8a9a91,repeat:11,normal:1.15})
  a.surfaces.litter=litter
  const lawn=new T.Mesh(new T.PlaneGeometry(yardSoil.width,yardSoil.length,97,174),litter)
  lawn.name='Estate soil'
  lawn.rotation.x=-Math.PI/2
  lawn.position.set(yardSoil.x,-3,yardSoil.z);lawn.receiveShadow=true
  yard.add(lawn)
  const road=surface('pebbles',{normal:.86,tint:0xb9ab96})
  const geo=new T.PlaneGeometry(1710,1800,190,200).rotateX(-Math.PI/2)
  geo.translate(855,0,505/depth)
  const {position:p,uv}=geo.attributes
  const {sin,cos}=Math,{clamp,smoothstep}=T.MathUtils
  const tracks=walks.flatMap(points=>points.slice(1).map(([u,v,s],i)=>{
    const [x,y,r]=points[i],dx=u-x,dz=(v-y)/depth
    return {x,z:y/depth,dx,dz,r,dr:s-r,lengthSq:dx*dx+dz*dz}
  }))
  const wear=new T.BufferAttribute(new Float32Array(p.count*2),2)
  const leafUV=new T.BufferAttribute(new Float32Array(p.count*2),2)
  const {width,height}=lawn.geometry.parameters
  function routeEdge(x,z){
    let edge=-Infinity
    for(const t of tracks){
      const u=x-t.x,v=z-t.z,f=clamp((u*t.dx+v*t.dz)/t.lengthSq,0,1)
      const dx=u-f*t.dx,dz=v-f*t.dz
      edge=Math.max(edge,t.r+t.dr*f-Math.sqrt(dx*dx+dz*dz))
    }
    return edge
  }
  yardGrass(lawn.geometry,litter,routeEdge)
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i),edge=routeEdge(x,z)
    const swell=sin(.019*x+.012*z)*cos(.017*z-.009*x)
    const ripple=sin(.056*x-.021*z)*cos(.068*z+.034*x)
    const fringe=28*swell+16*ripple+7*sin(.14*x+.08*z)
    const traffic=smoothstep(edge+fringe,-60,72)
    const hollow=.48+.29*swell+.15*ripple+.14*sin(.033*x+.047*z)
    wear.setXY(i,traffic,hollow)
    // Sample the exact same patch of fallen leaves on both sides of the verge.
    leafUV.setXY(i,.5+(x-lawn.position.x)/width,.5-(z-lawn.position.z)/height)
    uv.setXY(i,x/208,-z/208)
    p.setY(i,-4+smoothstep(traffic,0,.42)*(4.1-.83*hollow))
  }
  geo.setAttribute('wear',wear)
  geo.setAttribute('litterCoord',leafUV)
  // Skip triangles buried under the yard. Each retained vertex also
  // computes the contribution of the nearby lamps when the view moves.
  const index=geo.index.array
  let count=0
  for(let i=0;i<index.length;i+=3){
    if(Math.max(p.getY(index[i]),p.getY(index[i+1]),p.getY(index[i+2]))<lawn.position.y)continue
    index[count++]=index[i]
    index[count++]=index[i+1]
    index[count++]=index[i+2]
  }
  geo.setIndex(new T.BufferAttribute(index.subarray(0,count),1))
  geo.computeVertexNormals()
  const path=new T.Mesh(geo,road)
  path.name='Courtyard tracks'
  path.receiveShadow=true
  yard.add(path)
  // Foot traffic sweeps loose grit out of the middle of each track.
  const random=noise(2837),stone=new T.IcosahedronGeometry(1,0)
  const slate=[0x7d6c5b,0x827767,0x504839,0x453e38,0x604c3b]
  for(let i=0;i<p.count;i++){
    const traffic=wear.getX(i)
    if(traffic<.4||traffic>.88||random()>.024)continue
    const n=2+Math.floor(random()*5)
    for(let j=0;j<n;j++){
      const radius=1+3.4*random()**2,angle=random()*Math.PI*2
      const x=p.getX(i)+cos(angle)*j*3,z=p.getZ(i)+sin(angle)*j*3
      a.piece(yard,stone,'slate',slate[j%slate.length],x,p.getY(i)-.16,z,
        radius,radius*.45,radius*.76,.1,angle,.22)
    }
  }
  return road
}

function outhouse(a,yard){
  const x=137,y=513,w=141,d=166,h=274
  const {beam,rod,shade}=a
  const base=ground(yard,x,y)
  base.name='Outhouse'
  base.rotation.y=.46
  const barn=group(base)
  const dark=0x5f493c,oak=0xb59068
  shade(base,0,-d*.4,w*1.6,d*2)
  beam(barn,'wood',0x3e3027,0,h/2,-d,w,h,9)
  beam(base,'wood',dark,0,2,-d/2,w,6,d)
  const opening=94
  for(const s of [-1,1]){
    for(let i=0;i<d/14;i++)beam(barn,'wood',i%2?dark:0x7e6851,s*w/2,h/2,-d+i*14,7,h,13.5)
    const n=Math.ceil((w-opening)/32),step=(w-opening)/2/n
    for(let i=0;i<n;i++){
      const x=s*(opening/2+step*(i+.5))
      beam(barn,'wood',i%2?0x907053:0x998064,x,h/2,0,step-.6,h,9)
    }
    for(const x of [opening*.5,w*.5])beam(barn,'wood',dark,x*s,h*.5,5,11,h,15)
  }
  beam(barn,'wood',oak,0,h-9,4,w+16,17,15)
  const door=group(barn,0,0,9)
  for(let i=-3;i<=3;i++)beam(door,'wood',i%2?oak:0xb48a5b,i*opening/7,h/2-9,0,opening/7-.6,h-20,6)
  for(const k of [15,h-34])beam(door,'wood',dark,0,k,5,opening,10,4)
  rod(door,'wood',dark,[-38,19,6],[38,h-37,6],7)
  beam(door,'iron',0x3b332e,32,114,7,6,16,6)
  for(const side of [-1,1]){
    const roof=group(barn,0,h+d*.19,-d*.5)
    roof.rotation.order='YXZ'
    roof.rotation.y=side<0?Math.PI:0
    roof.rotation.x=.35
    const count=Math.ceil((w+30)/16),rows=Math.ceil((d*.5+26)/18)
    roofSlope(a,roof,count*16,rows*18,rows)
    for(let i=-1;i<=1;i+=2)beam(roof,'wood',dark,i*(w/2+5),-4,rows*9,9,11,rows*19)
  }
  beam(barn,'iron',0x544f4e,0,h+d*.19+6,-d*.5,w+34,6,9)
  const light=a.lamp(barn,-54,h-31,24,.64)
  // A low, capped section continues the cutaway of the house. Do not
  // disclose occupants or change the real doorway, route or action point.
  const section=group(base)
  section.visible=false
  const sill=53
  for(const side of [-1,1]){
    beam(section,'wood',dark,side*w/2,sill/2,-d/2,7,sill,d)
    beam(section,'wood',oak,side*w/2,sill,-d/2,11,5,d+7)
    for(const end of [0,-d]){
      beam(section,'wood',dark,side*w/2,sill/2,end,12,sill+5,12)
      beam(section,'iron',0x493932,side*w/2,sill+4,end,13,3,13)
    }
  }
  for(const z of [0,-d]){
    beam(section,'wood',dark,0,sill/2,z,w,sill,8)
    beam(section,'wood',oak,0,sill,z,w,5,11)
  }
  // Closed lid, cistern and plumbing stay below the line of sight.
  beam(section,'glaze',0xb9b39d,0,40,-d+24,50,65,23)
  beam(section,'glaze',0xf3e5ca,0,73,-d+24,53,4,25)
  beam(section,'iron',0x947c57,14,65,-d+37,9,3,3)
  a.oval(section,'glaze',0xd9d5bf,0,26,-d+63,21,28,30)
  a.oval(section,'iron',0x6d5742,0,47,-d+61,23,4,32)
  a.oval(section,'glaze',0xe3dac6,0,50,-d+61,23,4,32)
  return (using,cut)=>{
    light.intensity=using?134000:81600
    barn.visible=!cut
    section.visible=cut
  }
}

function pen(a,yard){
  const {beam,rod}=a
  const paddock=ground(yard,1350,267)
  paddock.name='Paddock'
  paddock.rotation.y=-.32
  for(const s of [-1,1]){
    const height=s>0?54:98
    for(let i=-3;i<=3;i++)if(s<0||i%2)beam(paddock,'wood',0xb59874,s>0&&i===-1?-38:i*70,height/2,s*140,10,height,10)
    for(let i=-1;i<=1;i++)beam(paddock,'wood',0x76614c,s*210,47,i*70,10,98,10)
    for(const h of [17,41,68]){
      if(s<0||h<50)beam(paddock,'wood',0xc7a67a,0,s>0?h*.77:h,140*s,421,6,5)
      beam(paddock,'wood',0xa48a65,s*210,h,0,5,6,284)
    }
    beam(paddock,'wood',0x6f5440,175*s,99,-117,15,201,15)
    rod(paddock,'wood',0xb89868,[s*175,154,-117],[s*175,200,-60],9)
    if(s<0)for(let j=0;j<10;j++)beam(paddock,'wood',0x79523e,0,10+19*j,-146,390,18.7,8)
  }
  beam(paddock,'wood',0x977458,0,194,-66,426,12,14)
  const roof=group(paddock,0,225,-215)
  roof.rotation.x=.2
  roofSlope(a,roof,438,166,10)
  a.lamp(paddock,-171,147,-69,.94)
  return livestock(a,paddock)
}

function boundary(a,yard){
  const {beam,rod,lamp,oval,shade}=a
  const frame=ground(yard,ironEntry.x,ironEntry.y)
  frame.name='Iron gate'
  frame.rotation.y=ironEntry.yaw
  const hinges=fortify(a,yard,frame),iron=0x353736
  lamp(frame,-159,157,37,1.25)
  lamp(frame,159,157,37,1.14)
  rod(frame,'iron',iron,[153,201,34],[230,201,34],6)
  rod(frame,'iron',iron,[215,201,34],[215,170,34],4)
  oval(frame,'iron',0xca9e50,215,159,34,12,16,12)
  oval(frame,'iron',0xe2b163,215,148,34,16,4,16)
  const desk=ground(yard,gateDesk.x,gateDesk.y)
  desk.name='Ledger'
  desk.rotation.y=-.56
  shade(desk,0,0,201,165)
  beam(desk,'wood',0x915a33,0,32,0,103,63,75)
  for(let i=0;i<9;i++)beam(desk,'wood',i%2?0x99613f:0x815133,i*11.4-46,31,38,11,62,4)
  for(const y of [5,61,66])beam(desk,'wood',0xb97844,0,y,0,113,5,85)
  for(const s of [-1,1])beam(desk,'matte',0xeed2a2,s*13,70,0,26,4,36,0,0,s*.09)
  rod(desk,'iron',iron,[33,71,-10],[35,72,12],2)
  let last,angle=0
  return (t,open)=>{
    const step=Math.min(.18,Math.max(0,t-(last??t)))*4.5
    last=t
    angle+=T.MathUtils.clamp((open?1.46:0)-angle,-step,step)
    for(const {leaf,s} of hinges)leaf.rotation.y=-s*angle
  }
}
export function courtyard(a,yard){
  a.surfaces.road=courtyardGround(a,yard)
  a.surfaces.straw=straw()
  a.surfaces.paintedSiding=finishSurface('paint')
  verge(a,yard)
  buildBarn(a,yard)
  const privy=outhouse(a,yard)
  const animals=pen(a,yard),gate=boundary(a,yard)
  orchard(a,yard)
  const foothills=group(yard,valleyOffset,0,0)
  foothills.name='Foothills'
  hills(a,foothills)
  const flow=valley(a,foothills,yard),chop=woodlot(a,yard),fish=fishing(a,yard)
  return (t,life,open,hero,nearRiver=true,scale=0)=>{
    const plan=life.plan
    const progress=hero?.active?.chore==='split'?hero.phase/hero.active.duration:null
    if(nearRiver){
      flow(t);chop(t,progress,!!plan.chores?.split)
    }
    fish(t,hero,life,nearRiver)
    privy(plan.using,hero?.zone==='hall'&&scale>1)
    animals(t);gate(t,open)
  }
}
