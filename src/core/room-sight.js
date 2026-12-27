import {mainPassage,sparePassage,passage} from './bedroom-passages.js'
import {hearth} from './hearth.js'
import {primaryPassage,inPrimaryBath} from './primary-bath.js'
import {bathroomPassage} from './wash-layout.js'
import {feet} from './walk-plane.js'
import {doorLocal} from './door-space.js'
import {bathInUse,doorAmount} from './doorways.js'
import {onEstate} from './property-space.js'
import {perception} from './senses.js'

// All intersections use the uncompressed floor plane, including the stove
// and reception aisles where the logical walk map is compressed.
const wall=(...ends)=>passage('',...ends,0,0)
export const roomWalls={
  hearth:wall(mainPassage.x,mainPassage.y,...hearth.wall.slice(2)),
  pantry:wall(504,150,512,472),scullery:wall(947,92,1014,220),
  washroom:wall(1170,366,1420,328),wetEnd:wall(1420,328,1555,389),
  reception:wall(852,544,1171,484)
}
const fixed=Object.values(roomWalls)
export const interiorDoors=[mainPassage,sparePassage,bathroomPassage,primaryPassage]
export function passageStatus(wall,p,occupied=bathInUse(p,wall)){
  if(p.absent||p.private||p.zone&&p.zone!=='hall')return 0
  const [u,v]=wall.local(p.x,feet(p))
  const shared=wall===bathroomPassage
  const d=Math.abs(v+(shared?35:0))
  if(Math.abs(u)>=wall.width/2+(shared?22:21))return 0
  if(occupied&&(shared?v>=0:v<=0))return 0
  if(d<(shared?61:48))return 2
  if(d>=(shared?144:142))return 0
  if(wall===mainPassage||wall===sparePassage)return 1
  if(!p.walking)return 0
  if(!p.goal)return shared?1:0
  const [x,y]=p.goal
  return wall.local(x,feet({x,y,zone:'hall'}))[1]*v<=0?1:0
}

export function wallHit(a,b,wall){
  const [u,v]=wall.local(...a),[s,t]=wall.local(...b)
  if(v*t>=0)return
  const x=u+(s-u)*v/(v-t)
  if(x>=-wall.center&&x<=wall.length-wall.center)return x
}

export function throughWall(a,b,open){
  for(const wall of fixed)if(wallHit(a,b,wall)!=null)return true
  for(const wall of interiorDoors){
    const x=wallHit(a,b,wall)
    if(x!=null&&(Math.abs(x)>wall.width/2||open&&!open.has(wall)))return true
  }
  return false
}

function screened(viewer,p,open,life){
  if(viewer===p)return false
  if(viewer.zone==='hall'&&p.zone==='hall'){
    const a=[viewer.x,feet(viewer)],b=[p.x,feet(p)]
    if(inPrimaryBath(...a)!==inPrimaryBath(...b)&&!open.has(primaryPassage))return true
    return throughWall(a,b,open)
  }
  if(viewer.zone!=='hall'&&p.zone!=='hall')return false
  if(doorAmount(life,'front')<.5)return true
  const [u,v]=doorLocal('hall','front',...onEstate(viewer.zone,viewer.x,feet(viewer)))
  const [s,t]=doorLocal('hall','front',...onEstate(p.zone,p.x,feet(p)))
  return v*t>0||Math.abs(t-v)<.01||Math.abs(u+(s-u)*v/(v-t))>58
}

export function seeHousehold(observer,people,life,dark){
  const open=new Set(interiorDoors.filter(w=>people.some(p=>passageStatus(w,p,bathInUse(p,w,life.plan)))))
  const [u,v]=onEstate(observer.zone,observer.x,observer.y)
  for(const p of people){
    if(p.absent||p.private&&!p.bed||screened(observer,p,open,life)){p.visibility=0;continue}
    const [x,y]=onEstate(p.zone,p.x,p.y)
    const light=perception(observer,{x:observer.x+x-u,y:observer.y+y-v},true)
    // Distant silhouettes do not unlock facts, conversation or names.
    const shared=observer.zone===p.zone||p.zone==='outside'&&observer.zone==='yard'
    p.visibility=shared?Math.max(light,(1-dark)*.42,Math.hypot(x-u,y-v)<430?.46:0):
      p.zone==='outside'&&life.gate ? .4 : Math.max(.19,Math.min(.40,light))
  }
}
