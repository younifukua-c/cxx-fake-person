import {valleyOffset} from '../core/valley-space.js'
import * as T from '/three/three.module.js'
import {ground,group,depth} from './estate-craft.js'
import {noise} from './garden-craft.js'
import {gateDesk} from '../core/grounds.js'
import {privy} from '../core/outhouse.js'
import {surface,roofSlope,finishSurface} from './estate-surfaces.js'
import {verge} from './estate-verge.js'
import {yardSoil,yardGrass} from './estate-soil.js'
import {straw} from './estate-textiles.js'
import {buildBarn} from './estate-barn.js'
import {barnOffset} from '../core/barn-ladder.js'
import {doorAmount} from '../core/doorways.js'
import {barnSupply} from '../core/livestock.js'
import {farmElms} from './estate-farm-elms.js'
import {buildSilo} from './estate-farm-silo.js'
import {farmMeadow} from './estate-farm-meadow.js'
import {farmTrees} from '../core/estate-layout.js'
import {routeEdge,trackWear} from '../core/yard-tracks.js'
import {pen} from './estate-byre.js'
import {fieldAxe} from './estate-field-axe.js'
import {treeFall} from './tree-fall.js'
import {ironEntry} from '../core/property-line.js'
import {fortify} from './estate-perimeter.js'
import {orchard} from './estate-orchard.js'
import {valley} from './estate-river.js'
import {hills} from './estate-hills.js'
import {woodlot} from './estate-woodlot.js'
import {fishing} from './estate-fishing.js'
import {wellApron} from './well-apron.js'


function courtyardGround(a,yard){
  const litter=surface('duff',{tint:0x8a9a91,repeat:11,normal:1.15})
  for(const tex of [litter.map,litter.normalMap,litter.roughnessMap])
    tex.repeat.set(11*yardSoil.width/3470,11*yardSoil.length/6280)
  a.surfaces.litter=litter
  const lawn=new T.Mesh(new T.PlaneGeometry(yardSoil.width,yardSoil.length,194,228),litter)
  lawn.name='Estate soil'
  // Its subdivisions carry grass weights only. The underlying plane is flat.
  lawn.userData.flatSoil=true
  lawn.rotation.x=-Math.PI/2
  lawn.position.set(yardSoil.x,-3,yardSoil.z);lawn.receiveShadow=true
  yard.add(lawn)
  const road=surface('pebbles',{normal:.86,tint:0xb9ab96})
  const geo=new T.PlaneGeometry(4200,2520,350,210).rotateX(-Math.PI/2)
  geo.translate(2100,0,760)
  const {position:p,uv}=geo.attributes
  const {sin,cos}=Math,{smoothstep}=T.MathUtils
  const wear=new T.BufferAttribute(new Float32Array(p.count*2),2)
  const leafUV=new T.BufferAttribute(new Float32Array(p.count*2),2)
  const {width,height}=lawn.geometry.parameters
  yardGrass(lawn.geometry,litter,routeEdge)
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i),{traffic,hollow}=trackWear(x,z)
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
  const {x,y,width:w,length:d,height:h,yaw}=privy
  const {beam,rod,shade}=a
  const base=ground(yard,x,y)
  base.name='Outhouse'
  base.rotation.y=yaw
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
  // Keep the old projected key so the player's manual light switch survives.
  light.userData.id='lamp:1130:768:216'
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
    if(typeof open==='number')angle=open*1.46
    else angle+=T.MathUtils.clamp((open?1.46:0)-angle,-step,step)
    for(const {leaf,s} of hinges)leaf.rotation.y=-s*angle
  }
}
export function courtyard(a,yard){
  a.surfaces.road=courtyardGround(a,yard)
  a.surfaces.apron=wellApron(yard)
  a.surfaces.straw=straw()
  a.surfaces.paintedSiding=finishSurface('paint')
  const rack=verge(a,yard)
  a.farmElms=farmElms(a,yard,farmTrees)
  farmMeadow(a,yard)
  const barn=buildBarn(a,yard)
  const hatch=buildSilo(a,yard)
  const privy=outhouse(a,yard)
  const animals=pen(a,yard),gate=boundary(a,yard)
  const crops=orchard(a,yard)
  const foothills=group(yard,valleyOffset,0,0)
  foothills.name='Foothills'
  hills(a,foothills,yard)
  const flow=valley(a,foothills,yard),chop=woodlot(a,yard),fish=fishing(a,yard)
  const axe=fieldAxe(a,yard),fall=treeFall(a,yard)
  return (t,life,open,hero,nearRiver=true,scale=0,exterior=false,eyes=false)=>{
    const action=hero?.active
    const reach=action?.started&&action.farmFixture?Math.min(1,hero.phase/action.duration):0
    const lift=Math.min(1,Math.max(0,(reach-.25)*5),Math.max(0,(.93-reach)*5))
    const amount=lift*lift*(3-2*lift)
    const silo=action?.farmFixture==='siloHatch'
    hatch(silo?amount:0,silo?action.homeReach:null)
    rack(life,action,amount,hero?.cupProgress)
    const hidden=action?.started&&action.treePick&&hero.phase>=action.duration*.64?action.treePick.fruitId:null
    crops(life,life.plan?.day??1,hidden)
    axe(life,hero)
    fall(t,life,hero)
    const plan=life.plan
    const progress=action?.chore==='split'&&!action.tree?hero.phase/hero.active.duration:null
    if(nearRiver){
      flow(t);chop(t,progress,!!plan.chores?.split)
    }
    fish(t,hero,life,nearRiver)
    privy(plan.using,!eyes&&!exterior&&hero?.zone==='hall')
    barn(hero,doorAmount(life,'barn'),hero?barnOffset(hero)[1]:0,{
      ...barnSupply(life,plan.day??1,hero),wood:!plan.chores?.wood,
      parcel:!!life.parcel,fieldaxe:!life.timber?.axe&&!life.placed?.axe
    },eyes)
    animals(t,life,action,reach);gate(t,open)
  }
}
