import {atGate,samePlace} from './grounds.js'
import {rainfallAt} from './rain-cycle.js'
import {chat,conversationRange,distance,present} from './recollections.js'

// Prompts refer to live people, never to saved copies. The day plan only
// remembers which topics have already been spoken, including ignored ones.
const sessions=new WeakMap()
const requestDelay=.68,quietPeriod=14
function session(s){
  const plan=s.life.plan
  if(!sessions.has(plan))sessions.set(plan,{waits:new Map(),cooldown:0})
  return sessions.get(plan)
}
export function inEarshot(hero,p){
  if(!present(hero)||!present(p)||p.visibility<.42||p.bed||hero.bed)return false
  if(p.zone==='outside')return atGate(hero)
  return samePlace(hero,p)&&distance(hero,p)<=conversationRange
}

// Don't infer an occupation from a name. A walker may start a different
// errand on the next trip, or just be walking past.
export function passingLine(p){
  const target=p.dailyTarget??''
  if(/^(cut|stir)-/.test(target))return 'stove'
  if(/^(return|dishes|help)-/.test(target))return 'sink'
  if(target.startsWith('housework-'))return 'clean'
  if(target.startsWith('meal-'))return 'table'
  if(target==='door-yard')return 'outside'
  if(target==='door-hall')return 'inside'
  if(target==='check'||p.task==='watch')return 'door'
  return p.nature?.politeness>60?'please':'through'
}

export function aside(s,w){
  const line=session(s).line,hero=w.player.person
  if(!line)return
  if(line.answered)return present(hero)&&hero.zone===line.zone?line:undefined
  if(line.speaker.zone==='outside'&&(s.guest!=='waiting'||!s.life.gate||line.speaker.arriving))return
  if(inEarshot(hero,line.speaker))return line
}
function speak(s,p,key,kind){
  const state=session(s)
  state.line={speaker:p,key,kind}
  state.left=5.2
  state.cooldown=quietPeriod
  s.life.plan.lastInvitation=s.minute
}

// Traffic has priority. Do not stop the walker, interrupt a route, name a
// stranger behind a closed door, or duplicate the existing hot-dish call.
export function nearbyRemarks(s,w,dt){
  const state=session(s),hero=w.player.person,plan=s.life.plan
  state.cooldown=Math.max(0,state.cooldown-dt)
  if(state.line&&((state.left-=dt)<=0||!aside(s,w)))state.line=null
  const rain=rainfallAt(s)
  if(!rain&&plan.rainRemark)delete plan.rainRemark
  const busy=hero.focus||hero.exchange||hero.gesture||!present(hero)||hero.bed
  let waiter,neighbor
  for(const p of w.all){
    if(p===hero)continue
    const near=inEarshot(hero,p)
    const stopped=near&&p.blocker===hero.id&&p.walking&&!p.yielding&&!p.serving&&!p.holding&&p.speed<=5
    const wait=state.waits.get(p)
    if(!near||!p.walking||p.speed>5){
      state.waits.delete(p)
    }else if(!wait?.asked){
      // A route replan can clear the blocker for a single frame. Wait for
      // real progress before asking again while still in the same doorway.
      if(stopped){
        const request=wait??{delay:0,asked:false}
        if(!wait)state.waits.set(p,request)
        request.delay+=dt
        if(request.delay>=requestDelay)waiter??=p
      }else if(wait)state.waits.delete(p)
    }
    if(!near||p.focus||p.exchange||p.gesture||p.active||p.reaction||p.reserved||p.rising||p.serving||p.holding)continue
    if(p.zone==='outside'&&(s.guest!=='waiting'||!s.life.gate||p.arriving))continue
    if(!neighbor||distance(hero,p)<distance(hero,neighbor))neighbor=p
  }
  if(busy){state.line=null;return false}
  if(waiter&&!state.line){
    state.waits.get(waiter).asked=true
    speak(s,waiter,passingLine(waiter),'pass')
    hero.inviter=null
  }
  if(!state.line&&!state.cooldown&&!hero.inviter&&neighbor&&!hero.walking){
    if(rain>.045&&!plan.rainRemark){
      plan.rainRemark=true
      speak(s,neighbor,'rain','rain')
    }else if(neighbor.zone==='outside'&&!plan.gateRemark&&neighbor.memory?.state.started){
      plan.gateRemark=true
      speak(s,neighbor,'gate','gate')
    }
  }
  return !!state.line
}

// Acknowledging a remark cannot grant entry, settle an errand or change a
// destination. Only the actual speaker and the reply to that same line count.
export function answerAside(s,w,line,localize){
  const state=session(s),hero=w.player.person
  if(!line||line!==aside(s,w)||line.answered||hero.focus||hero.exchange||hero.gesture)return false
  const heard=localize('nearby.'+line.key)
  const answer=localize('nearby.reply.'+line.kind)
  if(!chat(s,line.speaker,hero,heard))return false
  chat(s,hero,line.speaker,answer,true,heard)
  line.answered=true
  line.zone=hero.zone
  state.left=3.2
  return true
}
