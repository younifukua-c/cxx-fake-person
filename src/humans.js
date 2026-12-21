import {keeper,level,stops,feet} from './room.js'
import {newEncounter} from './encounter.js'
import {eventLoop} from './events.js'
import {angle} from './gait.js'
import {character,night,actions} from './characters.js'

export const tasks=Object.fromEntries(Object.entries(actions).map(([id,action])=>[id,action.label]))
export function settled(p){
  return !p.walking&&!p.gait?.moving&&p.gait?.planted>.075&&Math.abs(angle(p.heading-p.target))<.07
}

export function human(id,options={},routine){
  const spec=character(id,options)
  routine??=spec.profile.routine
  const first=routine[0]||{action:'idle',at:stops.visitor,face:2.23}
  const motor=keeper(id,first.at,first.face,spec.speed)
  const p=Object.assign(motor.person,spec,{speed:0,task:first.action,gait:null,style:spec.gait,
    actionStyle:spec.action(first.action,0),memory:newEncounter(spec),elapsed:0,phase:0,
    attention:0,active:null,wait:0,focus:null,goal:null})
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
    p.target=Math.atan2((other.y-p.y)*2.18,other.x-p.x)
  }
  function perform(task,seconds,then){
    p.phase=0
    p.active={task,duration:seconds*taskStyle(task).duration,then}
  }
  function to(point,then,travel=false){
    if(!p.walking)interrupt()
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
    p.focus=other;p.attention=duration
  }
  function resume(){
    p.focus=null;p.attention=0
    if(!routine.length||p.rising)return
    const {action:task,at:pos,face:angle}=routine[duty]
    const arrive=()=>{p.task=task;p.target=angle}
    if(unfinished||Math.hypot(p.x-pos[0],p.y-pos[1])>4)to(pos,arrive,previous==='carry')
    else arrive()
  }
  function react(source,rule,delay,finish,cancel){
    if(rule.action==='continue'){finish();return}
    if(p.reserved||p.reaction||p.focus||p.active||p.rising)return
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
      if(r.rule.at){
        if(previous==='clean')r.rise=.69
        p.task='idle'
        r.start=()=>to(r.rule.at,arrive)
      }else arrive()
    }
    if(r.rise>0){r.rise-=dt;return}
    if(r.start){r.start();r.start=null}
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
    if(p.reaction)respond(dt)
    else if(p.rising){
      p.rising-=dt
      if(p.rising<=0){
        p.rising=0
        if(!p.focus)resume()
      }
    }else if(p.focus){
      p.attention-=dt;p.wait-=dt
      if(p.attention<=0)resume()
      else if(p.wait<=0){
        if(p.walking)motor.stop()
        p.task='listen'
        face(p.focus)
      }
    }else if(!p.walking&&routine.length){
      jobTime+=dt
      if(jobTime>=jobDuration){
        p.onComplete?.(routine[duty].effects)
        const seated=p.task==='clean'
        jobTime=0
        duty=spec.nextActivity(routine,duty,++cycle,p.memory.state.asked)
        const {action:task,at:point,face:angle,seconds,travel}=routine[duty]
        const work=spec.action(task,sequence++)
        jobDuration=seconds*work.duration+work.pause
        if(seated){p.rising=.69;p.task='idle'}
        else to(point,()=>{p.task=task;p.target=angle},travel)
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
  return {person:p,go:to,stop:interrupt,tick,attend,face,perform,resume,react}
}

export function household(seed=0,roles={}){
  const people=Object.fromEntries(Object.keys(night.cast).map(slot=>[slot,human(slot,{seed,...roles[slot]})]))
  const player=people.zhou
  const all=Object.values(people).map(h=>h.person)
  const events=eventLoop(seed,people)
  for(const p of all)p.onComplete=effects=>events.apply(effects,p.id)
  function tick(dt,step){
    const slices=Math.ceil(dt/(1/90))
    for(let i=0;i<slices;i++){
      for(const h of Object.values(people))h.tick(dt/slices,h===player?step:null)
    }
  }
  function pick(x,y){
    return all.filter(p=>p!==player.person).sort((a,b)=>b.y-a.y)
      .find(p=>Math.abs(p.x-x)<44&&y>feet(p)-p.height*.94&&y<feet(p)+10)
  }
  function approach(id,done){
    const other=people[id],who=other.person
    other.attend(player.person,10)
    const arrive=()=>{
      player.face(who)
      other.attend(player.person,6)
      done()
    }
    if(Math.hypot(who.x-player.person.x,who.y-player.person.y)<(id==='gu'?260:165)){
      player.stop();arrive();return
    }
    const point=id==='gu'?stops.visitor:
      who.id==='mom'&&who.y<260?stops.mother:
      level.nearest([who.x+(who.x<850?81:-81),who.y+26])
    player.go(point,arrive)
  }
  return {people,all,player,tick,pick,approach,seed,events}
}
