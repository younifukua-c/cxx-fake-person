import {spices,jarsLeft,seasonedDish,seasoningIssue,season,rackAt} from '../core/seasoning.js'
import {kitchenLayout} from '../core/kitchen-layout.js'
import {spiceSlots} from '../core/spice-layout.js'
import {walkY} from '../core/walk-plane.js'
import {msg} from '../languages.js'
import {toast} from './paper.js'

const t=k=>msg('spice.'+k)
function action(s,p,verb,key){
  const issue=seasoningIssue(s,p,verb,key)
  return {id:'spice-'+verb+'-'+key,shape:verb==='add'?'pot':'jar',
    label:t(verb)+' · '+t(key),hint:issue?t(issue):jarsLeft(s.life,key)+' '+t('left'),blocked:!!issue}
}
export function jarOption(s,p,id){
  if(!spices.includes(id))return null
  return action(s,p,s.life.pantry?.held===id?'return':'take',id)
}
export function seasoningMenu(s,w,move,save){
  const p=w.player.person
  function options(id,original){
    const held=s.life.pantry?.held
    if(id==='pantry')return (held?[held]:spices).map(k=>jarOption(s,p,k))
    if(id!=='kitchen')return original()
    const rows=original()
    const used=seasonedDish(s)?.seasonings
    if(used?.length)rows.push({id:'used',shape:'pot',label:t('used'),hint:used.map(t).join(' · '),done:true})
    if(held)rows.unshift(action(s,p,'add',held))
    return rows
  }
  function choose(key){
    const [,verb,id]=key.split('-')
    const issue=seasoningIssue(s,p,verb,id)
    if(issue)return toast(t(issue))
    const at=verb==='add'?kitchenLayout.stir:rackAt
    move(at,()=>{
      const error=seasoningIssue(s,p,verb,id)
      if(error)return toast(t(error))
      const slot=verb==='add'?null:spiceSlots.find(slot=>slot.id===id)
      w.player.face(slot?{x:slot.x,y:walkY(slot.x,slot.floor,'hall')}:{x:at[0]-15,y:at[1]-110})
      w.player.perform('handleItem',.82,()=>{
        const error=season(s,p,verb,id)
        if(error)return toast(t(error))
        save()
        toast(t(verb+'Done')+' · '+t(id))
      })
      if(slot&&p.active)Object.assign(p.active,{spiceJar:id,homeReach:{moving:true}})
    })
  }
  return {options,choose}
}
