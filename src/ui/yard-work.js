import {chores,duties,obstacle,finishChore,today} from '../core/yard-work.js'
import {msg} from '../languages.js'
import {toast} from './paper.js'
import {inReach} from '../core/interaction-range.js'

const t=k=>msg('yard.'+k)
export function yardWork(s,w,hooks,parcel){
  const hero=w.player.person
  const shapes={pick:'leaf',water:'drop',straw:'leaf',wood:'axe',feed:'rice',eggs:'egg',latch:'lock'}
  function options(site){
    const jobs=duties(site).map(key=>{
      const reason=obstacle(s,hero,key)
      const done=today(s)[key]
      const hint=done?t('already')+' · '+w.people[done.by].person.name:
        reason&&reason!=='away'?t(reason):'−'+chores[key].effort+' '+t('energy')
      return {id:'work-'+key,label:t(key),shape:shapes[key],hint,done:!!done,blocked:!!reason&&reason!=='away'}
    })
    const manage=(id,shape)=>({id:'open-'+id,label:t(id),shape})
    if(site==='gate')return [...jobs,manage('map','map')]
    const result=[
      {id:'chores',shape:site==='garden'?'sprout':site==='pen'?'feather':'hand',label:msg('place.'+site),children:jobs},
      {id:'manage',shape:'book',label:msg(site==='barn'?'place.supplies':'place.manage'),
        children:[site==='barn'?manage('warehouse','crate'):manage('plots','expand'),manage('jobs','group')]}
    ]
    if(site==='barn'&&s.life.parcel){
      const post=parcel()
      result.push(post||{id:'post',shape:'mail',label:msg('place.post')})
    }
    return result
  }
  function start(id,show){
    const reason=obstacle(s,hero,id)
    if(reason)return toast(t(reason))
    const day=s.day,job=chores[id]
    if(hero.active||hero.holding||hero.rising)return toast(t('away'))
    hooks.clear()
    const onDone=()=>{
      if(!finishChore(s,w,hero,id,day))return toast(t('away'))
      hooks.save()
      if(inReach(hero,job.site))show(job.site,'chores')
      toast(t('result'+id))
    }
    if(w.player.perform(job.task,job.seconds,onDone)===false)return toast(t('away'))
    hero.active.chore=id
    hero.target={garden:2.25,barn:-1.62,pen:-.74,gate:.39}[job.site]
  }
  return {options,start}
}
