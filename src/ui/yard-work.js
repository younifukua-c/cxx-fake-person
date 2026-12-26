import {chores,duties,obstacle,finishChore,today} from '../core/yard-work.js'
import {msg} from '../languages.js'
import {toast} from './paper.js'
import {inReach} from '../core/interaction-range.js'
import {canSpear,immersion,limitAim,riverTools,spearImpact,toolHit} from '../core/river.js'
import {fx} from '../ambience.js'
import {aimAtWater,waterPoint} from '../render/river-camera.js'
import {branchStroke,canShape,facets,shapeBranch} from '../core/branch-craft.js'
import {cutStart,touchesBranch} from '../render/branch-motion.js'

const t=k=>msg('yard.'+k)
export function yardWork(s,w,hooks,parcel){
  const hero=w.player.person
  const shapes={straw:'leaf',wood:'axe',feed:'rice',eggs:'egg',latch:'lock',boil:'pot'}
  const guide=document.createElement('div')
  guide.className='riverHint'
  guide.hidden=true
  document.querySelector('#lifeHud').append(guide)
  let armed=null
  function clearHands(){
    if(armed?.id==='carve')hooks.focusWork()
    delete hero.fishing
    armed=null;guide.hidden=true
  }
  function cancel(){
    if(!armed)return false
    if(hero.active?.chore==='spear')return true
    if(hero.fishing?.craft&&hero.fishing.cuts<0)clearHands()
    else if(hero.fishing){
      release()
      hero.fishing.returning=true
      guide.hidden=true
    }else clearHands()
    return true
  }
  function valid(){
    if(armed?.id==='spear'&&hero.active?.chore==='spear')return true
    if(armed&&(armed.day!==s.day||hero.walking||hero.active))clearHands()
    if(armed?.id==='carve'){
      if(!hero.fishing.returning&&(!canShape(s.life,hero)||s.ending))clearHands()
      return !!armed
    }
    if(armed&&!hero.fishing?.returning&&obstacle(s,hero,armed.id))clearHands()
    return !!armed
  }
  function guideCarve(cuts){
    const stage=cuts<0?t('liftBranch'):t('pareBranch')+' · '+cuts+'/'+facets
    guide.textContent=stage+'　·　Esc'
    guide.hidden=false
  }
  function carve(){
    if(armed||!canShape(s.life,hero))return toast(t('away'))
    if(!hooks.stowCamera())return toast(msg('cup.recording'))
    hooks.clear()
    hero.target=Math.PI/2
    hooks.focusWork('carve')
    armed={id:'carve',day:s.day}
    const cuts=s.life.sapling?.cuts??-1
    hero.fishing={craft:true,cuts,elapsed:0,stroke:0,stow:cuts<0?0:1}
    guideCarve(cuts)
  }
  function equip(tool){
    if(!canSpear(tool)||armed)return
    const prompt=document.getElementById('toast')
    if(prompt?.textContent===t('rack'))prompt.hidden=true
    start('spear',null,tool)
  }
  function release(){
    if(!hero.fishing)return
    if(hero.fishing.craft){
      delete hero.fishing.grab
      hero.fishing.stroke=0
      return
    }
    delete hero.fishing.since
    hero.fishing.pull=0
  }
  function aim(point,time,angle,down=false){
    const held=hero.fishing
    if(!held||held.returning||hero.active)return
    if(held.craft){
      if(down){
        const [x,y]=cutStart(hero)
        if(held.cuts<0?touchesBranch(point,s.life,hero):Math.hypot(x-point[0],y-point[1])<22)
          held.grab=point
      }
      if(held.grab)held.stroke=branchStroke(held.cuts,[point[0]-held.grab[0],point[1]-held.grab[1]])
      return
    }
    if(down)held.since=time
    held.aim=limitAim(waterPoint(hero,point,angle))
  }
  function step(time,dt){
    const held=hero.fishing
    if(hero.disturbance&&time-hero.disturbance.time>2.5)delete hero.disturbance
    if(!held||!valid())return
    if(held.craft){
      held.elapsed+=dt
      if(held.returning){
        held.stow=Math.min(1,held.stow+dt/.65)
        if(held.stow===1)clearHands()
      }else held.stow=Math.max(0,held.stow-dt/.54)
      return
    }
    if(held.returning){
      held.elapsed=Math.min(held.elapsed,.43)-dt
      if(held.elapsed<=0)clearHands()
      return
    }
    held.elapsed+=dt
    if(held.elapsed>6||held.since!=null)guide.hidden=true
    if(held.since!=null)held.pull=Math.min(1,(time-held.since)/.52)
    const job=hero.active
    if(job?.chore!=='spear'||!job.started||job.contact!=null)return
    const over=hero.phase-job.duration*immersion
    if(over<0)return
    // Sample once at immersion, including on a frame that crosses it.
    hero.disturbance=spearImpact(job,time-over,hero.disturbance,today(s).spear)
    fx(job.tool==='spear'?'gig-entry':'stick-entry')
  }
  function swing(start,end,time,angle){
    if(!valid())return
    const {id,show}=armed
    if(id==='carve'){
      const held=hero.fishing
      if(held.returning)return
      const touched=held.grab
      release()
      if(!touched||!shapeBranch(s.life,hero,held.cuts,[end[0]-touched[0],end[1]-touched[1]])){
        guideCarve(held.cuts)
        return
      }
      held.cuts=s.life.sapling.cuts
      held.lastCut=held.cuts>0
      held.elapsed=0
      hooks.save()
      if(held.cuts===facets){cancel();toast(t('branchReady'))}
      else guideCarve(held.cuts)
      return
    }
    if(id==='spear'){
      const held=hero.fishing
      if(hero.active||held?.since==null)return
      aim(end,time,angle)
      const {tool,elapsed}=held
      const pull=Math.max(held.pull,Math.min(1,(end[1]-start[1])/74))
      release()
      if(elapsed<.43||pull<.18)return
      startJob(id,show,{tool,pull,hit:held.aim.slice(),caught:false})
      return
    }
    const [from,to]=aimAtWater(id,hero,time,angle,start,end)
    if(!toolHit(id,from,to,time))return toast(t('aim'+id))
    cancel()
    startJob(id,show)
  }
  function options(site){
    const jobs=duties(site).map(key=>{
      const reason=obstacle(s,hero,key)
      const done=key!=='spear'&&today(s)[key]
      const hint=done?t('already')+' · '+w.people[done.by].person.name:
        reason&&reason!=='away'?t(reason):'−'+chores[key].effort+' '+t('energy')
      return {id:'work-'+key,label:t(key),shape:riverTools[key]?.icon||shapes[key],hint,done:!!done,blocked:!!reason&&reason!=='away'}
    })
    const manage=(id,shape)=>({id:'open-'+id,label:t(id),shape})
    if(site==='gate')return [...jobs,{id:'trail',label:t('trail'),shape:'walk'},manage('map','map')]
    if(site==='kitchen')return jobs
    const result=[
      {id:'chores',shape:site==='pen'?'feather':'hand',label:msg('place.'+site),children:jobs},
      {id:'manage',shape:'book',label:msg(site==='barn'?'place.supplies':'place.manage'),
        children:[site==='barn'?manage('warehouse','crate'):manage('plots','expand'),manage('jobs','group')]}
    ]
    if(site==='barn'&&s.life.parcel){
      const post=parcel()
      result.push(post||{id:'post',shape:'mail',label:msg('place.post')})
    }
    return result
  }
  function start(id,show,tool){
    if(id==='spear'&&!canSpear(tool))return
    if(!Object.hasOwn(riverTools,id))return startJob(id,show)
    const reason=obstacle(s,hero,id)
    if(reason)return toast(t(reason))
    if(!hooks.stowCamera())return toast(msg('cup.recording'))
    hooks.clear()
    hero.target=riverTools[id].face
    hooks.focusWork(id)
    armed={id,show,day:s.day}
    if(id==='spear')hero.fishing={tool,aim:limitAim(),pull:0,elapsed:0}
    guide.textContent=(tool?t(tool==='spear'?'gig':'branch')+' · ':'')+t('aim'+id)+'　·　Esc'
    guide.hidden=false
  }
  function startJob(id,show,strike){
    const reason=obstacle(s,hero,id)
    if(reason)return toast(t(reason))
    const day=s.day,job=chores[id]
    if(hero.active||hero.holding||hero.rising)return toast(t('away'))
    hooks.clear()
    let action
    const onDone=()=>{
      if(strike&&!action.caught)return
      if(strike)cancel()
      if(!finishChore(s,w,hero,id,day,action))return toast(t('away'))
      hooks.save()
      if(!riverTools[id]&&id!=='boil'&&inReach(hero,job.site))show(job.site,'chores')
      toast(t('result'+id))
    }
    if(w.player.perform(job.task,job.seconds,onDone)===false)return toast(t('away'))
    action=Object.assign(hero.active,{chore:id},strike)
    hero.target=riverTools[id]?.face??{barn:-1.62,pen:-.74,gate:.39,kitchen:-1.6}[job.site]
  }
  return {options,start,equip,carve,aim,release,step,cancel,valid,swing,current:()=>armed?.id??hero.active?.chore}
}
