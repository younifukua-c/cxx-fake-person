import {fruitTrees,treeById,treeStand} from './orchard-branches.js'
import {treeDistance,treeGrowth} from './timber.js'
import {lostToDrought} from './orchard-care.js'
import {holdPlant} from './held-plant.js'
import {depth} from './country-space.js'
export {fruitTrees,fruitPoint,treeStand} from './orchard-branches.js'

// Yard-local ground anchors. Both the orchard meshes and walking routes use these coordinates.
export const orchardTrees=fruitTrees.map(({x,y})=>[x,y])
export const orchardCart=[-659,1387,-477,1455]
const [l,t,r,b]=orchardCart
export const orchardBlocks=[[[l-26,t-12],[r+26,t-12],[r+26,b+12],[l-26,b+12]],
  ...orchardTrees.map(([x,y])=>Array.from({length:8},(_,i)=>[x+54*Math.cos(i*Math.PI/4),y+25*Math.sin(i*Math.PI/4)]))]

const fruitById=new Map(fruitTrees.flatMap(tree=>tree.fruit.map(f=>[f.id,f])))
export const orchardFruit=id=>fruitById.get(id)
export const fruitRadius=(size,stage)=>size*(stage==='green'?.76:stage==='overripe'?.97:1)
const bearing=.85
const armReach=85

// The orchard remembers only the bare spur. The actual fruit stays with the
// picker or where they placed it. Older basket totals are left untouched.
export function ensureOrchard(s){
  s.life??={}
  const state=s.life.orchard??={}
  state.picked??={}
  state.revision??=0
  return state
}

// Untouched fruit ripen at staggered times. After harvest that particular
// spur has a bare day before setting another fruit. No midnight mutation.
export function fruitStage(life,day,fruit){
  const tree=treeById.get(fruit.treeId)
  if(!tree||treeGrowth(life,day,tree)<bearing)return 'gone'
  const last=life?.orchard?.picked?.[fruit.id]
  if(last!=null&&day<=last+1)return day===last?'picked':'gone'
  // A staged crop expires at dawn. An empty spur and yesterday's harvest
  // retain their normal cooldown even when the other fruit are ripe.
  const staged=life?.orchard?.crop?.[tree.id]
  if(staged?.day===day)return staged.stage
  if(lostToDrought(life,fruit))return 'gone'
  const age=(last==null?day-1+fruit.phase:day-last-2)%10
  return age<4?'green':age<7?'ripe':age<9?'overripe':'gone'
}

// Test the standing pose first. A fork changes the foot plane, never the
// length of an arm. Preview and arrival use the same reach envelope.
export function fruitAccess(p,fruit,growth=1,at){
  const tree=treeById.get(fruit.treeId)
  const [x,y]=at??treeStand(tree,fruit)
  const dx=x-tree.x,dz=(y-tree.y)/depth
  const distance=Math.hypot(dx-fruit.dx*growth,dz-fruit.dz*growth)
  const height=p?.height||225,level=fruit.height*growth
  const shoulder=height*.8,side=height*.105*(p?.frameWidth??1)
  // Reserve the last few centimetres for breathing and closing the fingers.
  const canReach=lift=>Math.hypot(distance-height*(lift?.08:.045),side,
    Math.max(0,level-lift-shoulder))<=height*.307
  if(canReach(0))return {reach:'ready',lift:0}
  const fork=fruit.support
  if(fork&&Math.hypot(dx-fork.x*growth,dz-fork.z*growth)<=18){
    const lift=fork.h*growth-14
    if(lift>0&&canReach(lift))return {reach:'climb',lift}
  }
  return {reach:'unreachable',lift:0}
}

export function fruitReach(life,p,fruit,day=life?.plan?.day??1){
  const tree=treeById.get(fruit.treeId)
  const growth=tree?treeGrowth(life,day,tree):0
  if(growth<bearing)return 'gone'
  if(p?.zone!=='yard'||treeDistance(p,tree)>185||p.climbing&&p.climbing!==tree.id)return 'far'
  const offset=Math.hypot(p.x-tree.x-fruit.dx*growth,(p.y-tree.y)/depth-fruit.dz*growth)
  if(!Number.isFinite(offset)||offset>armReach)return 'far'
  const {reach}=fruitAccess(p,fruit,growth,[p.x,p.y])
  return reach==='climb'&&p.climbing===tree.id?'ready':reach
}

export function pickFruit(s,p,id,fork){
  const fruit=orchardFruit(id)
  if(!fruit)return {ok:false,reason:'invalid'}
  if(!p||p.walking||s.ending||s.people?.[p.id]?.alive===false)return {ok:false,reason:'busy'}
  const stage=fruitStage(s.life,s.day,fruit)
  if(stage!=='ripe'&&stage!=='overripe')return {ok:false,reason:stage}
  // The fork changes the reach test only. Transfer to the real hand even
  // when the temporary climbing pose has ended by the completion callback.
  const reach=fruitReach(s.life,fork?{...p,climbing:fork}:p,fruit,s.day)
  if(reach!=='ready')return {ok:false,reason:reach}
  const {treeId,species}=fruit
  const size=fruit.size*treeGrowth(s.life,s.day,treeById.get(treeId))
  const radius=fruitRadius(size,stage)
  if(!holdPlant(s,p,{id,kind:'fruit',species,stage,size,radius,height:radius*2}))return {ok:false,reason:'busy'}
  const state=ensureOrchard(s)
  state.picked[id]=s.day
  state.revision++
  return {ok:true,species,stage}
}
