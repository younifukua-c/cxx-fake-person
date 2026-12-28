import {snapshot,film,canFilm} from './camera-media.js'
import {cameraFinder} from '../render/camera-finder.js'
import {camText as t,dayText,lengthText,cameraRoll} from './camera-roll.js'
import {time,toast} from './paper.js'
import {msg} from '../languages.js'
import {localized} from './localized-view.js'

const glyph={
  photo:'M2 7h5l2-3h6l2 3h5v13H2ZM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
  light:'M9 17c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9ZM9 20h6m-5 3h4M12 17v-5l-2-2m2 2 2-2',
  roll:'M3 4h18v16H3ZM3 17l6-6 4 4 3-3 5 5M17 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z',
  close:'M6 6l12 12M6 18 18 6',
  video:'M19 12a7 7 0 1 1-14 0 7 7 0 1 1 14 0'
}
const keys={open:'G',photo:'F',video:'X',light:'H'}
const button=id=>`<button data-cam="${id}">
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${glyph[id]}"/></svg><span></span></button>`

// The live screen is a view of the final game canvas. Its overlays, device
// controls and clock are never drawn back into the source being recorded.
export function handCamera(stage,occupied=()=>false){
  const root=document.createElement('section')
  root.id='fieldCamera'
  root.innerHTML=`<canvas class="casework" aria-hidden="true"></canvas>
    <button data-cam="open" aria-expanded="false"></button>
    <div class="camBack" hidden>
      <div class="camReadout"><span></span><b class="camClock"></b><i></i></div>
      <div class="camScreen"><canvas width="448" height="252"></canvas>
        <output hidden></output><div class="camAim"></div><div class="camLamp">LED</div><div class="camLed"></div>
      </div>
      ${['photo','video','light','roll','close'].map(button).join('')}
    </div>
    <button class="camMeter" data-cam="stop" hidden></button>`
  document.querySelector('#game').append(root)
  const roll=cameraRoll()
  const find=selector=>root.querySelector(selector)
  const back=find('.camBack'),meter=find('.camMeter'),screen=find('.camScreen')
  const digital=find('.camClock'),day=find('.camReadout span')
  const control=id=>find('[data-cam="'+id+'"]')
  const lcd=screen.querySelector('canvas').getContext('2d',{alpha:false})
  const finder=cameraFinder(stage)
  let open=false,lit=false,recording=null,saving=false,shooting=false
  let metadata,ready=false,model,rotation=0,raf,lastFrame=0

  const idle=[]
  function finish(){
    stop()
    if(recording||shooting)return new Promise(resolve=>idle.push(resolve))
  }
  function caption(id){
    const el=control(id)
    const label=t(id==='video'&&recording?'stop':id)
    el.setAttribute('aria-label',label)
    el.title=id==='open'&&root.hasAttribute('data-busy')?msg('cup.hands'):label+(keys[id]?'  ['+keys[id]+']':'')
    const span=el.querySelector('span')
    if(span)span.textContent=label
  }
  localized(root,()=>{
    root.setAttribute('aria-label',t('open'))
    screen.title=t('turn')
    for(const button of root.querySelectorAll('[data-cam]'))caption(button.dataset.cam)
    if(metadata)day.textContent=dayText(metadata.day)
    const output=find('output')
    if(!output.hidden&&output.dataset.notice)output.textContent=t(output.dataset.notice)
  })
  function updateButtons(){
    if(!recording&&!shooting)for(const resolve of idle.splice(0))resolve()
    model?.status(lit,!!recording,shooting)
    root.classList.toggle('lit',lit)
    root.classList.toggle('recording',!!recording)
    finder.sync(open,recording)
    control('light').setAttribute('aria-pressed',String(lit))
    control('video').setAttribute('aria-pressed',String(!!recording))
    caption('video')
    control('video').disabled=saving
    control('photo').disabled=shooting
    control('roll').disabled=!!recording||saving||shooting
    meter.hidden=!recording||open
    control('open').setAttribute('aria-expanded',String(open))
  }
  function reveal(value){
    hand=null
    back.classList.remove('turning')
    if(value&&!open&&stage.previousElementSibling?.classList.contains('estateSurface'))ready=false
    open=value
    root.classList.toggle('open',open)
    back.hidden=true
    control('open').hidden=open
    updateButtons()
    cancelAnimationFrame(raf)
    const start=performance.now(),from=rotation,to=Number(open)
    const animate=model&&!document.body.classList.contains('still')&&!matchMedia('(prefers-reduced-motion:reduce)').matches
    function move(now){
      const p=animate?Math.min(1,(now-start)/310):1
      rotation=from+(to-from)*p*p*(3-2*p)
      model?.(rotation)
      if(p<1)raf=requestAnimationFrame(move)
      else back.hidden=!open
    }
    move(start)
  }
  // Hold the display and drag to examine the lens or top deck. The buttons
  // return to the same projection when the spring-loaded view settles.
  let hand=null
  screen.onpointerdown=e=>{
    if(e.button||!model||back.classList.contains('turning')||hand)return
    hand={x:e.clientX,y:e.clientY,width:root.clientWidth,id:e.pointerId}
    screen.setPointerCapture(e.pointerId)
  }
  screen.onpointermove=e=>{
    if(hand?.id!==e.pointerId)return
    const yaw=(e.clientX-hand.x)/hand.width*5.5
    const pitch=Math.min(.78,Math.max(-.68,(e.clientY-hand.y)/hand.width*2.6))
    if(!hand.angle&&Math.abs(yaw)+Math.abs(pitch)<.055)return
    hand.angle={yaw,pitch}
    back.classList.add('turning')
    model(1,yaw,pitch)
  }
  screen.onlostpointercapture=e=>{
    if(hand?.id!==e.pointerId)return
    const angle=hand.angle
    hand=null
    if(!angle)return
    const start=performance.now()
    const animate=!document.body.classList.contains('still')&&!matchMedia('(prefers-reduced-motion:reduce)').matches
    const yaw=angle.yaw-Math.round(angle.yaw/(2*Math.PI))*2*Math.PI
    function settle(now){
      const t=animate?Math.max(0,1-(now-start)/190)**2:0
      model(1,yaw*t,angle.pitch*t)
      if(t>0)raf=requestAnimationFrame(settle)
      else back.classList.remove('turning')
    }
    settle(start)
  }
  let hideNotice
  function notice(id){
    if(!open){toast(t(id));return}
    const label=find('output')
    clearTimeout(hideNotice)
    label.dataset.notice=id
    label.hidden=false;label.textContent=t(id)
    hideNotice=setTimeout(()=>{label.hidden=true},1750)
  }
  import('../render/field-camera.js').then(({fieldCamera})=>{
    model=fieldCamera(find('.casework'))
    model.status(lit,!!recording,shooting)
    model(rotation)
    root.classList.add('modeled')
  }).catch(()=>{model=null})
  function stop(){
    if(!recording||saving)return
    saving=true
    recording.stop()
    updateButtons()
  }
  function done(ok){
    recording=null;saving=false
    updateButtons()
    notice(ok?'recorded':'error')
  }
  function fold(){
    if(open)reveal(false)
    if(lit){lit=false;updateButtons()}
  }
  function stow(){
    if(shooting||saving||recording)return false
    fold()
    return true
  }
  async function press(action){
    if(occupied()&&action!=='stop'&&action!=='close'&&!(action==='video'&&recording)){
      toast(msg('cup.hands'))
      return
    }
    if(action==='open'||action==='close'){reveal(!open);return}
    if(action==='stop'||action==='video'&&recording){stop();return}
    if(action==='light'){lit=!lit;updateButtons();return}
    if(action==='roll'){
      if(!recording&&!shooting&&!saving)roll.open()
      return
    }
    if(!ready||!metadata){toast(t('loading'));return}
    const meta={...metadata,width:stage.width,height:stage.height}
    if(action==='photo'&&!shooting){
      if(!finder.expose())return toast(t('loading'))
      shooting=true;updateButtons()
      screen.animate([{filter:'brightness(3.2)'},{filter:'brightness(1)'}],{duration:215})
      try{await snapshot(stage,meta);notice('saved')}
      catch{toast(t('error'))}
      finally{shooting=false;updateButtons()}
    }
    if(action==='video'&&!saving){
      if(!canFilm()){toast(t('unsupported'));return}
      if(!finder.expose())return toast(t('loading'))
      try{recording=film(stage,{...meta,light:lit},()=>done(true),()=>done(false));updateButtons()}
      catch{done(false)}
    }
  }
  root.addEventListener('click',e=>{
    const action=e.target.closest('button')?.dataset.cam
    if(action)press(action)
  })
  window.addEventListener('keydown',e=>{
    if(root.hidden||roll.visible()||e.repeat||e.isComposing||e.ctrlKey||e.altKey||e.metaKey||
      e.target.matches?.('input,textarea,select,[contenteditable=true]'))return
    const action={KeyG:'open',KeyF:'photo',KeyH:'light',KeyX:'video'}[e.code]
    if(!action||!open&&action!=='open'&&!(recording&&action==='video'))return
    e.preventDefault();e.stopImmediatePropagation()
    press(action)
  },true)
  function suspend(blocked,loading,ended){
    const busy=occupied()
    if(root.hasAttribute('data-busy')!==busy){
      root.toggleAttribute('data-busy',busy)
      caption('open')
      control('open').setAttribute('aria-disabled',String(busy))
    }
    if((busy||ended)&&recording)stop()
    if(busy)fold()
    if(root.hidden!==blocked)root.hidden=blocked
    if(blocked||loading){ready=false;finder.release()}
    recording?.pause(blocked||loading)
  }
  function frame(view,zone,n,minute){
    ready=true
    metadata={view,zone,day:n+Math.floor(minute/1440),minute:Math.floor(minute)%1440,light:lit}
    if(!open&&!recording)return
    finder.hold()
    const now=performance.now()
    if(now-lastFrame<75)return
    lastFrame=now
    if(recording){
      const stamp='REC '+lengthText(recording.elapsed())
      if(meter.textContent!==stamp){
        meter.textContent=stamp
        find('.camLed').textContent=stamp
      }
    }
    if(!open)return
    const clock=time(minute),date=dayText(metadata.day)
    if(digital.textContent!==clock)digital.textContent=clock
    if(day.textContent!==date)day.textContent=date
    const width=Math.min(1280,Math.max(448,Math.ceil(screen.clientWidth*devicePixelRatio/16)*16))
    if(lcd.canvas.width!==width){
      lcd.canvas.width=width
      lcd.canvas.height=width*9/16
    }
    finder.paint(lcd)
  }
  window.addEventListener('beforeunload',e=>{
    if(!recording&&!shooting&&!saving)return
    e.preventDefault();e.returnValue=true
  })
  window.addEventListener('pagehide',()=>{finder.release();stop()})
  updateButtons()
  return {frame,suspend,finish,stow,review:roll.visible,get lit(){return lit}}
}
