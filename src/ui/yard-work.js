import {chores,duties,obstacle,finishChore,today} from '../core/yard-work.js'
import {msg} from '../languages.js'
import {toast} from './paper.js'
import {btn} from './controls.js'

const t=k=>msg('yard.'+k)
export function yardWork(s,w,hooks,parcel){
  const hero=w.player.person
  function show(site){
    const plot=site==='garden'?'garden':'coop'
    const page=site==='barn'?'warehouse':site==='gate'?'map':s.land.includes(plot)?'jobs':'plots'
    const title=t(site==='gate'?'iron':site)
    const lines=duties(site).map(id=>{
      const reason=obstacle(s,hero,id)
      const label=t(id)+'　'+(reason?t(reason==='done'?'already':reason):'−'+chores[id].effort+' '+t('energy'))
      if(reason==='done')return '<div class="yardReceipt">✓ '+t(id)+' · '+w.people[today(s)[id].by].person.name+'</div>'
      return btn('life-work-'+id,label,'yardChoice'+(reason?' unavailable':''))
    })
    hooks.note(title,t('at'+site),(site==='barn'?parcel():'')+lines.join('')+btn('life-open-'+page,t(page)))
  }
  function start(id){
    const reason=obstacle(s,hero,id)
    if(reason)return toast(t(reason))
    const day=s.day,job=chores[id]
    if(hero.active||hero.holding||hero.rising)return toast(t('away'))
    hooks.clear()
    const onDone=()=>{
      if(!finishChore(s,w,hero,id,day))return toast(t('away'))
      hooks.save()
      show(job.site)
      toast(t('result'+id))
    }
    if(w.player.perform(job.task,job.seconds,onDone)===false)return toast(t('away'))
    hero.active.chore=id
    hero.target={garden:2.25,barn:-1.62,pen:-.74,gate:.39}[job.site]
  }
  return {show,start}
}
