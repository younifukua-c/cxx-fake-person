import {onEstate} from './core/property-space.js'
let ctx, output, white, weather, muted = false
let room='room'
const interior={sleep:.16,room:1,hearth:.24,dining:.48,grainStore:.69,washroom:.33}
export function setAmbience(location){
  room=location
  if(weather)weather.gain.setTargetAtTime(interior[room]??1,ctx.currentTime,.28)
}

export function toggleMute() {
  muted = !muted
  if (ctx) output.gain.setTargetAtTime(muted ? 0 : 0.65,ctx.currentTime,.03)
  return muted
}

function envelope(source, strength, time, duration, attack) {
  const level = ctx.createGain()
  source.connect(level).connect(duration?output:weather)
  const g = level.gain
  if (!duration) g.value = strength
  else {
    g.setValueAtTime(0,time)
    g.linearRampToValueAtTime(strength,time+attack)
    g.exponentialRampToValueAtTime(.00001,time+duration)
  }
}

function noise(freq, power, duration, delay=0, type='lowpass', attack=.004) {
  const src = ctx.createBufferSource(), eq = ctx.createBiquadFilter()
  src.buffer = white
  src.loop = true
  eq.type = type
  eq.frequency.value = freq
  const t = ctx.currentTime+delay
  src.connect(eq)
  envelope(eq,power,t,duration,attack)
  src.start(t,Math.random()*5)
  if (duration) src.stop(t+duration)
}

function tone(hz, end, power, duration, delay=0, shape='sine', attack=.006) {
  const osc = ctx.createOscillator(), t = ctx.currentTime+delay
  osc.frequency.value = hz
  osc.type = shape
  if (duration) osc.frequency.exponentialRampToValueAtTime(end,t+duration)
  envelope(osc,power,t,duration,attack)
  osc.start(t)
  if (duration) osc.stop(t+duration)
}

const sounds=new Map()
let waitingBell
export function householdSound(cue,volume,listener,life){
  if(muted||volume<.025||!cue.heard.includes(listener.id))return
  const file={bell:'gate',flush:'flush'}[cue.type]
  if(!file)return
  if(!ctx){
    if(cue.type==='bell')waitingBell=()=>{if(life.gate&&!life.answered)householdSound(cue,volume,listener,life)}
    return
  }
  const gain=Math.sqrt(volume)*(file==='gate'?.87:.7)
  const [ear]=onEstate(listener.zone,listener.x,listener.y)
  const [sourceX]=onEstate(cue.zone,cue.x,cue.y)
  const pan=Math.max(-.88,Math.min(.88,(sourceX-ear)/725))
  const throughWall=listener.zone!==cue.zone
  if(!sounds.has(file))sounds.set(file,fetch('/sound/'+file+'.mp3')
    .then(r=>r.arrayBuffer()).then(bytes=>ctx.decodeAudioData(bytes)))
  sounds.get(file).then(buffer=>{
    if(muted||document.hidden||!life.cues.includes(cue))return
    const source=ctx.createBufferSource(),level=ctx.createGain(),filter=ctx.createBiquadFilter(),stereo=ctx.createStereoPanner()
    source.buffer=buffer
    level.gain.value=gain
    filter.frequency.value=throughWall?2350:14000
    stereo.pan.value=pan
    source.connect(filter).connect(stereo).connect(level).connect(output)
    source.start()
  }).catch(()=>sounds.delete(file))
}
export function unlockAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume()
    return ctx
  }
  if (!window.AudioContext) return
  ctx = new AudioContext()
  output = ctx.createGain()
  output.gain.value = muted?0:.65
  output.connect(ctx.destination)
  waitingBell?.()
  waitingBell=null
  weather=ctx.createGain()
  weather.gain.value=interior[room]??1
  weather.connect(output)
  white = ctx.createBuffer(2,ctx.sampleRate*8,ctx.sampleRate)
  for(let i=0;i<2;i++){
    const channel = white.getChannelData(i)
    for(let n=0;n<channel.length;n++) channel[n]=2*Math.random()-1
  }
  noise(1100,.17)
  noise(4500,.025,0,0,'highpass')
  noise(270,.22)
  for (const hz of [55,55.2,82.4,110.12,164.9]) tone(hz,hz,.022)
  setInterval(() => {
    if (document.hidden) return
    const f = [220,329.6,246.94,146.83,164.81][Math.floor(Math.random()*5)]
    tone(f,f*.995,.024,7,0,'sine',1.35)
    tone(f*1.5,f*1.499,.009,7,.3,'sine',1)
  },5400)
  setInterval(() => {
    if(document.hidden)return
    if(room==='hearth'&&Math.random()<.29)noise(2400,.09,.063,0,'highpass')
    if(room==='washroom'&&Math.random()<.075)tone(840,1420,.052,.093,0)
    if(room==='dining'&&Math.random()<.025)tone(1520,1480,.018,.36,0)
    if(room==='grainStore'&&Math.random()<.026)noise(133,.21,.68)
    if (Math.random() < .32)
      noise(3200+Math.random()*4800,.025,.09,0,'bandpass')
  },135)
  return ctx
}

document.addEventListener('visibilitychange', () => {
  if (!ctx) return
  if (document.hidden) ctx.suspend()
  else ctx.resume()
})

export function fx(id) {
  if(!ctx || muted) return
  switch(id) {
    case 'tick': noise(1800,.15,.07); tone(820,310,.034,.09); break
    case 'step': noise(530+Math.random()*180,.37,.34); noise(3000,.07,.2,.04); break
    case 'accept':
      tone(1580,1550,.07,1.2); tone(2240,2200,.045,1.05,.09)
      noise(1200,.6,.25); break
    case 'page': noise(2100,.16,.34,0,'bandpass',.06); break
    case 'thunder':
      noise(95,1.4,5,0,'lowpass',.3); noise(220,.39,3,.46,'lowpass',.4)
      tone(47,27,.1,4,0,'sine',.4); break
    case 'reject': tone(130,37,.2,.55); noise(640,.77,.35); break
    case 'radio': noise(5500,.23,.9); tone(790,790,.06,.26,.22); break
    case 'roar':
      tone(130,31,.23,2,0,'sawtooth'); tone(166,37,.16,2.3,0,'triangle')
      noise(1700,.74,2.2); noise(300,.98,2.9,.28); break
    case 'shot': noise(5200,1.45,.95); noise(460,1.8,1.5,.05); tone(154,35,.46,.42); break
    case 'knock':
      noise(470,.65,.23); tone(133,82,.26,.22,0,'triangle'); break
  }
}

export function nightSound(type,gain){
  if(!ctx||muted||gain<=0)return
  if(type==='gun'){
    noise(3900,1.2*gain,.73);noise(310,1.65*gain,1.7,.05);tone(150,37,.48*gain,.42)
  }else if(type==='glass'){
    noise(5600,.9*gain,.49)
    for(let i=0;i<6;i++)tone(1770+i*430,1750+i*420,.16*gain,.44,i*.063)
  }else if(type==='help'){
    // Alarm cue under the written cry, never synthesize a voice.
    tone(360,562,.1*gain,.31);tone(427,681,.11*gain,.53,.35)
  }else if(type==='crash'){
    noise(370,.98*gain,.81);tone(112,54,.48*gain,.62)
  }else for(let i=0;i<3;i++)noise(600,.65*gain,.32,i*.33)
}
