import {ground,group,depth,estateCraft} from './estate-craft.js'
import {finishSurface} from './estate-surfaces.js'
import {batchFittings} from './estate-batches.js'
import {homeWindows} from '../core/home-windows.js'
import {porchEntry} from '../core/door-space.js'
import {wallHeight} from '../core/home-scale.js'
import {ceilingHeight} from '../core/ceiling-layout.js'
import {mainPassage,sparePassage} from '../core/bedroom-passages.js'
import {primaryOutline,primaryPassage} from '../core/primary-bath.js'
import {hearth} from '../core/hearth.js'
import {entrance,entryReturnSpan} from './entry-bay.js'
import {finishLime,roomOpening} from './eye-lining.js'
import {closeRoof,openSky} from './eye-roof.js'
import {fitTransoms,upperLights,clearBackdrop} from './eye-transoms.js'
import {windowPlanter,dampenPlanter} from './eye-planter.js'

export {upperLights}

export {ceilingHeight}
const south=homeWindows.loungeWindow.wall
const plaster=0xc39b6e,walnut=0x71402a,oak=0x955f37
const wings=new WeakMap()

// Back the existing working windows without installing a second pane,
// curtain or set of pulls. All distances here are local to FarmhouseFront.
function windowLining(a,front){
  const {beam}=a
  const [x,y,u,v]=south,length=Math.hypot(x-u,(y-v)/depth)
  const apron=(lo,hi,top)=>{
    const w=hi-lo,mid=(lo+hi)/2
    beam(front,'plaster',plaster,mid,(62+top)/2,-5,w,top-62,5)
    beam(front,'wood',walnut,mid,31,-5,w,62,6)
    const n=Math.ceil(w/16),step=w/n
    for(let i=0;i<n;i++)beam(front,'wood',i%4?oak:walnut,lo+(i+.5)*step,31,-8,step-.44,62,3)
    for(const [h,d] of [[7,14],[57,6],[62,3]])beam(front,'wood',walnut,mid,h,-10,w,d,8)
  }
  let cursor=0
  for(const {facade,x,width,low,high} of Object.values(homeWindows)){
    if(!facade)continue
    const left=x-width/2,right=x+width/2
    apron(cursor,left,wallHeight)
    apron(left,right,low)
    beam(front,'plaster',plaster,x,(high+wallHeight)/2,-5,width,wallHeight-high,5)
    for(const sign of [-1,1]){
      beam(front,'wood',walnut,x+sign*(width/2+3),(low+high)/2,-8,8,high-low+3,9)
      beam(front,'wood',oak,x+sign*(width/2+7),(low+high)/2,-10,2,high-low+3,8)
    }
    beam(front,'wood',walnut,x,high+2,-9,width+24,9,9)
    beam(front,'wood',oak,x,low,-9,width+18,4,27)
    cursor=right
  }
  apron(cursor,length,wallHeight)
  beam(front,'wood',walnut,length/2,wallHeight-7,-8,length,14,23)
}

function returnWalls(a,parent){
  const top=ceilingHeight
  const draw=([x,y],[u,v],base=wallHeight)=>{
    const span=Math.hypot(u-x,(v-y)/depth),yaw=-Math.atan2((v-y)/depth,u-x)
    const board=(kind,color,mid,h,w,d)=>a.beam(parent,kind,color,(x+u)/2,mid,(y+v)/2/depth,w,h,d,0,yaw)
    const lights=upperLights.filter(({wall})=>wall[0]===x&&wall[1]===y&&wall[2]===u&&wall[3]===v)
    if(lights.length)fitTransoms(a,parent,x,y,yaw,span,lights,top)
    else board('plaster',plaster,(top+base)/2,top-base+2,span+7,16)
    for(const [drop,h,d] of [[6,12,24],[13,3,21],[16,3,19]])
      board('wood',drop===13?oak:walnut,top-drop,h,span+3,d)
    if(base)return
    board('wood',oak,32,54,span+2,18)
    board('stone',0x786b5d,-14,30,span+1,22)
    for(const [mid,h] of [[8,16],[58,6],[62,3]])board('wood',walnut,mid,h,span+1,22)
  }
  const existing=new Set(Object.values(homeWindows).map(w=>w.wall))
  for(const [x,y,u,v] of [...existing,hearth.wall,[504,150,512,472],[947,92,1014,220],
    [primaryPassage.x,primaryPassage.y,129,554],[sparePassage.x,sparePassage.y,1170,366],
    [1170,366,1420,328],[55,793,406,732]])draw([x,y],[u,v])
  // The reception pass-through has its own shorter picture rail.
  draw([852,544],[1171,484],201)
  roomOpening(a,parent,hearth.wall.slice(2),[852,544],top)
  const [nw,ne,se,sw]=primaryOutline
  draw(nw,ne);draw(se,sw);draw(sw,nw)
  for(const [x,y,u,v] of [[129,554,67,611],[53,788,150,938],
    [1170,366,1171,483],[1420,328,1559,389],[1559,389,1494,600],[947,92,954,116]])
    draw([x,y],[u,v],0)
}

