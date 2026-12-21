let ctx, output, white, analyser, samples, muted = false
const voice = new Audio()
voice.volume = .88
voice.onplaying = () => document.body.classList.add('speaking')
voice.onpause = () => document.body.classList.remove('speaking')

export function voiceLevel() {
  if(!analyser || voice.paused || muted)return 0
  analyser.getFloatTimeDomainData(samples)
  let sum=0
  for(const s of samples)sum+=s*s
  return Math.min(1,Math.sqrt(sum/samples.length)*6)
}

export function speak(id,stutter=0) {
  voice.ontimeupdate=null
  voice.pause()
  if (!id || !ctx || muted) return
  voice.src = '/voice/' + id + '.mp3'
  if(stutter>0){
    // Replay a fraction of a syllable once, regardless of dubbing language.
    voice.ontimeupdate=()=>{
      if(voice.paused||voice.currentTime<.42)return
      voice.ontimeupdate=null
      voice.currentTime=Math.max(0,voice.currentTime-stutter)
    }
  }
  voice.play().catch(() => {})
}

export function toggleMute() {
  muted = !muted
  voice.muted = muted
  if (ctx) output.gain.setTargetAtTime(muted ? 0 : 0.65,ctx.currentTime,.03)
  return muted
}

function envelope(source, strength, time, duration, attack) {
  const level = ctx.createGain()
  source.connect(level).connect(output)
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

export function unlockAudio(first) {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume()
    return
  }
  if (!window.AudioContext) return
  ctx = new AudioContext()
  analyser=ctx.createAnalyser()
  samples=new Float32Array(analyser.fftSize)
  ctx.createMediaElementSource(voice).connect(analyser).connect(ctx.destination)
  output = ctx.createGain()
  output.gain.value = .65
  output.connect(ctx.destination)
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
    if (!document.hidden && Math.random() < .32)
      noise(3200+Math.random()*4800,.025,.09,0,'bandpass')
  },135)
  if (first) speak(first)
}

document.addEventListener('visibilitychange', () => {
  if (!ctx) return
  if (document.hidden) { ctx.suspend(); voice.pause() }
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
