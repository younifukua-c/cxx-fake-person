import {treeAction,treeApproach,treeLabel,finishTreeAction,wateringCup,treeHandsBusy} from '../core/tree-work.js'
import {advanceClimb} from '../core/tree-climb.js'
import {fruitAccess} from '../core/orchard.js'
import {canHoldPlant} from '../core/held-plant.js'
import {axeRack} from '../core/woodland.js'
import {depth} from '../core/country-space.js'
import {yard} from '../core/grounds.js'
import {toast,m} from './paper.js'
import {msg} from '../languages.js'

const treeName=tree=>m('tree.'+(tree.fruit?tree.id:tree.kind),treeLabel(tree))

const reasons={busy:'先腾出双手，站稳再试',far:'再靠近些',green:'还没熟，过几天再来',gone:'这根枝条已经空了',picked:'这颗已经摘过了'}
const stages={green:'青果',ripe:'已熟',overripe:'过熟'}
export const axeLabel=s=>s.life.placed?.axe?'':msg(s.life.timber?.axe?'yard.rackAxe':'yard.takeAxe')
const mayCut=s=>s.life.timber?.axe&&!s.life.placed?.axe
export function treeHint(s,hit,p){
  if(!hit)return ''
  if(hit.rack)return axeLabel(s)
  const {tree,fruit,growth}=hit,name=treeName(tree)
  if(wateringCup(s,p,hit))return name+m('waterRoots',' · 浇树根')
  if(growth<.85)return name+(growth?m('sapling',' · 幼树'):m('stump',' · 树桩'))
  if(fruit){
    const label=name+' · '+m('fruit.'+hit.stage,stages[hit.stage])
    if(hit.stage==='green')return label
    const {reach}=fruitAccess(p,fruit,growth)
    if(reach==='unreachable')return label+' · '+m('treeError.unreachable','没有合适的落脚点，够不着')
    return label+(reach==='climb'?m('climb',' · 攀摘'):m('pick',' · 伸手摘'))
  }
  return name+' · '+(hit.cut&&mayCut(s)?msg('yard.fell'):m('climbTree','爬树'))
}

export function treeChoices(s,p,hit,run){
  const row=(id,shape,label,action=hit)=>({id,shape,label,run:()=>run(action)})
  if(wateringCup(s,p,hit))return [row('waterRoots','drop',treeHint(s,hit,p))]
  if(treeHandsBusy(s,p))return []
  if(hit.rack)return s.life.placed?.axe?[]:[row(mayCut(s)?'rackAxe':'takeAxe','axe',axeLabel(s))]
  if(hit.fruit)return canHoldPlant(s,p)?[row('harvest','sprout',treeHint(s,hit,p))]:[]
  if(hit.growth<.85)return []
  const rows=[row('climb','climb',m('climbTree','爬树'),{...hit,climb:true})]
  if(mayCut(s))rows.push(row('fell','axe',msg('yard.fell'),{...hit,cut:true}))
  return rows
}

export function treeWork(s,player,hooks){
  const p=player.person
  function walk(hit){
    if(hit.rack&&s.life.placed?.axe||hit.cut&&!mayCut(s))return
    const watering=wateringCup(s,p,hit)
    if((treeHandsBusy(s,p)&&!watering)||p.active||!hooks.stowCamera())return toast(m('treeError.busy',reasons.busy))
    const {tree,fruit}=hit
    if(hit.stage==='green')return toast(m('treeError.green',reasons.green))
    if(!watering&&!hit.rack&&!fruit){
      if(hit.growth<.85)return toast(treeHint(s,hit)+m('grow','，让它再长一阵'))
      if(!hit.cut)hit={...hit,climb:true}
    }
    hooks.clear()
    const point=treeApproach(p,hit,yard)
    const day=s.day
    const goal=player.go(point,()=>{
      if(day!==s.day||s.ending)return
      player.face(hit.rack?{x:axeRack[0],y:axeRack[1]}:tree)
      if(hit.cut&&!mayCut(s)||hit.rack&&s.life.placed?.axe)return
      if(watering&&wateringCup(s,p,hit)!==watering)return
      const action=treeAction(s,p,hit)
      if(action.error)return toast(m('treeError.'+action.error,reasons[action.error]??action.error))
      if(action.treeClimb){
        if(player.perform('tend',1)===false)return
        p.active.treeClimb=action.treeClimb
        return
      }
      if(action.treePick){
        const {dx,dz}=action.treePick
        player.face({x:p.x+dx,y:p.y+dz*depth})
      }
      const done=()=>{
        if(finishTreeAction(s,p,hit,action,day))hooks.save()
      }
      if(player.perform('tend',action.seconds,done)===false)return toast(m('treeError.busy',reasons.busy))
      if(action.treePick)p.active.treePick=action.treePick
      if(action.pour)p.active.rootWater=action.ml
      if(hit.rack)p.active.rackAxe=action.carry?'takeAxe':'rackAxe'
      if(action.tree)Object.assign(p.active,{tree,chore:'split'})
    })
    if(!goal)toast(m('blocked','这里走不过去，换个方向试试'))
  }
  walk.step=dt=>{
    if(!advanceClimb(s,p,dt,yard))return
    player.stop()
    hooks.save()
  }
  return walk
}
