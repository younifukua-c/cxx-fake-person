import {audible,hearingThreshold} from './recollections.js'
import {affinity} from './relationships.js'
import {sites,onEstate} from './grounds.js'
import {roomTransmission} from './room-acoustics.js'
import {hoodState} from './range-hood.js'
import {kitchenStations} from './kitchen-layout.js'
import {bathroom,primaryBathroom} from './wash-layout.js'
import {bathing} from './bath-care.js'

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
  hood:    {power:.24,period:2.15},
  tap:     {power:.32,period:2.05},
  eat:     {power:.16,period:2.58},
  clean:   {power:.19,period:2.36},
  rummage: {power:.31,period:1.62},
  steps:   {power:.31,period:1.13},
  run:     {power:.53,period:.85}
}
// The gate recording lasts four seconds. Only a fresh strike can start it.
const transientTime={bell:4.25,flush:5.35,meal:5,call:3.8}

// Keep transient activity out of memory, saves and random channels. A listener
// can approach a continuing sound even if they missed its beginning.
export function atEar(listener,point,type,pressure=.5,path){
  const profile=sounds[type]
  if(!profile)return
  const {x,y,zone}=point
  const strength=audible(listener,{x,y,zone,type},.74+.52*pressure,path?.gain)
  if(strength<=0||type!=='bell'&&strength<hearingThreshold)return
  const [ear]=onEstate(listener.zone,listener.x,listener.y)
  const [source]=onEstate(zone,x,y)
  return {x,y,zone,type,proximity:strength,level:profile.power*strength*(.4+1.2*pressure),period:profile.period,
    pan:Math.max(-.9,Math.min(.9,(source-ear)/685)),transmission:path?.gain,cutoff:path?.cutoff,
    muffled:path?path.cutoff<10000:(zone==='hall')!==(listener.zone==='hall')}
}

// A familiar rhythm can be recognised further away. Fixtures in the house
// do not depend on knowing who is using them. Recognition never identifies
// an occupant, creates an eyewitness memory or extends audible range.
function recognise(s,listener,source,signal){
  const {type,proximity,muffled}=signal
  if(type==='bell'||type==='meal'||type==='call'||type==='flush'||type==='hood')return type
  const ties=p=>p.nature?.ties??p.profile?.life?.ties
  const family=ties(listener)?.[source.id]||ties(source)?.[listener.id]
  const housemate=s?.people?.[source.id]?.home&&s.people[listener.id]?.home
  const familiar=family||type==='tap'||(housemate&&affinity(s,listener,source)>=50)
  const distinct=type==='cut'||type==='dishes'||type==='steps'||type==='run'
  const threshold=(familiar?.038:.19)*(distinct?.7:1)*(muffled?1.65:1)
  return proximity>=threshold?type:'unknown'
}

// Contact is emitted just after gait.next switches to the other leg.
// Freeze the planted boot in floor coordinates, including its heading.
function strike(p,power){
  const foot=1-p.gait.next,leg=p.gait.legs[foot]
  const weight=(p.nature?.tread??p.style?.tread??50)/100
  const careful=p.serving==='table'||p.task==='carry'
  const force=(.09+.82*weight+Number(!!p.running)*.15)*(.62+.38*power)
  const pressure=Math.min(1,force*(careful?.82:1))
  return {x:leg.x,y:leg.y,floorY:leg.y,zone:p.zone,yaw:leg.yaw,foot,pressure,type:p.running?'run':'steps'}
}

export function listening(life){
  const seen=new WeakSet(life?.cues)
  const events=new Map(),pending=new Map(),impacts=new Map(),latest=new WeakMap()
  function footfall(p,power=1){
    if(p.private||p.absent)return
    // At accelerated game speed, only the last landing per walker can be
    // shown this frame. Two people landing together still sound separately.
    pending.set(p,strike(p,power))
  }
  function collect(s,listener,people,now){
    const result=[]
    // Privacy hides a resident from witnesses. The player can still hear
    // nearby activity while washing, through a closed door.
    const ear=listener.private?{...listener,private:false}:listener
    function add(key,point,type,extra,source=point){
      let path=life&&!extra?.own?roomTransmission(listener,point,life,people):undefined
      // A private stall can be inside one mapped room. Its screen still
      // muffles outside activity, but don't count a closed partition twice.
      if(listener.private&&!extra?.own&&(!path||path.gain===1))path={gain:.5,cutoff:2550}
      const signal=atEar(ear,point,type,extra?.pressure,path)
      if(!signal)return
      result.push({...signal,key,recognised:recognise(s,ear,source,signal),...extra})
    }
    for(const [p,step] of pending){
      step.start=now
      impacts.set(step,p)
      latest.set(p,step)
    }
    pending.clear()
    for(const [step,p] of impacts){
      const age=now-step.start
      if(age>=.7||age<0||p.absent||p.private){impacts.delete(step);continue}
      const {foot,yaw,pressure}=step
      add(step,step,step.type,{foot,yaw,pressure,age,latest:latest.get(p)===step,own:p===listener},p)
    }
    for(const p of people){
      if(p.private||p.absent)continue
      const own=p===listener
      if(p.walking||p.rising||p.focus||p.exchange)continue
      if(p.active?.washing&&p.active.started)add(p,p,'tap',{own})
      if(['cut','stir','serve','dishes','clean','eat','rummage'].includes(p.task)){
        add(p,p,p.task,{own})
      }
    }
    if(!life)return result
    const speed=hoodState(life).speed
    if(speed){
      const [x,y]=kitchenStations.hood.at
      add('hood',{x,y,zone:'hall'},'hood',{speed,pressure:speed===2?.84:.26})
    }
    for(const cue of life.cues){
      if(seen.has(cue))continue
      seen.add(cue)
      if(cue.familyOnly)continue
      if(transientTime[cue.type]&&(cue.type==='bell'||!cue.heard||cue.heard.includes(listener.id)))events.set(cue,now+transientTime[cue.type])
    }
    for(const [cue,until] of events){
      if(now>=until||!life.cues.includes(cue)){events.delete(cue);continue}
      if(cue.type==='bell'){
        if(!life.gate||s.guest!=='waiting'||life.answered){events.delete(cue);continue}
        add(cue,cue,'bell',{age:Math.max(0,now+transientTime.bell-until)})
      }else add(cue,cue,cue.type,{text:cue.text})
    }
    for(const [site,active] of [['shed',life.plan.using],['indoor',life.plan.indoor],['primary',life.plan.primary]]){
      if(!active||(!active.mode||active.mode==='toilet')&&s.minute<active.started+(active.until-active.started)*.76)continue
      const unit=site==='primary'?primaryBathroom:bathroom
      const water=bathing(active.mode)?unit.tub:unit.basin
      const [x,y]=site==='shed'?sites.shed.at:water.origin,zone=site==='shed'?'yard':'hall'
      const own=active.id===listener.id
      // Water is heard at the basin. Never expose a private occupant or their task.
      add(active,{x,y,zone,floorY:site==='shed'?undefined:y},'tap',{own})
    }
    return result
  }
  return {collect,footfall}
}
