import * as T from '/three/three.module.js'
import {depth,vertical,ground,group,v} from './estate-craft.js'
import {counterHeight,counterLift,counterYaw,kitchenLayout,railHeight} from '../core/kitchen-layout.js'
import {centimeters} from '../core/home-scale.js'
import {pantry} from './spice-rack.js'
import {kitchenFinishes,cabinet,kitchenWall} from './kitchen-joinery.js'
import {refrigerator,drainingRack} from './kitchen-storage.js'
import {range} from './kitchen-range.js'
import {waterKettle} from './drinking-kettle.js'
import {doubleSink} from './plumbing.js'
import {washroomFittings,familyMirrorLamp} from './washroom-fittings.js'

const oak=0xa56437, walnut=0x5b311c, honey=0xc68e55
const cream=0xeee0c8, copper=0xc47541, brass=0xd4a360, iron=0x393632
const halfPi=Math.PI/2

// Roll the edges in world units so the enamel lip stays narrow even on a tall door.
function enamelShape(w,h,d,r){
  const geo=new T.BoxGeometry(w,h,d,5,5,5)
  const {position,normal}=geo.attributes
  const limit=v(w/2-r,h/2-r,d/2-r)
  const bevel=t=>Math.sign(t)*Math.max(0,(Math.abs(t)-.1)*2.5)
  for(let i=0;i<position.count;i++){
    const p=v().fromBufferAttribute(position,i)
    const c=v(Math.sign(p.x),Math.sign(p.y),Math.sign(p.z)).multiply(limit)
    const n=v(bevel(p.x/w),bevel(p.y/h),bevel(p.z/d)).normalize()
    c.addScaledVector(n,r)
    position.setXYZ(i,c.x,c.y,c.z)
    normal.setXYZ(i,n.x,n.y,n.z)
  }
  return geo
}

function fittings(a){
  const shapes=new Map()
  const use=(key,build)=>{
    if(!shapes.has(key))shapes.set(key,build())
    return shapes.get(key)
  }
  const {piece}=a
  a.surfaces.enamel=a.surfaces.glaze
  const rounded=(p,k,c,x,y,z,w,h,d,r,...angles)=>{
    const shape=use([w,h,d,r].join('/'),()=>enamelShape(w,h,d,r))
    piece(p,shape,k,c,x,y,z,1,1,1,...angles)
  }
  const turn=(p,k,c,x,y,z,profile,...scale)=>{
    const shape=use('turn'+profile.flat(),()=>new T.LatheGeometry(profile.map(pt=>new T.Vector2(...pt)),28))
    piece(p,shape,k,c,x,y,z,...(scale.length?scale:[1,1,1]))
  }
  const pipe=(p,k,c,x,y,z,r,points)=>{
    const geo=use('pipe'+[r,...points].flat(),()=>new T.TubeGeometry(
      new T.CatmullRomCurve3(points.map(pt=>v(...pt))),20,r,8,false))
    piece(p,geo,k,c,x,y,z,1,1,1)
  }
  return {...a,rounded,turn,pipe}
}

function hangingPans(a,p){
  const {rod,turn,beam,oval}=a
  rod(p,'iron',iron,[-56,161,0],[49,161,0],2.6)
  for(const x of [-50,42])rod(p,'brass',brass,[x,161,-21],[x,161,2],3.1)
  for(const [x,r,y] of [[-41,12,124],[-11,15,120]]){
    const z=x===-11?12:5
    rod(p,'iron',iron,[x,161,0],[x,154,z],1.7)
    beam(p,'wood',walnut,x,(y+154+r)/2,z,3.5,154-y-r+3,3)
    oval(p,'brass',brass,x,154,z,2.5,2.5,2)
    turn(p,'brass',copper,x,y,z,[[0,0],[8,0],[10,.7],[11,2],[12,6],[11,6],[10,3],[9,1],[0,1]],
      r/12,r/12,r/12,-halfPi)
    turn(p,'brass',0x9a4627,x,y,z+.4,[[0,0],[7,0],[7,.6],[0,.6]],r/12,1,r/12,halfPi)
  }
  for(const x of [23,38]){
    rod(p,'iron',iron,[x,161,0],[x,154,5],1.7)
    rod(p,'wood',honey,[x,155,5],[x,128,7],3)
    oval(p,'wood',honey,x,126,7,4.5,7,1.5)
  }
}

