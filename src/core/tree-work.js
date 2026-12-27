import {treeGrowth,treeDistance,woodType,canFell,fellTree,storeAxe} from './timber.js'
import {depth} from './country-space.js'
import {turnPlane} from './plan-angle.js'
import {walkingHeight} from './terrain.js'
import {treesIn,axeRack,axeStand} from './woodland.js'
import {fruitStage,fruitAccess,fruitReach,treeStand,pickFruit} from './orchard.js'
import {handsBusy,heldCup} from './drinking.js'
import {canHoldPlant} from './held-plant.js'
import {irrigate,roomForWater} from './orchard-care.js'
import {beginClimb,climbRadius} from './tree-climb.js'

export function treeHandsBusy(s,p){
  const {pantry,gear}=s.life
  return handsBusy(p)||!!(pantry?.held||gear?.flashlight?.on||gear?.umbrella?.on)
}

export function wateringCup(s,p,hit){
  if(!p?.cupId||!hit?.tree?.fruit||hit.crown||hit.fruit||!hit.growth||!s.life.drinking)return
  const cup=heldCup(s,p)
  if(cup?.id===p.cupId&&cup.ml>0&&cup.place==='hand')return cup
}
function pour(s,p,hit){
  const cup=wateringCup(s,p,hit)
  if(!cup||p.cupMotion||p.holding||p.serving||p.transfer||p.feedCarry||p.houseCarry)return {error:'busy'}
  if(p.zone!=='yard'||treeDistance(p,hit.tree)>101)return {error:'far'}
  if(!treeGrowth(s.life,s.day,hit.tree))return {error:'gone'}
  const ml=roomForWater(s.life,hit.tree.id,cup)
  if(!ml)return {error:'soaked'}
  return {seconds:1.8,pour:cup.id,treeId:hit.tree.id,ml}
}

const edible=new Set(['ripe','overripe'])
const vertical=Math.sqrt(1-depth*depth)
function treesAtPointer(x,y,angle){
  // The tallest farm elm projects 792 units above its roots. Search just
  // the swath beneath the cursor in the current orientation.
  const [u,v]=turnPlane(0,820,-angle)
  const [w,h]=turnPlane(245,0,-angle)
  const rx=Math.abs(w)+24,ry=Math.abs(h)+12
  return treesIn(x+Math.min(0,u)-rx,y+Math.min(0,v)-ry,x+Math.max(0,u)+rx,y+Math.max(0,v)+ry)
}

function underCrown(tree,growth,dx,dy){
  if(!growth)return false
  // Keep the tall orchard leaders transparent to the back row of spurs.
  if(tree.fruit){
    const h=tree.bearingHeight*growth
    return Math.hypot(dx/(tree.bearingRadius*growth),(dy-h*.53)/(h*.38))<1
  }
  const height=tree.height*growth
  const t=dy/(height*vertical)
  if(tree.kind==='pine'||tree.kind==='cedar'){
    const base=tree.kind==='pine'?.38:.23
    return t>base&&t<.95&&Math.abs(dx)<height*(.95-t)*.36
  }
  return Math.hypot(dx/(height*.25),(t-.69)/.25)<1
}

// Screen-anchored tests. The fruit closest to the pointer wins even when
// several spurs overlap in the daily camera. Never select through a bare spur.
export function treeAt(s,x,y,scale,angle=0){
  const [u,v]=axeRack
  const [du,dv]=turnPlane(x-u,y-v,angle)
  if(!s.life.placed?.axe&&Math.abs(du)<26&&dv<=8&&dv>=-81)return {rack:true}
  let best=Infinity,trunkGap=Infinity,trunkLevel=0,crownLevel=0,pointed,trunk,crown
  const slop=Math.min(18,Math.max(8,8/scale))
  for(const tree of treesAtPointer(x,y,angle)){
    const [dx,below]=turnPlane(x-tree.x,y-tree.y,angle)
    if(below>12||Math.abs(dx)>245)continue
    const dy=-below
    const growth=treeGrowth(s.life,s.day,tree)
    const trunkHeight=(tree.bearingHeight??tree.height)*.45
    if(Math.abs(dx)<Math.min(trunkGap,(tree.radius??16)+slop)&&dy>=-9&&dy<Math.max(33,trunkHeight*growth)){
      trunk={tree,growth}
      trunkGap=Math.abs(dx)
      trunkLevel=dy
    }
    if(dy>crownLevel&&underCrown(tree,growth,dx,dy)){
      crown={tree,growth,crown:true}
      crownLevel=dy
    }
    if(!tree.fruit||!growth)continue
    for(const fruit of tree.fruit){
      const [fx,fy]=turnPlane(fruit.dx,fruit.dz*depth,angle)
      const d=Math.hypot(dx-fx*growth,below-(fy-fruit.height*vertical)*growth)
      if(d>=best||d>fruit.size+slop)continue
      const stage=fruitStage(s.life,s.day,fruit)
      if(stage==='gone'||stage==='picked')continue
      best=d
      pointed={tree,fruit,growth,stage}
    }
  }
  if(pointed)return pointed
  // A stem from the row behind must not steal a click in the foreground
  // canopy. Keep the centreline and the visible roots directly selectable.
  if(trunk&&(trunkGap<slop||trunkLevel<75||trunkLevel>=crownLevel))return trunk
  return crown??trunk
}

