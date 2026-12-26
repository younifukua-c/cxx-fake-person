import {treeAction,treeApproach,treeLabel,finishTreeAction,wateringCup} from '../core/tree-work.js'
import {fruitAccess} from '../core/orchard.js'
import {axeRack} from '../core/woodland.js'
import {handsBusy} from '../core/drinking.js'
import {depth} from '../core/country-space.js'
import {yard} from '../core/grounds.js'
import {toast,m} from './paper.js'
import {msg} from '../languages.js'

const treeName=tree=>m('tree.'+(tree.fruit?tree.id:tree.kind),treeLabel(tree))

const reasons={busy:'先腾出双手，站稳再试',far:'再靠近些',green:'还没熟，过几天再来',gone:'这根枝条已经空了',picked:'这颗已经摘过了'}
const stages={green:'青果',ripe:'已熟',overripe:'过熟'}
export const axeLabel=s=>msg(s.life.timber?.axe?'yard.rackAxe':'yard.takeAxe')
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
  if(tree.fruit&&(hit.crown||!s.life.timber?.axe))return name+m('nearby',' · 走近查看')
  return name+(s.life.timber?.axe?m('swing',' · 挥斧'):m('barn',' · 去谷仓取斧'))
}

export function treeWork(s,player,hooks){
  const p=player.person
  let confirm,until
  function walk(hit){
    const watering=wateringCup(s,p,hit)
    if((handsBusy(p)&&!watering)||p.active||!hooks.stowCamera())return toast(m('treeError.busy',reasons.busy))
    const {tree,fruit}=hit
    const view=!watering&&tree?.fruit&&!fruit&&(hit.crown||!s.life.timber?.axe)
    if(hit.stage==='green')return toast(m('treeError.green',reasons.green))
    if(!watering&&!hit.rack&&!fruit&&!view){
      if(hit.growth<.85)return toast(treeHint(s,hit)+m('grow','，让它再长一阵'))
      if(!s.life.timber?.axe)return toast(treeName(tree)+m('axeRack',' · 可在谷仓内右墙取斧'))
      // A fruit tree can be felled too, but an imprecise harvest click
      // must never destroy a family's crop.
      if(tree.fruit&&(confirm!==tree||performance.now()>until)){
        confirm=tree;until=performance.now()+3000
        return toast(m('fellQuestion','要砍掉这棵{tree}吗？再点一次树干确认，点果实采摘').replace('{tree}',treeName(tree)))
      }
      hit.cut=true
    }
    confirm=null
    hooks.clear()
    const point=treeApproach(p,hit,yard)
    const day=s.day
    const goal=player.go(point,()=>{
      if(day!==s.day||s.ending)return
      player.face(hit.rack?{x:axeRack[0],y:axeRack[1]}:tree)
      if(view)return toast(treeName(tree)+m('harvestTip',' · 滚轮拉近，点枝上的果实采摘'))
      if(watering&&wateringCup(s,p,hit)!==watering)return
      const action=treeAction(s,p,hit)
      if(action.error)return toast(m('treeError.'+action.error,reasons[action.error]??action.error))
      if(action.treePick){
        const {dx,dz}=action.treePick
        player.face({x:p.x+dx,y:p.y+dz*depth})
      }
      const done=()=>{
        const collected=finishTreeAction(s,p,hit,action,day)
        if(!collected)return
        hooks.save()
        if(collected.ml)return toast(treeName(tree)+m('wateredRoots',' · 浇水 {ml} 毫升').replace('{ml}',collected.ml))
        if(hit.rack)return toast(collected.axe?m('axeTaken','已带上伐木斧，点树干挥斧'):m('axeStored','伐木斧已挂回谷仓'))
        if(collected.logs)return toast(treeName(tree)+m('logs',' · 木柴 +')+collected.logs)
        toast(treeName(tree)+' × '+s.life.orchard.basket[tree.id]+(collected.food?m('fruitFood',' · 食物 +')+collected.food:m('basket',' · 放入果篮')))
      }
      if(player.perform('tend',action.seconds,done)===false)return toast(m('treeError.busy',reasons.busy))
      if(action.treePick)p.active.treePick=action.treePick
      if(action.pour)p.active.rootWater=action.ml
      if(hit.rack)p.active.rackAxe=action.carry?'takeAxe':'rackAxe'
      if(action.tree)Object.assign(p.active,{tree,chore:'split'})
    })
    if(!goal)toast(m('blocked','这里走不过去，换个方向试试'))
  }
  return walk
}
