import {audible,hearingThreshold} from './recollections.js'
import {atGate,gate,sites,onEstate} from './grounds.js'

// Intensity is evaluated at the listener. Cadence is independent: a distant
// alarm is smaller, but it doesn't slow down as you walk away.
const sounds={
  bell:    {power:1.00,period:.88},
  call:    {power:.68,period:1.18},
  meal:    {power:.65,period:1.42},
  flush:   {power:.60,period:1.55},
  cut:     {power:.54,period:1.27},
  serve:   {power:.48,period:1.76},
  dishes:  {power:.44,period:1.66},
  stir:    {power:.38,period:1.85},
  tap:     {power:.32,period:2.05},
  eat:     {power:.16,period:2.58},
  clean:   {power:.19,period:2.36},
  rummage: {power:.31,period:1.62},
  steps:   {power:.31,period:1.13},
  run:     {power:.53,period:.85}
}
const transientTime={flush:5.35,meal:5,call:3.8}

// Keep transient activity out of memory, saves and random channels. A listener
// can approach a continuing sound even if they missed its beginning.
export function atEar(listener,point,type){
  const profile=sounds[type]
  if(!profile)return
  const {x,y,zone}=point
  const strength=audible(listener,{x,y,zone,type})
  if(strength<hearingThreshold)return
  const [ear]=onEstate(listener.zone,listener.x,listener.y)
  const [source]=onEstate(zone,x,y)
  return {x,y,zone,type,level:profile.power*strength,period:profile.period,
    pan:Math.max(-.9,Math.min(.9,(source-ear)/685)),muffled:(zone==='hall')!==(listener.zone==='hall')}
}

export function listening(life){
  const seen=new WeakSet(life.cues)
  const events=new Map(),steps=new Map()
  let time=0
  function footfall(p){
    steps.set(p,{until:time+.42,foot:p.gait.next})
  }
  function collect(s,listener,people,now){
    time=now
    const result=[]
    // Privacy hides a resident from witnesses. The player can still hear
    // nearby activity while washing, through a closed door.
    const ear=listener.private?{...listener,private:false}:listener
    function add(key,point,type,extra){
      const signal=atEar(ear,point,type)
      if(!signal)return
      if(listener.private&&!extra?.own){signal.muffled=true;signal.level*=.5}
      result.push({...signal,key,...extra})
    }
    if(life.gate&&s.guest==='waiting'&&life.rang!=null&&!life.answered&&!atGate(listener)){
      add('bell',{zone:'yard',x:gate[0],y:gate[1]},'bell')
    }
    for(const cue of life.cues){
      if(seen.has(cue))continue
      seen.add(cue)
      if(transientTime[cue.type]&&(!cue.heard||cue.heard.includes(listener.id)))events.set(cue,now+transientTime[cue.type])
    }
    for(const [cue,until] of events){
      if(now>=until||!life.cues.includes(cue)){events.delete(cue);continue}
      add(cue,cue,cue.type,{text:cue.text})
    }
    for(const p of people){
      const step=steps.get(p)
      if(step&&(step.until<=now||p.absent||p.private))steps.delete(p)
      if(p.private||p.absent)continue
      const own=p===listener
      if(steps.has(p))add(step,p,p.running?'run':'steps',{foot:step.foot,own})
      if(p.walking||p.rising||p.focus||p.exchange)continue
      if(['cut','stir','serve','dishes','clean','eat','rummage'].includes(p.task)){
        add(p,p,p.task,{own})
      }
    }
    for(const [site,active] of [['shed',life.plan.using],['indoor',life.plan.indoor]]){
      if(!active||active.mode!=='wash'&&s.minute<active.started+(active.until-active.started)*.76)continue
      const [x,y]=sites[site].at,zone=site==='shed'?'yard':'hall'
      const own=active.id===listener.id
      // Water is heard at the basin. Never expose a private occupant or their task.
      add(active,{x,y,zone},'tap',{own})
    }
    return result
  }
  return {collect,footfall}
}
