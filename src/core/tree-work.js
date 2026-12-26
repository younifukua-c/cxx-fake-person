import {treeGrowth,treeDistance,woodType,canFell,fellTree,storeAxe} from './timber.js'
import {depth} from './country-space.js'
import {walkingHeight} from './terrain.js'
import {treesIn,axeRack,axeStand} from './woodland.js'
import {fruitPoint,fruitStage,fruitAccess,fruitReach,treeStand,pickFruit} from './orchard.js'
import {handsBusy,heldCup} from './drinking.js'
import {irrigate,roomForWater} from './orchard-care.js'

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
// Screen-anchored tests. The fruit closest to the pointer wins even when
// several spurs overlap in the daily camera. Never select through a bare spur.
export function treeAt(s,x,y,scale){
  const [u,v]=axeRack
  if(Math.abs(x-u)<26&&y<=v+8&&y>=v-81)return {rack:true}
  let best=Infinity,pointed,trunk,crown
  const slop=Math.min(18,Math.max(8,8/scale))
  for(const tree of treesIn(x-216,y-12,x+216,y+490)){
    const growth=treeGrowth(s.life,s.day,tree)
    const dx=x-tree.x,dy=tree.y-y
    const trunkHeight=(tree.bearingHeight??tree.height)*.45
    if(Math.abs(dx)<(tree.radius??16)+slop&&dy>=-9&&dy<Math.max(33,trunkHeight*growth)){
      if(!trunk||Math.abs(dx)<Math.abs(trunk.tree.x-x))trunk={tree,growth}
    }
    if(!tree.fruit||!growth)continue
    // A tall foreground leader may project over the next row. Only let
    // the bearing branches capture a request to approach the tree.
    const h=tree.bearingHeight*growth
    if(Math.hypot(dx/(tree.bearingRadius*growth),(dy-h*.53)/(h*.38))<1)
      crown={tree,growth,crown:true}
    for(const fruit of tree.fruit){
      const [fx,fy]=fruitPoint(fruit,growth)
      const d=Math.hypot(x-fx,y-fy)
      if(d>=best||d>fruit.size+slop)continue
      const stage=fruitStage(s.life,s.day,fruit)
      if(stage==='gone'||stage==='picked')continue
      best=d
      pointed={tree,fruit,growth,stage}
    }
  }
  return pointed??trunk??crown
}

function fellingStance(p,tree,area){
  const r=tree.radius??17
  const angle=p.zone==='yard'?Math.atan2((p.y-tree.y)/depth,p.x-tree.x):Math.PI/2
  // A level stance close to the bark lets the axe bite without stretching
  // the wrists. Try both sides if the first point is in a fence or cart.
  let best,score=Infinity
  const height=walkingHeight(tree.x,tree.y)
  for(const n of [0,1,-1,2,-2,3,-3,4]){
    const a=angle+n*Math.PI/4
    const pt=[tree.x+Math.cos(a)*(r+83),tree.y+Math.sin(a)*(r+83)*depth]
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
  return hit.tree.fruit&&!hit.cut?treeStand(hit.tree,hit.fruit):fellingStance(p,hit.tree,area)
}
export const treeLabel=tree=>woodType(tree)[0]
export function treeAction(s,p,hit){
  if(p.active||p.walking||p.recovery||s.ending)return {error:'busy'}
  if(wateringCup(s,p,hit))return pour(s,p,hit)
  if(handsBusy(p))return {error:'busy'}
  const {tree,fruit}=hit
  if(hit.rack){
    if(p.zone!=='yard'||Math.hypot(p.x-axeStand[0],(p.y-axeStand[1])/depth)>110)return {error:'far'}
    return {seconds:.82,carry:!s.life.timber?.axe}
  }
  if(!fruit){
    const error=canFell(s,p,tree)
    return error?{error}:{tree,seconds:4.2}
  }
  const stage=fruitStage(s.life,s.day,fruit)
  if(!edible.has(stage))return {error:stage}
  const reach=fruitReach(s.life,p,fruit,s.day)
  if(reach!=='ready'&&reach!=='climb')return {error:reach}
  const f=treeGrowth(s.life,s.day,tree),height=fruit.height*f
  const {lift}=fruitAccess(p,fruit,f,[p.x,p.y])
  return {seconds:lift?2.85:1.45,treePick:{stage,fruitId:fruit.id,treeId:tree.id,height,lift,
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
  if(day!==s.day||p.walking||handsBusy(p)||p.recovery||s.ending)return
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
    const picker=treePick.lift?{...p,climbing:hit.tree.id}:p
    const result=pickFruit(s,picker,treePick.fruitId)
    return result.ok?result:null
  }
  if(hit.tree===action.tree){
    const logs=fellTree(s,p,hit.tree)
    if(logs)return {logs}
  }
}
