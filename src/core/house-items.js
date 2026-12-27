import {hooks,pegYaw} from './coat-hooks.js'
import {depth} from './country-space.js'
import {bedroomItems} from './bedroom-layout.js'
import {standingPoint} from './room.js'
import {areas} from './grounds.js'
import {handsBusy} from './drinking.js'
import {restorePlant} from './held-plant.js'
import {restoreSupply} from './held-supply.js'
import {flightOf} from './hand-state.js'
import {feed} from './provisions.js'

export const shelfItems=['fieldGuide','recipeBook','lighter','firstAid']
const gear=id=>Object.hasOwn(hooks,id)
const known=id=>shelfItems.includes(id)||gear(id)
const station=id=>id==='lighter'?'twinDrawer':id
const location=(life,id)=>gear(id)?life.gear?.[id]:life.houseItems?.[id]
const close=(p,[x,y],zone='hall',radius=39)=>p.zone===zone&&Math.hypot(p.x-x,(p.y-y)/depth)<=radius
const unavailable=p=>p.absent||p.private||p.recovery||p.bed||p.walking||p.rising

export function itemHome(id){
  if(gear(id)){
    const [x,y]=hooks[id]
    return standingPoint([x-43,y+23])
  }
  if(shelfItems.includes(id))return bedroomItems[station(id)].at
}
export function itemGrip(id){
  if(id==='lighter')return bedroomItems.twinDrawer.lighter
  const {grip:{h},gripPoint:[x,y]}=bedroomItems[id]
  return {x,y,h}
}
export function carriedItem(life,p){
  const id=p?.houseCarry
  if(known(id)&&location(life,id)?.carrier===p.id)return id
}
export function restoreHouseItems(life,people){
  if(!life)return
  for(const p of people){
    p.houseCarry=[...shelfItems,...Object.keys(hooks)].find(id=>location(life,id)?.carrier===p.id)
    const kept=life.keptLeaf
    if(!p.houseCarry&&kept?.item?.kind==='leaf'&&kept.holder===p.id){
      p.houseCarry='leaf'
      p.heldLeaf=kept.item
    }else delete p.heldLeaf
    restorePlant(life,p)
    restoreSupply(life,p)
  }
}
export function atHome(life,id){
  if(!shelfItems.includes(id))return false
  const item=location(life,id)
  return !item||!item.carrier&&!item.zone
}

function hold(life,id,p){
  if(gear(id)){
    const item=life.gear[id]
    item.carrier=p.id
    item.on=false
  }else{
    life.houseItems??={}
    life.houseItems[id]={carrier:p.id}
  }
  p.houseCarry=id
  return true
}

function shelve(life,id,p){
  if(gear(id)){
    const item=life.gear[id],[x,y]=hooks[id]
    Object.assign(item,{x,y,zone:'hall',hanging:true,yaw:pegYaw,on:false})
    delete item.carrier
  }else delete life.houseItems[id]
  delete p.houseCarry
  return true
}

export function shelfIssue(life,p,id,take,near=true){
  if(!shelfItems.includes(id)||id==='lighter'&&!life.bedrooms?.open?.twinDrawer)return 'changed'
  if(take?!atHome(life,id):carriedItem(life,p)!==id)return 'changed'
  if(take&&(handsBusy(p)||life.pantry?.held||life.gear?.flashlight?.on||life.gear?.umbrella?.on)||
    p.active||p.recovery||p.private||p.absent||p.bed)return 'freeHands'
  if(near&&(p.walking||p.rising||p.seat||!close(p,itemHome(id))))return 'outOfReach'
}

export function useShelf(life,p,id,take){
  const issue=shelfIssue(life,p,id,take)
  if(issue)return issue
  if(take)hold(life,id,p)
  else shelve(life,id,p)
}

// Stationary items are absent from this list, including gear in a drawer.
// Both the player and tidying residents claim the very same object.
function loose(item){
  return item?.zone&&!flightOf(item)&&!item.carrier&&!item.held&&!item.hanging&&!item.storedIn
}
export function misplacedItems(life){
  const results=[]
  for(const id of [...shelfItems,...Object.keys(hooks)]){
    const item=location(life,id)
    if(loose(item)&&item.zone==='hall')
      results.push({id,x:item.x,y:item.y,zone:item.zone,at:itemHome(id)})
  }
  return results
}
export function takeMisplaced(life,id,p){
  const item=location(life,id)
  if(!known(id)||!loose(item)||unavailable(p)||handsBusy(p)||!close(p,[item.x,item.y],item.zone,83))return false
  return hold(life,id,p)
}
export function returnMisplaced(life,id,p){
  if(carriedItem(life,p)!==id||!id||unavailable(p)||!close(p,itemHome(id)))return false
  return shelve(life,id,p)
}
export function dropMisplaced(life,p,point){
  const id=carriedItem(life,p)
  if(!id||!areas[p.zone]||p.onLoft)return false
  const [x,y]=point??[p.x,p.y]
  if(!close(p,[x,y],p.zone,76)||!areas[p.zone].walkable([x,y]))return false
  const item=location(life,id)
  Object.assign(item,{x,y,zone:p.zone,yaw:-p.heading,on:false})
  delete item.carrier
  delete p.houseCarry
  return true
}

export function operateItem(s,p,id){
  const {life}=s
  if(!id||id!==carriedItem(life,p)||unavailable(p)||p.active)return false
  if(id==='firstAid')return feed(s,p.id,'med')
  if(id==='lighter'){
    const item=location(life,id)
    item.on=!item.on
    return true
  }
  if(id!=='fieldGuide'&&id!=='recipeBook')return false
  const pages=life.reading??={}
  pages[id]=(pages[id]??0)%3+1
  return true
}
