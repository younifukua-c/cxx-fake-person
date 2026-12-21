import {station} from './furniture.js'
import {keeper,stops} from './room.js'
import {newEncounter} from './encounter.js'
import {settled} from './gait.js'
import {character} from './characters.js'
import {actions,tasks} from './actions.js'

export function human(id,options={},routine){
  const spec=character(id,options)
  function scheduleFor(jobs){
    return jobs.map(job=>{
      if(!spec.can(job.action)||job.travel&&!spec.can(job.travel)){
        throw Error(spec.profileId+' 日程能力不符 '+job.action)
      }
      return station(job)
    })
  }
  routine=scheduleFor(routine??spec.profile.routine)
  const first=routine[0]||{action:'idle',at:options.start||stops.desk,face:options.heading??2.23}
  const motor=keeper(id,first.at,first.face,spec.speed,options.area)
  const p=Object.assign(motor.person,spec,{speed:0,task:first.action,gait:null,style:spec.gait,
    actionStyle:spec.action(first.action,0),memory:newEncounter(spec),elapsed:0,phase:0,
    seat:first.seat,seatTask:first.seat&&first.action,rising:0,attention:0,active:null,wait:0,focus:null,goal:null})
  let sequence=0,cycle=0
  let jobDuration=(first.seconds||0)*p.actionStyle.duration
  function taskStyle(task){
    p.actionStyle=spec.action(task,++sequence)
    return p.actionStyle
  }
  let duty=0,jobTime=0,unfinished=false,previous=''
  function interrupt(){
    motor.stop();p.active=null;p.goal=null;p.task=p.holding?'carry':'idle';p.phase=0
  }
  function face(other){
    const target=Math.atan2((other.y-p.y)*2.18,other.x-p.x)
    if(p.seat)p.gaze=target
    else p.target=target
  }
  function perform(task,seconds,then){
    if(!spec.can(task))return false
    p.phase=0
    p.active={task,duration:seconds*taskStyle(task).duration,then}
  }
  function to(point,then,travel=false){
    if(typeof travel==='string'&&!spec.can(travel))return false
    if(!p.walking)interrupt()
    if(p.seat){
      p.seat=null;p.gaze=null;p.rising=.69
    }
    p.task=p.holding||travel===true?'carry':travel||'idle'
    taskStyle(p.task)
    p.goal=motor.go(...point,()=>{p.goal=null;p.task=p.holding?'carry':'idle';then?.()})
    return p.goal
  }
  function attend(other,duration=4){
    // Calling someone away cancels any uncompleted response at the scene.
    p.reaction?.cancel('conversation')
    p.reaction=null;p.reactionLabel=''
    if(!p.focus){
      previous=p.task
      unfinished=p.walking
      p.wait=p.offsets.response
    }
    if(p.rising){motor.stop();p.goal=null}
    p.focus=other;p.attention=duration
  }
  function resume(){
    p.focus=null;p.attention=0;p.gaze=null
    if(!routine.length||p.rising)return
    const {action:task,at:pos,face:angle}=routine[duty]
    const arrive=()=>{p.task=task;p.target=angle}
    if(unfinished||Math.hypot(p.x-pos[0],p.y-pos[1])>.05)to(pos,arrive,previous==='carry')
    else arrive()
  }
  function changeRoutine(schedule,area){
    p.reaction?.cancel('schedule')
    p.reaction=null;p.reactionLabel='';p.focus=null;p.attention=0
    motor.setArea(area)
    routine=scheduleFor(schedule)
    duty=cycle=jobTime=0
    unfinished=true
    jobDuration=schedule[0].seconds*spec.action(schedule[0].action,++sequence).duration
    resume()
  }
  function react(source,rule,delay,finish,cancel){
    if(rule.action==='continue'){finish();return}
    if(!spec.can(rule.action)||p.reserved||p.reaction||p.focus||p.active||p.rising)return
    p.reaction={source,rule,delay,finish,cancel,work:rule.seconds*(actions[rule.action].duration??1)}
  }
  function respond(dt){
    const r=p.reaction
    if(r.delay>0){r.delay-=dt;return}
    if(!r.started){
      r.started=true
      previous=p.task;unfinished=p.walking
      motor.stop();p.goal=null
      p.reactionLabel=r.rule.label||tasks[r.rule.action]
      const arrive=()=>{
        if(p.reaction!==r)return
        r.arrived=true
        p.task=r.rule.action
        face({x:r.source[0],y:r.source[1]})
      }
      if(r.rule.at)to(r.rule.at,arrive)
      else arrive()
    }
    if(!r.arrived||!settled(p))return
    r.work-=dt
    if(r.work<=0){
      p.reaction=null;p.reactionLabel=''
      r.finish()
      resume()
    }
  }
  function tick(dt,footstep){
    p.elapsed+=dt
    if(p.reserved){motor.tick(dt,footstep);return}
    if(p.rising){
      p.rising=Math.max(0,p.rising-dt)
      if(!p.rising)p.seatTask=null
    }else if(p.reaction)respond(dt)
    else if(p.focus){
      p.attention-=dt;p.wait-=dt
      if(p.attention<=0)resume()
      else if(p.wait<=0){
        if(p.walking){motor.stop();p.goal=null}
        p.task='listen'
        face(p.focus)
      }
    }else if(!p.walking&&routine.length){
      const job=routine[duty]
      if(job.seat&&!p.seat){
        // Finish turning and plant both feet before lowering onto the cushion.
        if(settled(p)&&Math.hypot(p.x-job.at[0],p.y-job.at[1])<.1){
          p.seat=job.seat;p.seatTask=job.action
        }
      }else jobTime+=dt
      if(jobTime>=jobDuration){
        p.onComplete?.(routine[duty].effects)
        jobTime=0
        duty=spec.nextActivity(routine,duty,++cycle,p.memory.state.asked)
        const {action:task,at:point,face:angle,seconds,travel}=routine[duty]
        const work=spec.action(task,sequence++)
        jobDuration=seconds*work.duration+work.pause
        if(p.seat&&p.seat===routine[duty].seat){
          p.task=task;p.seatTask=task
        }else to(point,()=>{p.task=task;p.target=angle},travel)
      }
    }
    motor.tick(dt,footstep)
    if(p.active){
      if(!p.active.started){
        if(!settled(p))return
        p.task=p.active.task
        p.active.started=true
      }
      p.phase+=dt
      if(p.phase>=p.active.duration){
        const {then}=p.active
        p.active=null;p.task='idle';p.phase=0;then?.()
      }
    }
  }
  function activity(){
    const {x,y,heading,seat}=p
    const current=routine[duty]
    return {x,y,heading,seat,sequence,cycle,duty,jobDuration,jobTime,job:current?.key||current?.location||current?.action}
  }
  // Restore a resident at their saved spot and resume the scheduled activity.
  // Never replay a completed hand-off, conversation or event callback.
  function restoreActivity(data){
    const job=routine[data?.duty]
    if(!job||data.job!==(job.key||job.location||job.action))return
    interrupt()
    ;({sequence,cycle,duty,jobTime,jobDuration}=data)
    const {x,y,heading}=data
    const seated=job.seat&&data.seat===job.seat&&Math.hypot(x-job.at[0],y-job.at[1])<.1
    Object.assign(p,{x,y,heading,target:heading,seat:seated?job.seat:null,seatTask:seated?job.action:null})
    p.actionStyle=spec.action(job.action,sequence)
    unfinished=false
    previous=job.travel||''
    resume()
  }
  return {person:p,activity,restoreActivity,changeRoutine,location:()=>p.walking?null:routine[duty]?.location,go:to,stop:interrupt,tick,attend,face,perform,resume,react}
}