// Fill only to the side of the moving leaf. The entry sits on a different
// bearing to the window wall. The two side returns follow the latter.
function entryLining(a,front){
  const {x,z,yaw,half}=entrance
  const entry=group(front,x,0,z)
  entry.rotation.y=yaw
  const crown=ceilingHeight
  for(const side of [-1,1]){
    const span=entryReturnSpan(side),{edge,length:run}=span,mid=run/2
    const wall=group(front,span.x,0,span.z)
    wall.rotation.y=span.yaw
    const w=Math.abs(edge)-half,center=edge-side*w/2
    a.beam(entry,'plaster',plaster,center,150,-15,w+2,300,5)
    a.beam(entry,'wood',walnut,center,31,-18,w,62,6)
    a.beam(wall,'plaster',plaster,-side*9,150,mid,6,300,run)
    a.beam(wall,'wood',walnut,-side*12,31,mid,8,62,run)
    for(const [y,h] of [[8,16],[62,6],[292,16],[crown-6,12]]){
      a.beam(wall,'wood',walnut,-side*13,y,mid,13,h,run+8)
      a.beam(entry,'wood',walnut,center,y,-21,w+4,h,11)
    }
    a.beam(wall,'plaster',plaster,0,(crown+292)/2,mid,20,crown-292,run+10)
  }
  a.beam(entry,'wood',walnut,0,289,-7,half*2+10,32,22)
  // An inward swinging leaf seats against the exterior stop. Cover the
  // fitting gaps without extending the moving leaf into its jamb.
  const jamb=porchEntry.half
  a.beam(entry,'wood',walnut,0,267.5,6.5,2*jamb+6,7,5)
  for(const side of [-1,1])a.beam(entry,'wood',walnut,side*jamb,133,6.5,5.5,262,5)
  a.beam(entry,'plaster',plaster,1340-x,(crown+297)/2,-7,416,crown-297,18)
  a.beam(entry,'wood',walnut,0,crown-6,-19,half*2+12,12,15)
  // The old overhang continued through the thin cutaway wall. Draw
  // the rear slate edge back to the face without moving the columns.
  const canopy=a.scene.getObjectByName('Porch slate')?.parent
  if(canopy){
    canopy.scale.z=.864
    canopy.position.z+=14.28
  }
  // Box the projecting return so the ends of the gutter and outdoor
  // corner board do not show on the room side of the archway.
  a.beam(front,'plaster',plaster,1157,150,35,52,300,16)
  a.beam(front,'wood',walnut,1180,150,17,16,300,60)
  a.beam(front,'wood',oak,1188,150,19,3,300,45)
  for(const h of [9,62,293])a.beam(front,'wood',walnut,1160,h,38,63,14,17)
}

export function encloseHouse(scene,a=estateCraft(scene)){
  if(wings.has(scene))return wings.get(scene)
  const find=name=>scene.getObjectByName(name)
  const structure=group(scene)
  structure.name='House lining'
  a.surfaces.plaster??=finishSurface('plaster')
  finishLime(a,ceilingHeight)
  const [x,y,u,v]=south
  const front=ground(structure,x,y)
  front.rotation.y=-Math.atan2((v-y)/depth,u-x)
  windowLining(a,front)
  const ivy=windowPlanter(a,structure)
  returnWalls(a,structure)
  entryLining(a,front)
  clearBackdrop(a)
  closeRoof(a,structure,front,ceilingHeight)
  a.flush()
  batchFittings(structure)
  const weather=openSky(scene)
  const restore=['En suite front','Porch uprights','FarmhouseFront'].map(find)
  // A bedroom can hide its upper partition independently of the house
  // section. Keep its original opening animation and access checks.
  for(const passage of [mainPassage,sparePassage,primaryPassage]){
    const panel=find(passage.name)?.getObjectByName('Left pocket door')?.parent
    if(panel)restore.push(panel)
  }
  function update(hero,t,props,darkness){
    dampenPlanter(ivy,props?.life,hero)
    for(const part of restore)if(part)part.visible=true
    weather(props?.heat?.sun,darkness)
  }
  wings.set(scene,update)
  return update
}
