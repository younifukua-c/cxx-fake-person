// Mono foley is spatialised once, from the same listening sample as the mark.
// wait is the gap AFTER a take. No timer can bring back a finished action.
const takes={
  bell:{file:'gate',gain:.97,wait:6.8},
  flush:{file:'flush',gain:.64},
  cut:{file:'chop',gain:1.05,wait:.3},
  stir:{file:'stir',gain:1.02,wait:.36},
  dishes:{file:'china',gain:.98,wait:.36},
  serve:{file:'china',gain:1.08,wait:1},
  eat:{file:'china',gain:.42,wait:2.3},
  clean:{file:'polish',gain:.84,wait:.62},
  rummage:{file:'polish',gain:.55,wait:.25},
  tap:{file:'tap',gain:.41,wait:0},
  hood:{gain:.29,loop:true,wait:0},
  steps:{gain:.86},
  run:{gain:.81}
}

// A mono air stream in the duct, modulated by the passing blades. Build
// it on first use and let one motor coast between speeds without restarting.
function fanAir(ctx){
  const buffer=ctx.createBuffer(1,3*ctx.sampleRate,ctx.sampleRate)
  const data=buffer.getChannelData(0)
  const phase=2*Math.PI/ctx.sampleRate
  let turbulence=0
  for(let i=0;i<data.length;i++){
    const t=i*phase
    const air=(2*Math.random()-1)*(.86+.12*Math.sin(t*94+.4*Math.sin(t*16)))
    turbulence+=.075*(air-turbulence)
    data[i]=air*.5+turbulence*1.32
  }
  return buffer
}

// Weight belongs to a particular landing, while distance and transmission
// can still change during the decay of its sound.
export function stepMix({pressure,proximity,level,foot,type,muffled,own}){
  return {
    gain:takes[type].gain*level**.88*(muffled?.67:1)*(own?.72:1),
    cutoff:(muffled?620:930)+(muffled?2000:12600)*proximity**1.45,
    bass:(pressure-.5)*10,
    rate:1.13-.26*pressure+(foot?.019:-.019)+(type==='run'?.055:0),
    focus:Math.min(1,level*2.35)*(own?.27:1)*(muffled?.58:1)
  }
}

export function householdAudio(ctx,output){
  const clips=new Map(),playing=new Map(),struck=new WeakSet()
  let air
  function clip(file){
    if(!clips.has(file)){
      const entry={}
      clips.set(file,entry)
      fetch('/sound/'+file+'.mp3').then(r=>{
        if(!r.ok)throw Error(r.status)
        return r.arrayBuffer()
      }).then(data=>ctx.decodeAudioData(data)).then(buffer=>{entry.buffer=buffer})
        .catch(()=>{entry.failed=ctx.currentTime})
    }
    const hit=clips.get(file)
    if(ctx.currentTime-hit.failed>30)clips.delete(file)
    return hit.buffer
  }
  // Warm both shoes on the first user gesture, before the first contact.
  clip('heel')
  clip('toe')
  function stop(key,voice){
    playing.delete(key)
    if(!voice.source)return
    const now=ctx.currentTime
    voice.level.gain.setTargetAtTime(0,now,.018)
    voice.source.stop(now+.09)
  }
  function clear(){
    for(const [key,voice] of playing)stop(key,voice)
  }
  function update(signals){
    const now=ctx.currentTime
    let focus=0
    for(const [key,voice] of playing){
      if(!signals.some(s=>s.key===key&&s.type===voice.type))stop(key,voice)
    }
    for(const signal of signals){
      const {type,key,muffled,pan,level,foot}=signal
      const take=takes[type]
      // A flush or a single foot strike cannot start again after a pause,
      // a change of hearing range, or leaving and re-entering the room.
      if(!take||take.wait==null&&!playing.has(key)&&struck.has(key))continue
      const buffer=take.loop?(air??=fanAir(ctx)):clip(take.file||(foot?'heel':'toe'))
      if(!buffer)continue
      let voice=playing.get(key)
      if(!voice){
        // Late decoding should not play the previous step under the next foot.
        if(foot!=null&&signal.age>.14)continue
        voice={type,next:0,source:null}
        playing.set(key,voice)
      }
      const step=foot!=null?stepMix(signal):null
      const gain=step?.gain??take.gain*Math.sqrt(level)*(muffled?.78:1)
      const fast=signal.speed===2
      const rate=fast?1.22:.78
      const cutoff=take.loop?(muffled?360:470+(fast?1240:510)*signal.proximity):
        step?.cutoff??(muffled?2550:15500)
      if(step&&signal.age<.32)focus=Math.max(focus,step.focus)
      // Only the disposable frame sample gets the playhead. A resting tool
      // stays still between takes, even if the game is sped up.
      if(!step)signal.playhead=voice.source?now-voice.started:-1
      if(voice.source){
        if(now-voice.last<.055)continue
        voice.last=now
        if(take.loop&&voice.speed!==signal.speed){
          voice.speed=signal.speed
          voice.source.playbackRate.setTargetAtTime(rate,now,.28)
        }
        voice.stereo.pan.setTargetAtTime(pan,now,.06)
        voice.filter.frequency.setTargetAtTime(cutoff,now,.08)
        voice.level.gain.setTargetAtTime(gain,now,.06)
      }else if(now>=voice.next){
        const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter()
        const stereo=ctx.createStereoPanner(),volume=ctx.createGain()
        source.buffer=buffer
        filter.frequency.value=cutoff
        stereo.pan.value=pan
        volume.gain.value=gain
        let shelf
        if(take.loop){
          voice.speed=signal.speed
          source.loop=true
          source.playbackRate.value=.48
          source.playbackRate.setTargetAtTime(rate,now,.28)
          volume.gain.value=0
          volume.gain.setTargetAtTime(gain,now,.13)
        }
        if(step){
          source.playbackRate.value=step.rate
          shelf=ctx.createBiquadFilter()
          shelf.type='lowshelf'
          shelf.frequency.value=225
          shelf.gain.value=step.bass
          source.connect(shelf).connect(filter)
        }else source.connect(filter)
        filter.connect(stereo).connect(volume).connect(output)
        Object.assign(voice,{source,stereo,filter,level:volume,last:now,started:now})
        if(!step)signal.playhead=0
        voice.next=take.wait==null?Infinity:now+buffer.duration+take.wait
        source.onended=()=>{
          source.disconnect();shelf?.disconnect();filter.disconnect();stereo.disconnect();volume.disconnect()
          voice.source=null
        }
        if(take.wait==null)struck.add(key)
        source.start()
      }
    }
    return focus
  }
  return {update,clear}
}
