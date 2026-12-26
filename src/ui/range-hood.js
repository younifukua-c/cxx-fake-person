import {hoodButton,hoodIssue,hoodStand,hoodState,setHood} from '../core/range-hood.js'
import {kitchenHeat} from '../core/temperature.js'
import {feet} from '../core/walk-plane.js'
import {msg} from '../languages.js'
import {toast} from './paper.js'

const t=key=>msg('hood.'+key)

export function hoodOptions(s){
  const {light,speed}=hoodState(s.life,kitchenHeat(s,[]).cooking)
  const item=(key,shape,done=false)=>({id:'hood-'+key,shape,label:t(key),done})
  const rows=['off','low','high'].map((key,i)=>item(key,'fan',i===speed))
  rows.push(item(light?'dark':'light','lamp'))
  if(typeof s.life.hood?.light==='boolean')rows.push(item('auto','lamp'))
  return rows
}

export function operateHood(w,life,move,save,key){
  const player=w.player,p=player.person
  if(hoodIssue(p)==='hands')return toast(t('hands'))
  const stand=hoodStand(w)
  if(!stand)return toast(t('busy'))
  move(stand,()=>{
    const issue=hoodIssue(p)
    if(issue)return toast(t(issue))
    const button=hoodButton(life,key)
    player.face({x:button.x,y:p.y+button.y-feet(p)})
    player.perform('handleItem',.56,()=>{
      const error=setHood(life,p,key)
      if(error)return toast(t(error))
      save()
    })
    if(p.active){
      p.active.fixture='hood'
      p.active.homeReach=button
    }
  })
}
