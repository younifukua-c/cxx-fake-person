import {spices,jarsLeft,seasonedDish,seasoningIssue,season,rackAt} from '../core/seasoning.js'
import {kitchenLayout} from '../core/kitchen-layout.js'
import {msg} from '../languages.js'
import {toast} from './paper.js'

const t=k=>msg('spice.'+k)
function action(s,p,verb,key){
  const issue=seasoningIssue(s,p,verb,key)
  return {id:'spice-'+verb+'-'+key,shape:verb==='add'?'pot':'jar',
    label:t(verb)+' · '+t(key),hint:issue?t(issue):jarsLeft(s.life,key)+' '+t('left'),blocked:!!issue}
}
export function seasoningMenu(s,w,move,save){
  const p=w.player.person
  function options(id,original){
    const held=s.life.pantry?.held
    if(id==='pantry')return held?[action(s,p,'return',held)]:spices.map(k=>action(s,p,'take',k))
    if(id!=='kitchen')return original()
    const rows=original()
    const used=seasonedDish(s)?.seasonings
    if(used?.length)rows.push({id:'used',shape:'pot',label:t('used'),hint:used.map(t).join(' · '),done:true})
    if(held)rows.unshift(action(s,p,'add',held))
    else rows.push({id:'pantry',shape:'jar',label:t('rack'),children:options('pantry')})
    return rows
  }
  function choose(key){
    const [,verb,id]=key.split('-')
    const at=verb==='add'?kitchenLayout.stir:rackAt
    move(at,()=>{
      const error=seasoningIssue(s,p,verb,id)
      if(error)return toast(t(error))
      w.player.face({x:at[0]-15,y:at[1]-110})
      w.player.perform('handleItem',.82,()=>{
        const error=season(s,p,verb,id)
        if(error)return toast(t(error))
        save()
        toast(t(verb+'Done')+' · '+t(id))
      })
    })
  }
  return {options,choose}
}