function treeStance(p,tree,area,r){
  const angle=p.zone==='yard'?Math.atan2((p.y-tree.y)/depth,p.x-tree.x):Math.PI/2
  // A level stance close to the bark lets the axe bite without stretching
  // the wrists. Try both sides if the first point is in a fence or cart.
  let best,score=Infinity
  const height=walkingHeight(tree.x,tree.y)
  for(const n of [0,1,-1,2,-2,3,-3,4]){
    const a=angle+n*Math.PI/4
    const pt=[tree.x+Math.cos(a)*r,tree.y+Math.sin(a)*r*depth]
    if(!area.walkable(pt))continue
    const slope=Math.abs(walkingHeight(...pt)-height)
    if(!n&&slope<3)return pt
    const cost=slope+Math.abs(n)*.7
    if(cost<score){score=cost;best=pt}
  }
  return best??area.nearest([tree.x,tree.y])
}

export function treeApproach(p,hit,area){
  if(hit.rack)return axeStand
  if(hit.climb)return treeStance(p,hit.tree,area,climbRadius(hit.tree))
  return hit.tree.fruit&&!hit.cut?treeStand(hit.tree,hit.fruit):treeStance(p,hit.tree,area,(hit.tree.radius??17)+83)
}
export const treeLabel=tree=>woodType(tree)[0]
export function treeAction(s,p,hit){
  if(p.active||p.walking||p.recovery||s.ending)return {error:'busy'}
  if(wateringCup(s,p,hit))return pour(s,p,hit)
  if(treeHandsBusy(s,p))return {error:'busy'}
  const {tree,fruit}=hit
  if(hit.rack){
    if(s.life.placed?.axe)return {error:'gone'}
    if(p.zone!=='yard'||Math.hypot(p.x-axeStand[0],(p.y-axeStand[1])/depth)>110)return {error:'far'}
    return {seconds:.82,carry:!s.life.timber?.axe}
  }
  if(hit.climb)return beginClimb(s,p,tree)
  if(!fruit){
    const error=canFell(s,p,tree)
    return error?{error}:{tree,seconds:4.2}
  }
  const stage=fruitStage(s.life,s.day,fruit)
  if(!edible.has(stage))return {error:stage}
  if(!canHoldPlant(s,p))return {error:'busy'}
  const reach=fruitReach(s.life,p,fruit,s.day)
  if(reach!=='ready'&&reach!=='climb')return {error:reach}
  const f=treeGrowth(s.life,s.day,tree),height=fruit.height*f
  const {lift}=fruitAccess(p,fruit,f,[p.x,p.y])
  return {seconds:lift?2.85:1.45,treePick:{stage,fruitId:fruit.id,treeId:tree.id,height,lift,size:fruit.size*f,
    dx:tree.x+fruit.dx*f-p.x,dz:(tree.y-p.y)/depth+fruit.dz*f}}
}

// Called only by the running action's completion, never serialized. Repeat
// the proximity, hand and ripeness checks after a possible interruption.
export function finishTreeAction(s,p,hit,action,day){
  if(action.pour){
    if(action.emptied||day!==s.day||p.walking||p.recovery||p.active||s.ending||hit.tree?.id!==action.treeId)return
    if(pour(s,p,hit).pour!==action.pour)return
    const ml=irrigate(s.life,day,action.treeId,heldCup(s,p))
    if(ml){
      action.emptied=true
      return {ml}
    }
    return
  }
  if(day!==s.day||p.walking||treeHandsBusy(s,p)||p.recovery||s.ending)return
  if(hit.rack){
    if(treeAction(s,p,hit).carry!==action.carry)return
    storeAxe(s.life,action.carry)
    return {axe:action.carry}
  }
  if(hit.fruit){
    const {treePick}=action
    if(treePick?.fruitId!==hit.fruit.id||treePick.treeId!==hit.tree.id)return
    const growth=treeGrowth(s.life,s.day,hit.tree)
    const check=fruitAccess(p,hit.fruit,growth,[p.x,p.y])
    if(check.reach==='unreachable'||check.lift!==treePick.lift)return
    const result=pickFruit(s,p,treePick.fruitId,treePick.lift?hit.tree.id:null)
    return result.ok?result:null
  }
  if(hit.tree===action.tree){
    const logs=fellTree(s,p,hit.tree)
    if(logs)return {logs}
  }
}
