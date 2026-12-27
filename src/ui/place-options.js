import {msg} from '../languages.js'
import {seats} from '../core/furniture.js'
import {basinOptions,bathOptions} from './bath.js'
import {storageAction} from './supply-use.js'

// The menu is rebuilt on demand. Resolve the current seat, meal and tools
// when the player opens a place, not once at the start of a game.
export function placeOptions(id,l,hero,controls){
  const store=storageAction(hero,id)
  if(store)return [store]
  const options=siteActions(id,l,hero,controls)
  if(id==='bathVanity')options.push({id:'mirror',shape:'eye',label:msg('self.mirror')})
  const stop=controls.patrolAt?.(id)
  if(stop)options.push({id:'patrol',shape:'eye',label:msg('rounds')+stop.time})
  return options
}

function siteActions(id,l,hero,{meal,gatePending,work,water={options:()=>[]},heat}){
  const action=(key,shape,label)=>({id:key,shape,label:msg(label)})
  const use=(shape,label)=>action('use',shape,label)
  if(seats[id])return [action('seat','chair',hero.seat===id?'place.stand':'place.sit')]
  switch(id){
    case 'basin':return [basinOptions()[0],...water.options(id)]
    case 'familyBasin':return [...basinOptions(),...water.options(id)]
    case 'primaryDoor':return [action('care-cross','door','bedroom.pass')]
    case 'primaryWC':return [action('care-toilet','toilet','yard.use')]
    case 'bathVanity':return [action('wash','soap','yard.hands'),...water.options(id)]
    case 'primaryTub':case 'primaryShampoo':case 'primaryGel':
    case 'bathTub':case 'shampoo':case 'gel':return bathOptions(l,id).children
    case 'board':return [action('kitchen','bowl','place.meals'),action('open-warehouse','crate','yard.warehouse')]
    case 'fridge':return [action('check-stores','crate','cook.check')]
    case 'ledger':return [use('book','ledger')]
    case 'rates':return [use('list','heat.rates')]
    case 'shed':case 'indoor':{
      const busy=id==='shed'?l.plan.using:l.plan.indoor
      const toilet={...use('toilet','yard.use'),hint:busy&&msg('yard.busy')}
      return id==='indoor'?[toilet]:[toilet,action('wash','soap','yard.hands')]
    }
    case 'gate':
      if(gatePending())return [action('gate','walk','place.approach'),action('run','bolt','place.sprint'),...work.options(id)]
      return work.options(id)
    case 'garden':return [action('tend','sprout','place.garden')]
    case 'fishing':return [action('rack','fish','place.rack')]
    case 'river':return [...water.options(id),...work.options(id)]
    case 'woodlot':return work.options(id)
    case 'cups':case 'well':return water.options(id)
    case 'drawer':return [use('drawer','place.search')]
    case 'store':return [use('crate','place.store')]
    case 'tv':return [use('screen','book.device.tv')]
    case 'radio':return [use('radio','book.device.radio')]
    case 'stove':return [use('stove',l.fire?'place.cool':'place.warm')]
    case 'phone':return [use('call','place.phone'),action('directory','book','town.name')]
    case 'map':{
      const table=[use('map','yard.map'),...water.options(id)],ready=meal()
      if(ready)table.unshift({...action('eat','bowl','heat.eat'),hint:msg('heat.'+ready.dish)})
      return table
    }
    case 'kitchen':{
      const kitchen=[action('kitchen','pot','place.meals'),...water.options(id),action('open-warehouse','crate','yard.warehouse')]
      if(l.riverBucket)kitchen.unshift(...work.options('kitchen'))
      const service=heat.serviceOptions()
      if(service.length>1)kitchen.unshift({...action('serve','bowl','place.serve'),children:service})
      else if(service.length)kitchen.unshift(service[0])
      return kitchen
    }
  }
}