function prepIsland(a,p){
  const {beam,rod,turn,rounded,oval,shade}=a
  cabinet(a,p,0,124,40,84,3)
  beam(p,'wood',honey,0,85,0,128,2,44)
  for(let i=-2;i<=2;i++)beam(p,'wood',i%2?0xcd9461:0xe0b582,0,88.5,i*9,131,5,8.96)
  const board=group(p,3,91,1)
  board.rotation.y=-.09
  rounded(board,'wood',0xefcc8b,0,1.5,0,52,3,31,1.3)
  // Full tang kitchen knife with a sloping point and riveted walnut scales.
  const knife=group(board,2,3.1,9)
  knife.name='Board knife'
  knife.rotation.y=.1
  const steel=new T.Shape()
  steel.moveTo(6,-2.5)
  steel.lineTo(-5,-2.5)
  steel.quadraticCurveTo(-10,-2.5,-14,2)
  steel.lineTo(6,2)
  steel.closePath()
  const blade=new T.ExtrudeGeometry(steel,{depth:.48,bevelEnabled:false})
  a.piece(knife,blade,'enamel',0xb7b9b7,0,.48,0,1,1,1,halfPi)
  rounded(knife,'wood',walnut,12,.8,0,13,1.6,3,.65)
  for(const x of [8,12,16])oval(knife,'brass',brass,x,1.6,0,.55,.22,.55)
  const carrot=group(board,-4,5.8,-4)
  carrot.rotation.y=.28
  turn(carrot,'matte',0xe97820,0,0,0,[[0,0],[3,0],[3,2],[1,16],[0,17]],1,1,1,0,0,-halfPi)
  for(let i=0;i<4;i++)turn(carrot,'matte',0xf6902c,-3-i*3,-.2,Math.sin(i)*1.7,
    [[0,0],[2.7,0],[2.7,1.6],[0,1.6]],1,1,1,0,.2*i,-halfPi)
  // Wheel-thrown produce bowl, with the rim and foot formed by the same profile.
  shade(p,-45,0,35,35,91.2)
  turn(p,'enamel',0x92a696,-45,91,0,[[0,0],[7,0],[7,1],[10,3],[13,7],[14,11],[13,11],[11.5,7],[8,3],[0,2]])
  for(const [x,y,z,c] of [[-6,9,2,0xbc3921],[5,9,4,0xe05c26],[3,9,-5,0xaa2f12],[-2,16,0,0xdb4a20]]){
    oval(p,'enamel',c,x-45,y+91,z,5.5,4.8,5.2)
    for(let j=0;j<3;j++)oval(p,'matte',0x586a27,x-45,y+95.6,z,2.7,.55,.7,0,Math.PI*j/3)
  }
  for(let i=0;i<3;i++){
    const x=39+8*i
    const stalk=group(p,x,94,2)
    stalk.rotation.y=-.21
    rod(stalk,'matte',0xecdfb1,[0,0,-4],[0,0,9],4)
    oval(stalk,'matte',0xf6eeca,0,0,9,3,3,5)
    for(let k=-1;k<=1;k++)oval(stalk,'matte',k?0x678342:0x879c49,k*1.4,1,-9,1.4,1.5,10,.12,k*.14)
  }
  return knife
}

function towelRail(a,p){
  const {rod,piece}=a
  for(const x of [-17,17])rod(p,'brass',brass,[x,0,-10],[x,0,0],2.5)
  rod(p,'brass',brass,[-19,0,0],[19,0,0],2)
  const cloth=new T.Shape()
  cloth.moveTo(-2,-30)
  cloth.lineTo(-2,0)
  cloth.bezierCurveTo(-2,3,2,3,2,0)
  cloth.lineTo(3,-40)
  cloth.lineTo(2,-40)
  cloth.lineTo(1,0)
  cloth.bezierCurveTo(1,1.5,-1,1.5,-1,0)
  cloth.lineTo(-1,-30)
  cloth.closePath()
  const drape=new T.ExtrudeGeometry(cloth,{depth:23,steps:20,bevelEnabled:false})
  const pos=drape.attributes.position
  for(let i=0;i<pos.count;i++){
    const u=pos.getZ(i),h=pos.getY(i)
    const fold=Math.sin(u*.9)+.5*Math.sin(u*1.7)
    pos.setX(i,pos.getX(i)+fold*(-h/42))
    pos.setY(i,h+Math.sin(u*.4)*(-h/95))
  }
  drape.computeVertexNormals()
  piece(p,drape,'matte',0xcdad85,11.5,0,0,1,1,1,0,-halfPi)
}

function vanityMirror(a,vanity,master){
  const {beam}=a
  const mirror=group(vanity,0,centimeters(148),master?-6:0)
  mirror.name=master?'Family mirror':'Vanity mirror'
  beam(mirror,'wood',walnut,0,0,7,72,90,10)
  beam(mirror,'enamel',0x718188,0,0,12.4,64,82,1)
  for(const s of [-1,1]){
    beam(mirror,'wood',honey,s*33.5,0,13,3,88,2)
    beam(mirror,'wood',honey,0,s*42.5,13,64,3,2)
  }
  if(master)familyMirrorLamp(a,mirror)
  else{
    beam(mirror,'brass',brass,0,50,11,52,6,22)
    beam(mirror,'bulb',0xffe4ac,0,48,20,46,4,6)
    towelRail(a,group(mirror,-60,-39,12))
  }
}

