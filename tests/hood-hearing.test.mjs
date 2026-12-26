import test from 'node:test'
import assert from 'node:assert/strict'
import {listening} from '../src/core/hearing.js'
import {kitchenStations} from '../src/core/kitchen-layout.js'
import {setHood} from '../src/core/range-hood.js'
import {householdAudio} from '../src/household-audio.js'

const [x,y]=kitchenStations.hood.at
function kitchen(){
  const life={plan:{},cues:[]},ear={id:'ear',x,y,heading:0,zone:'hall',nature:{hearing:50}}
  const field=listening(life)
  const hear=(point={})=>field.collect({life},{...ear,...point},[],0)
  const press=key=>assert.equal(setHood(life,ear,key),undefined)
  return {life,ear,hear,press}
}

test('烟机独立于照明、厨师和镜头，远近、方向及档位共同决定音量',()=>{
  const {life,hear,press}=kitchen()
  assert.deepEqual(hear(),[])
  press('light')
  assert.deepEqual(hear(),[])
  press('low')
  const [low]=hear()
  assert.equal(low.recognised,'hood')
  press('high')
  const [high]=hear(),[far]=hear({x:x+420}),[privateEar]=hear({private:true})
  assert.equal(high.key,low.key)
  assert.ok(high.level>low.level&&high.level>far.level)
  assert.ok(privateEar.muffled&&privateEar.level<high.level)
  assert.ok(far.pan<0&&hear({x:x-420})[0].pan>0)
  assert.deepEqual(hear({x:x+3000}),[])
  const restored=structuredClone(life)
  assert.equal(listening(restored).collect({life:restored},{x,y,zone:'hall'},[],0)[0].speed,2)
  press('off')
  assert.deepEqual(hear(),[])
  assert.deepEqual(life.cues,[])
})

// Inspect only the Web Audio graph. No audio device, network or playback.
function mixer(t){
  const fetch=globalThis.fetch
  t.after(()=>{globalThis.fetch=fetch})
  const downloads=[],sources=[]
  globalThis.fetch=async url=>{downloads.push(url);return {ok:false}}
  const node=()=>({connect(next){this.next=next;return next},disconnect(){this.next=null}})
  const param=()=>({setTargetAtTime(value){this.value=value}})
  const ctx={
    currentTime:0,sampleRate:16000,
    createBuffer(channels,n){
      assert.equal(channels,1)
      const samples=new Float32Array(n)
      return {getChannelData:()=>samples}
    },
    createBufferSource(){
      const source={...node(),playbackRate:param(),start(){this.started=true},stop(){this.stopped=true}}
      sources.push(source)
      return source
    },
    createBiquadFilter:()=>({...node(),frequency:param()}),
    createStereoPanner:()=>({...node(),pan:param()}),
    createGain:()=>({...node(),gain:param()})
  }
  const mix=householdAudio(ctx,node())
  const update=signals=>{ctx.currentTime+=.1;mix.update(signals)}
  return {sources,update,downloads,clear:mix.clear}
}

test('烟机换档不中断，暂停和离开听距清理声源，恢复不重复造风噪',t=>{
  const {press,hear}=kitchen()
  const {sources,update,downloads,clear}=mixer(t)
  press('low')
  update(hear())
  const [source]=sources,filter=source.next,stereo=filter.next,level=stereo.next
  const rate=source.playbackRate.value,quiet=level.gain.value
  assert.ok(source.started&&source.loop&&quiet>0)
  assert.ok(source.buffer.getChannelData(0).some(v=>v!==0))
  press('high')
  update(hear())
  const close=filter.frequency.value
  assert.equal(sources.length,1)
  assert.ok(source.playbackRate.value>rate&&level.gain.value>quiet)
  update(hear({x:x+550}))
  assert.ok(stereo.pan.value<0&&filter.frequency.value<close)
  clear()
  assert.ok(source.stopped)
  assert.equal(level.gain.value,0)
  update(hear())
  source.onended()
  assert.equal(source.next,null)
  assert.equal(sources[1].buffer,source.buffer)
  update(hear({x:x+2000}))
  assert.ok(sources[1].stopped)
  update(hear())
  press('off')
  update(hear())
  assert.ok(sources[2].stopped)
  assert.deepEqual(downloads,['/sound/heel.mp3','/sound/toe.mp3'])
})

test('烟机在视野里时不叠加风扇提示，转身或移开镜头出现声标，停机消失',async t=>{
  const {life,ear,press}=kitchen(),marks=new Set()
  const original={document:globalThis.document,window:globalThis.window}
  t.after(()=>Object.assign(globalThis,original))
  globalThis.document={addEventListener(){},createElement:tag=>({
    tagName:tag.toUpperCase(),dataset:{},style:{setProperty(){}},setAttribute(){},remove(){marks.delete(this)}
  })}
  globalThis.window={innerWidth:1672}
  const {soundField}=await import('../src/ui/hearing.js')
  const track=soundField({replaceChildren(){},append:el=>marks.add(el)},{life},{player:{person:ear},all:[]})
  const frame={x:0,y:150,scale:1}
  press('low')
  track.update(frame,1)
  assert.equal(marks.size,0)
  ear.x=x+350
  track.update(frame,2)
  assert.equal(marks.size,1)
  const [icon]=marks
  assert.equal(icon.dataset.sound,'hood')
  assert.match(icon.innerHTML,/class="tool"/)
  ear.heading=Math.PI
  track.update(frame,3)
  assert.equal(marks.size,0)
  track.update({...frame,y:-300},4)
  assert.equal([...marks][0].dataset.edge,'top')
  assert.equal(setHood(life,ear,'off'),'away')
  ear.x=x
  press('off')
  track.update(frame,5)
  assert.equal(marks.size,0)
})
