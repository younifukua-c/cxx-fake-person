import {householdAudio} from './household-audio.js'
let ctx, output, white, weather, music, muted = false
let pendingDevice
// Opening the output device can block the first pointer event. Only
// negotiate the device here. All sources still wait for a user gesture.
export function prepareAudio(){
  if(ctx||pendingDevice||!window.AudioContext)return
  try{
    pendingDevice=new AudioContext()
  }catch{
    // Some browsers allow creation only from an input event.
  }
}
let footFocus=0
let rainfall=1
export function rainSound(water){
  const volume=Math.round(Math.sqrt(water)*50)/50
  if(volume===rainfall)return
  rainfall=volume
  if(weather)weather.gain.setTargetAtTime(rainLevel(),ctx.currentTime,.38)
}
let room='room',sheltered=false
const interior={sleep:.16,room:1,hearth:.24,dining:.48,grainStore:.69,washroom:.33}
// The roof attenuates rain indoors. Do not turn down the action tracks
// or a separate scene's ambience when stepping between the house and yard.
function rainLevel(){
  return rainfall*(interior[room]??1)*(room==='room'&&sheltered?.40:1)*(1-.14*footFocus)
}
export function setAmbience(location){
  room=location
  sheltered=false
  if(weather)weather.gain.setTargetAtTime(rainLevel(),ctx.currentTime,.28)
}

export function toggleMute() {
  muted = !muted
  if (ctx) output.gain.setTargetAtTime(muted ? 0 : 0.65,ctx.currentTime,.03)
  return muted
}

function envelope(source, strength, time, duration, attack, bus) {
  const level = ctx.createGain()
  source.connect(level).connect(bus??(duration?output:weather))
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

function tone(hz, end, power, duration, delay=0, shape='sine', attack=.006, bus) {
  const osc = ctx.createOscillator(), t = ctx.currentTime+delay
  osc.frequency.value = hz
  osc.type = shape
  if (duration) osc.frequency.exponentialRampToValueAtTime(end,t+duration)
  envelope(osc,power,t,duration,attack,bus)
  osc.start(t)
  if (duration) osc.stop(t+duration)
}

let household
// The loudest nearby step makes space in the score. A longer release spans
// the gap between feet, so a group cannot make the whole mix pump.
function followFootsteps(next){
  if(!music||next===footFocus)return
  if(next>0&&Math.abs(next-footFocus)<.025)return
  const transition=next>footFocus?.085:.76
  footFocus=next
  music.gain.setTargetAtTime(1-.49*next,ctx.currentTime,transition)
  weather.gain.setTargetAtTime(rainLevel(),ctx.currentTime,transition)
}
export function mixHousehold(signals,zone){
  if(!signals){followFootsteps(0);return household?.clear()}
  if(sheltered!==(zone==='hall')){
    sheltered=zone==='hall'
    if(weather)weather.gain.setTargetAtTime(rainLevel(),ctx.currentTime,.32)
  }
  if(!household)return
  if(muted||document.hidden||ctx.state!=='running'){household.clear();followFootsteps(0)}
  else followFootsteps(household.update(signals))
}
// Route only the game mix. Never request a microphone or system capture.
export function gameAudioTrack(){
  if(!unlockAudio()||!ctx.createMediaStreamDestination)return
  const destination=ctx.createMediaStreamDestination()
  output.connect(destination)
  return {track:destination.stream.getAudioTracks()[0],detach:()=>output.disconnect(destination)}
}
export function unlockAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume()
    return ctx
  }
  if (!window.AudioContext) return
  prepareAudio()
  if(!pendingDevice)return
  ctx=pendingDevice
  pendingDevice=null
  if(ctx.state==='suspended')ctx.resume()
  output = ctx.createGain()
  output.gain.value = muted?0:.65
  output.connect(ctx.destination)
  household=householdAudio(ctx,output)
  music=ctx.createGain()
  music.connect(output)
  weather=ctx.createGain()
  weather.gain.value=rainLevel()
  weather.connect(output)
  white = ctx.createBuffer(2,ctx.sampleRate*8,ctx.sampleRate)
  for(let i=0;i<2;i++){
    const channel = white.getChannelData(i)
    for(let n=0;n<channel.length;n++) channel[n]=2*Math.random()-1
  }
  noise(1100,.17)
  noise(4500,.025,0,0,'highpass')
  noise(270,.22)
  for (const hz of [55,55.2,82.4,110.12,164.9]) tone(hz,hz,.022,0,0,'sine',.006,music)
  setInterval(() => {
    if (document.hidden) return
    const f = [220,329.6,246.94,146.83,164.81][Math.floor(Math.random()*5)]
    tone(f,f*.995,.024,7,0,'sine',1.35,music)
    tone(f*1.5,f*1.499,.009,7,.3,'sine',1,music)
  },5400)
  setInterval(() => {
    if(document.hidden)return
    if(room==='hearth'&&Math.random()<.29)noise(2400,.09,.063,0,'highpass')
    if(room==='washroom'&&Math.random()<.075)tone(840,1420,.052,.093,0)
    if(room==='dining'&&Math.random()<.025)tone(1520,1480,.018,.36,0)
    if(room==='grainStore'&&Math.random()<.026)noise(133,.21,.68)
    if (Math.random() < .32*rainfall)
      noise(3200+Math.random()*4800,.025,.09,0,'bandpass')
  },135)
  return ctx
}

document.addEventListener('visibilitychange', () => {
  if (!ctx) return
  if (document.hidden){household.clear();ctx.suspend()}
  else ctx.resume()
})

export function fx(id) {
  if(!ctx || muted) return
  switch(id) {
    case 'gig-entry':case 'stick-entry':{
      const strength=id==='gig-entry'?1:.62
      noise(540,.64*strength,.24)
      noise(3050,.32*strength,.44,.02,'bandpass',.028)
      for(let n=0;n<7;n++){
        const hz=440+Math.random()*730
        tone(hz,hz*1.93,.026*strength,.067,.055+n*.054)
      }
      break
    }
    case 'soil-till':
      noise(402,.61,.29);noise(1380,.33,.21,.02,'bandpass')
      tone(128,56,.09,.16,0,'triangle')
      for(let i=0;i<6;i++)noise(640+270*i,.13,.075,.08+.042*i,'bandpass')
      break
    case 'soil-water':
      noise(2850,.11,.65,0,'bandpass',.055)
      for(let i=0;i<9;i++)tone(540+i%4*186,900+i%5*201,.019,.099,.041*i)
      break
    case 'soil-cover':noise(920,.29,.47,0,'bandpass',.082);noise(432,.17,.23,.11);break
    case 'soil-seed':noise(1980,.055,.06,0,'bandpass');break
    case 'soil-weed':case 'soil-harvest':
      noise(2700,.19,.2,0,'bandpass');noise(750,.24,.19,.08);tone(196,122,.044,.13,.05)
      break
    case 'soil-pest':case 'soil-leaf':
      noise(3200,.11,.29,0,'bandpass',.033);noise(2200,.09,.24,.08,'bandpass')
      break
    case 'soil-jar':tone(1290,1283,.055,.38);tone(2200,2193,.022,.26,.043);break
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