function washroom(a){
  const {vanity,family,update}=washroomFittings(a)
  vanityMirror(a,vanity,false)
  vanityMirror(a,family,true)
  return update
}

export function kitchenAndBath(craft){
  const a=fittings(craft)
  const {scene,beam,rod,turn,oval}=a
  const {pot,rail,prep}=kitchenLayout
  const run=group(scene,pot[0],counterLift,(pot[1]+counterHeight*vertical)/depth)
  run.name='Farmhouse kitchen'
  run.rotation.y=counterYaw
  kitchenFinishes(a,run)
  const cooking=range(a,run)
  const pourFromKettle=waterKettle(a,run)
  kitchenWall(a,run)
  for(const [x,w,n] of [[-66,50,1],[82,82,2],[229,20,1]]){
    cabinet(a,run,x,w,54,85,n)
    a.rounded(run,'worktop',0xefe2c7,x,88,-.5,w,6,60,1.55)
  }
  cabinet(a,run,171,96,54,66,2)
  const stream=doubleSink(a,run)
  drainingRack(a,run)
  const back=group(run,67,0,-77)
  const shelve=pantry(a,run)
  hangingPans(a,group(back,-161,-12,28))
  // Swivel light reaches over the counter from a wall bracket under the cornice.
  beam(back,'brass',brass,31,160,10,8,14,6)
  rod(back,'brass',brass,[31,160,10],[43,160,39],2.6)
  rod(back,'iron',iron,[43,145,39],[43,160,39],2)
  turn(back,'brass',copper,43,141,39,[[14,0],[15,1],[12,4],[5,7],[4,10],[0,10]])
  oval(back,'bulb',0xffedbe,43,141,39,6,7,6)
  // Two brackets meet the sloped removable glove rail in tableware.kitchenRack.
  const rackZ=(rail[1]+railHeight*vertical)/depth
  for(const offset of [-8,40]){
    const pos=run.worldToLocal(v(rail[0]+offset*Math.cos(.065),railHeight+offset*Math.sin(.065),rackZ))
    rod(run,'iron',iron,[pos.x,91,pos.z],[pos.x,pos.y,pos.z],2.5)
  }
  const herbs=group(back,144,91,24)
  a.shade(herbs,0,0,46,39,.3)
  turn(herbs,'matte',0x8c4828,0,0,0,[[0,0],[10,0],[12,1],[12,2],[11,2],[10,1],[0,1]])
  turn(herbs,'matte',0xad5e35,0,1,0,[[0,0],[7,0],[10,15],[11,15],[11,18],[8,18],[8,16],[0,16]])
  oval(herbs,'earth',0x3b2618,0,17,0,8.3,1.35,8.3)
  for(let i=0;i<12;i++){
    const t=i*2.4,r=i%3?9:5,h=27+i%4*4
    const x=Math.cos(t)*r,z=Math.sin(t)*r
    rod(herbs,'matte',0x536438,[0,16,0],[x,h,z],.8)
    oval(herbs,'matte',i%2?0x738c45:0x526436,x,h,z,2.7,1.1,6,.6,-t+halfPi)
  }
  // Align the door with the worktop and clear both walls of the alcove.
  const cold=group(run,273,-counterLift,1)
  cold.name='Kitchen refrigerator'
  const open=refrigerator(a,cold)
  beam(run,'wood',walnut,-129,43-counterLift/2,-1,76,86+counterLift,58)
  a.rounded(run,'worktop',cream,-129,88,-.5,76,6,60,1.45)
  const island=ground(scene,...prep)
  island.position.y=counterLift
  island.name='Butcher block'
  island.rotation.y=1.52
  cabinet(a,island,125,126,42,85,3)
  a.rounded(island,'worktop',cream,127,88,-7,124,6,59,1.6)
  const knife=prepIsland(a,island)
  const bathing=washroom(a)
  return (on,held,people=[],hood,life)=>{
    bathing(people,life)
    stream.visible=people.some(p=>p.zone==='hall'&&!p.walking&&
      (p.active?.washing==='basin'&&p.active.started||p.cupMotion==='wash'||p.task==='dishes'||
        p.active?.cupSource==='basin'&&p.cupProgress>.36&&p.cupProgress<.86))
    pourFromKettle(people)
    cooking(on,hood)
    shelve(held,people,life?.placed)
    open(people)
    knife.visible=!people.some(p=>p.zone==='hall'&&(p.gesture||p.task)==='cut')
  }
}
