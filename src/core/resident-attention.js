import {witness,conversationRange,distance} from './recollections.js'
import {inspectionBearing} from './inspection-bearing.js'

// A look back does not reserve hands or feet. Only the spoken remark is
// remembered across loading and reopening the view, never a half-finished look.
export function residentAttention(s,hero){
  let previous,seconds=0,glance
  function release(){
    if(glance&&glance.person.gaze===glance.yaw)glance.person.gaze=null
    glance=null
  }
  return (p,dt,quiet)=>{
    if(glance){
      const q=glance.person
      if(p!==q||q.focus||q.walking||q.active||q.private||q.bed||q.exchange||(glance.left-=dt)<=0)release()
    }
    if(previous!==p){previous=p;seconds=0}
    const plan=s.life?.plan
    if(!p||p===hero||!plan||plan.noticedObserver?.[p.id]||!s.people[p.id]?.home)return
    if(quiet||p.bed||hero.bed||p.arriving||p.recovery||p.gesture||p.exchange||p.focus||p.signal||
       p.gateBeat||p.serving||p.transfer||p.reserved||p.active||p.rising||p.cupMotion||p.reaction||
       p.doorAction||p.housework||p.holding||hero.focus||hero.exchange||distance(hero,p)>conversationRange||
       !witness(p,hero)||!inspectionBearing(hero,p,false).visible){
      seconds=0
      return
    }
    const {alert,talk}=p.nature
    seconds+=dt
    if(seconds<6+(100-alert)*.05+(100-talk)*.04||p.walking||p.gaze!=null||
       !['watch','look','rest','wait','idle','warm'].includes(p.task))return
    const yaw=Math.atan2((hero.y-p.y)*1.65,hero.x-p.x)
    glance={person:p,yaw,left:1.65}
    p.gaze=yaw
    ;(plan.noticedObserver??={})[p.id]=true
    plan.lastInvitation=s.minute
    return talk>=55?'observer.chatty':'observer.brief'
  }
}
