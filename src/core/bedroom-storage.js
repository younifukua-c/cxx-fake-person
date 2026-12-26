import {bedroomItems,bedrooms,drawerGrip} from './bedroom-layout.js'
import {useStorage} from './bedroom-life.js'
import {handsBusy} from './drinking.js'
import {feet} from './walk-plane.js'
import {depth} from './country-space.js'

// A cabinet is a location of the original item. It never owns a second inventory.
const slots={closet:['raincoat','umbrella'],drawer:['flashlight']}
export function storageActions(life,id){
  const kind=bedroomItems[id]?.kind
  if(!slots[kind])return []
  if(!life.bedrooms?.open?.[id])return ['open']
  const actions=[]
  for(const key of slots[kind]){
    const item=life.gear?.[key]
    if(item?.held)actions.push('store-'+key)
    else if(item?.storedIn===id)actions.push('take-'+key)
  }
  return [...actions,'close']
}

export function storageIssue(life,p,id,action,atCabinet=true){
  const returning=id==='twinDrawer'&&p.houseCarry==='lighter'&&action==='open'
  if(handsBusy(p)&&!returning||life.pantry?.held||p.active||p.recovery||p.private||p.absent||p.bed)return 'freeHands'
  if(!storageActions(life,id).includes(action))return 'changed'
  if(!atCabinet)return
  const [x,y]=bedroomItems[id].at
  if(p.walking||p.rising||p.seat||p.zone!=='hall'||
    Math.hypot(p.x-x,(feet(p)-feet({x,y,zone:'hall'}))/depth)>36)return 'outOfReach'
}

// Coordinates at the handle, including the travel of the open panel or drawer.
export function storageGrip(life,id,action){
  const {kind,room}=bedroomItems[id]
  const {wardrobe,table,foot}=bedrooms[room]
  const open=life.bedrooms?.open?.[id]
  const door=action==='open'||action==='close'
  const [x,y]=kind==='drawer'?foot(table,door&&open?98:75):
    foot(wardrobe+(door?(open?-40:10):action.endsWith('umbrella')?41:16),door?94:69)
  return {x,y,h:kind==='drawer'?drawerGrip:107}
}

export function useCabinet(life,p,id,action){
  const issue=storageIssue(life,p,id,action)
  if(issue)return issue
  if(action==='open'||action==='close'){
    useStorage(life,id)
    return
  }
  const [verb,key]=action.split('-')
  const item=life.gear[key]
  if(verb==='store'){
    const {x,y}=storageGrip(life,id,action)
    Object.assign(item,{storedIn:id,zone:'hall',x,y,held:false,hanging:false,on:false})
  }else{
    delete item.storedIn
    item.held=true
  }
}
