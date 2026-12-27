import {supplyStops,storeSupply,supplyStatus} from '../core/held-supply.js'
import {msg} from '../languages.js'

export function storageAction(p,id){
  if(p?.heldSupply&&supplyStops[id]?.kind===p.heldSupply.kind)
    return {id:'storeSupply',shape:'crate',label:msg('field.storeSupply')}
}

export function putSupply(s,actor,id,hooks,move){
  const p=actor.person,item=p.heldSupply,stop=supplyStops[id]
  if(!storageAction(p,id)||p.zone!==stop.zone||p.active||!hooks.stowCamera())return
  move(stop.at,()=>{
    if(p.heldSupply!==item||supplyStatus(s,p,id)!=='ready')return
    if(id==='fridge')actor.face({x:946,y:121})
    else p.target=stop.face
    if(actor.perform('handleItem',id==='fridge'?2.15:1.26,()=>{
      if(storeSupply(s,p,item.id,id))hooks.save()
    })===false||!p.active)return
    if(id==='fridge')Object.assign(p.active,{fixture:id,homeReach:{moving:true}})
    else p.active.homeReach={x:p.x+46*Math.cos(stop.face),y:p.y+21*Math.sin(stop.face),h:id==='stove'?28:72}
  })
}
