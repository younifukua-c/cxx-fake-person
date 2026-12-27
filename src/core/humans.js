import {station,seats} from './furniture.js'
import {sit,stand,seatPath} from './seat-actions.js'
import {keeper,stops,feet} from './room.js'
import {newEncounter} from './encounter.js'
import {settled,makeGait} from './gait.js'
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
  const motor=keeper(id,first.at,first.face,spec.speed,options.area,options.occupants)
  const p=Object.assign(motor.person,spec,{speed:0,task:first.action,gait:null,style:spec.gait,
    actionStyle:spec.action(first.action,0),memory:newEncounter(spec),elapsed:0,phase:0,
    attention:0,active:null,wait:0,focus:null,goal:null})
  sit(p,first)
  let sequence=0,cycle=0
  let jobDuration=(first.seconds||0)*p.actionStyle.duration
  function taskStyle(task){
    p.actionStyle=spec.action(task,++sequence)
    return p.actionStyle
  }
  let duty=0,jobTime=0,unfinished=false,previous=''
  let request=null
  function available(id){
    return !!seats[id]&&!options.occupants?.some(other=>other!==p&&!other.absent&&!other.private&&
      (other.seatContact===seats[id]||other.seatGoal===id||other.active?.seat===id))
  }
  function release(){
    request=null
    p.seatGoal=null
  }
  function interrupt(){
    release()
    motor.stop();p.active=null;p.goal=null;p.task=p.holding?'carry':'idle';p.phase=0
  }
  function face(other){
    const target=Math.atan2((other.y-p.y)*2.18,other.x-p.x)
    if(p.seat)p.gaze=target
    else p.target=target
  }
  function perform(task,seconds,then,seat){
    if(p.recovery||p.jump)return false
    if(!p.can(task)||seat&&!available(seat))return false
    p.phase=0
    p.active={task,duration:seconds*taskStyle(task).duration,then,seat,stay:!!seat&&p.seat===seat}
  }
  function to(point,then,travel=false,destination){
    if(p.recovery||p.jump?.vault)return false
    if(typeof travel==='string'&&!p.can(travel))return false
    // Leave the narrow way out open for a seated player. A scheduled
    // resident resumes the same job once the previous diner has stood up.
    if(destination?.seat&&!available(destination.seat)){
      interrupt()
      return false
    }
    if(!p.walking)interrupt()
    else release()
    p.seatGoal=destination?.seat
    const via=seatPath(p,destination)
    stand(p)
    p.task=p.holding||travel===true?'carry':travel||'idle'
    taskStyle(p.task)
    p.goal=motor.go(...point,()=>{p.goal=null;p.task=p.holding?'carry':'idle';then?.()},via)
    return p.goal
  }
  // Reserve on the approach. A new floor click cancels this request and
  // its optional meal callback before a dish or ration can be taken.
  function takeSeat(id,then){
    if(p.recovery)return false
    if(!available(id)||p.holding||p.transfer||p.private||p.serving||!p.can('rest'))return false
    const seat=seats[id]
    if(p.seat!==id)to(seat.at,()=>{p.target=seat.face},false,{seat:id})
    request={id,then}
    return true
  }
  function settleSeat(){
    const {id,then}=request
    const seat=seats[id]
    if(!available(id)||Math.hypot(p.x-seat.at[0],p.y-seat.at[1])>1){release();return}
    p.target=seat.face
    if(!settled(p))return
    if(!p.seat){
      sit(p,{seat:id,action:'rest'})
      p.task='rest'
    }
    if(p.gait.seat<1)return
    release()
    then?.()
  }
  function attend(other,duration=4){
    if(p.recovery)return false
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
    if(p.daily){p.task='idle';p.dailyTarget=null;return}
    if(!routine.length||p.rising)return
    const {action:task,at:pos,face:angle}=routine[duty]
    const arrive=()=>{p.task=p.can(task)?task:'idle';p.target=angle}
    if(unfinished||Math.hypot(p.x-pos[0],p.y-pos[1])>.05)to(pos,arrive,previous==='carry',routine[duty])
    else arrive()
  }
  function relocate(area,zone,at,heading){
    interrupt()
    motor.setArea(area)
    const [x,y]=motor.nearest(at)
    sit(p,{})
    Object.assign(p,{x,y,zone,heading,target:heading,focus:null,gaze:null,dailyTarget:null})
    // A doorway callback can run inside the motor's current tick.
    p.gait=makeGait(p,feet(p))
  }
  // A clock-driven occupation borrows the usual motor, including seat exits.
  function guide(key,point,action,face,seat){
    if(!p.daily||p.reserved||p.active||p.focus||p.rising||p.recovery)return false
    if(seat&&!available(seat))return false
    if(p.dailyTarget!==key){
      p.dailyTarget=key
      const job=seat?station({seat,action}):null
      if(!job&&Math.hypot(p.x-point[0],p.y-point[1])>1||job&&p.seat!==seat){
        to(job?.at||point,()=>{p.target=job?.face??face},false,job)
        return false
      }
    }
    if(p.walking)return false
    p.target=face
    p.task=p.can(action)?action:'idle'
    if(seat&&!p.seat&&settled(p)&&Math.hypot(p.x-point[0],p.y-point[1])<=1)sit(p,{seat,action:p.task})
    return !seat||p.seat===seat&&p.gait.seat===1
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
  // An opening-scene variant can replace a later beat without restarting
  // the work already under way or changing the actor's random sequence.
  function adaptRoutine(change){
    routine=scheduleFor(routine.map(change))
  }
  function react(source,rule,delay,finish,cancel){
    if(rule.action==='continue'){finish();return}
    if(!p.can(rule.action)||p.reserved||p.reaction||p.focus||p.active||p.rising||p.daily)return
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
    if(p.bed){p.bedPose=Math.min(1,(p.bedPose||0)+dt/1.4);return}
    p.bedPose=0
    p.elapsed+=dt
    if(p.recovery||p.reserved){motor.tick(dt,footstep);return}
    if(p.rising){motor.tick(dt,footstep);return}
    if(p.reaction)respond(dt)
    else if(p.focus){
      p.attention-=dt;p.wait-=dt
      if(p.attention<=0)resume()
      else if(p.wait<=0){
        if(p.walking){motor.stop();p.goal=null}
        p.task='listen'
        face(p.focus)
      }
    }else if(!p.daily&&!p.walking&&routine.length){
      const job=routine[duty]
      if(job.seat&&!p.seat){
        // Finish turning and plant both feet before lowering onto the cushion.
        if(available(job.seat)){
          if(Math.hypot(p.x-job.at[0],p.y-job.at[1])<.1){
            if(settled(p))sit(p,job)
          }else if(!p.seatGoal)resume()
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
          p.task=p.can(task)?task:'idle';p.seatTask=p.task
        }else to(point,()=>{p.task=p.can(task)?task:'idle';p.target=angle},travel,routine[duty])
      }
    }
    motor.tick(dt,footstep)
    if(request&&!p.walking&&!p.focus)settleSeat()
    if(p.active){
      if(!p.active.started){
        if(!settled(p))return
        p.task=p.active.task
        if(p.active.seat)sit(p,{seat:p.active.seat,action:p.task})
        p.active.started=true
      }
      if(p.active.treeClimb)return
      p.phase+=dt
      if(p.phase>=p.active.duration){
        const {then,seat,stay}=p.active
        if(seat&&!stay)stand(p)
        if(stay)p.seatTask='rest'
        p.active=null;p.task=stay?'rest':'idle';p.phase=0;then?.()
      }
    }
  }
  function activity(){
    const {x,y,heading,seat}=p
    const current=routine[duty]
    return {x,y,heading,seat,zone:p.zone,daily:p.daily,tidying:p.tidying||undefined,arriving:p.arriving,sequence,cycle,duty,jobDuration,jobTime,job:current?.key||current?.location||current?.action}
  }
  // Restore a resident at their saved spot and resume the scheduled activity.
  // Never replay a completed hand-off, conversation or event callback.
  function restoreActivity(data){
    const job=routine[data?.duty]
    if(!job||data.job!==(job.key||job.location||job.action))return
    interrupt()
    ;({sequence,cycle,duty,jobTime,jobDuration}=data)
    const {x,y,heading}=data
    // Saved seats follow the furniture even if its foot marks have changed.
    const seated=job.seat&&data.seat===job.seat
    const [u,v]=seated?job.at:motor.standing([x,y])
    const yaw=seated?job.face:heading
    Object.assign(p,{x:u,y:v,heading:yaw,target:yaw,gait:null})
    sit(p,seated?job:{})
    p.actionStyle=spec.action(job.action,sequence)
    unfinished=false
    previous=job.travel||''
    resume()
  }
  return {person:p,activity,restoreActivity,changeRoutine,adaptRoutine,relocate,guide,takeSeat,available,location:()=>p.walking?null:routine[duty]?.location,go:to,stop:interrupt,tick,attend,face,perform,resume,react}
}
