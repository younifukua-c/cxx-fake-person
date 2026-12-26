import {W,H} from '../render/lens.js'
import {unlockAudio} from '../ambience.js'

const shortcuts={Escape:'escape',KeyP:'life-nature',KeyV:'style',KeyR:'reset-camera',KeyK:'river-trail',KeyE:'observe',KeyT:'talk',KeyQ:'decide',
  KeyA:'left',KeyD:'right',KeyW:'up',KeyS:'down',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',Space:'pause'}

// The active lens identifies a view. A gesture that spans a cut must not click through.
export function bindInput(stage,{active,paused,act,hover,point,moveCamera,identify,working,swing,aim,release}){
  let drag=null
  function coords(e){
    const r=stage.getBoundingClientRect()
    return [(e.clientX-r.left)*W/r.width,(e.clientY-r.top)*H/r.height]
  }
  document.addEventListener('click',e=>{
    const button=e.target.closest('button')
    if(!button)return
    const {speed,item,do:id}=button.dataset
    if(speed)act('speed',Number(speed))
    else if(item)act('item',item)
    else if(id)act(id)
  })
  document.addEventListener('pointerdown',()=>unlockAudio(),{capture:true})
  document.addEventListener('keydown',e=>{
    if(e.repeat||e.ctrlKey||e.metaKey||e.altKey)return
    if(e.isComposing||e.target.matches?.('input,select,textarea')&&e.code!=='Escape')return
    unlockAudio()
    if(e.code==='KeyC'&&!paused()){identify(true);return}
    const command=e.code==='Home'?'homestead':shortcuts[e.code]
    if(command){e.preventDefault();act(command)}
  })
  document.addEventListener('keyup',e=>{if(e.code==='KeyC')identify(false)})
  window.addEventListener('blur',()=>identify(false))
  document.addEventListener('visibilitychange',()=>{if(document.hidden){identify(false);act('pause')}})
  stage.oncontextmenu=e=>e.preventDefault()
  // Start walking immediately. Upgrade that same route on the second tap,
  // even if the moving camera has shifted the ground underneath the cursor.
  let lastTap=null,ran=false
  stage.onmousedown=e=>{if(drag&&e.button===0)drag.second=e.detail===2}
  stage.ondblclick=()=>{
    if(!ran&&!paused()&&!active().frame().hall)act('reset-camera')
  }
  stage.onwheel=e=>{
    e.preventDefault()
    lastTap=null
    if(paused())return
    const [u,v]=coords(e)
    active().zoom(Math.exp(-e.deltaY*(e.deltaMode===1?.034:.00196)),u,v)
    moveCamera(u,v)
  }
  stage.onpointerdown=e=>{
    if(paused())return
    if(e.button===2&&working?.()){act('escape');return}
    if(e.button===2&&!active().rotate){act('observe');return}
    const [u,v]=coords(e)
    const lens=active()
    drag={work:e.button===0&&working?.(),pan:e.shiftKey||e.button===2,u,v,x:u,y:v,moved:false,lens}
    if(drag.work)aim?.(lens.point(u,v),true)
    stage.setPointerCapture(e.pointerId)
  }
  stage.onpointermove=e=>{
    if(paused())return
    const [u,v]=coords(e)
    if(!drag){
      if(working?.()){aim?.(active().point(u,v));stage.style.cursor='crosshair'}
      else stage.style.cursor=hover(u,v)
      return
    }
    if(drag.work&&drag.lens===active())aim?.(drag.lens.point(u,v))
    if(drag.lens!==active()||drag.work)return
    if(Math.hypot(u-drag.u,v-drag.v)>6)drag.moved=true
    if(drag.moved){
      if(drag.lens.rotate&&!drag.pan)drag.lens.rotate(u-drag.x,v-drag.y)
      else drag.lens.pan(u-drag.x,v-drag.y)
      drag.x=u;drag.y=v
      moveCamera()
      stage.style.cursor='grabbing'
    }
  }
  stage.onlostpointercapture=()=>{if(drag?.work)release?.();drag=null}
  stage.onpointerup=e=>{
    if(!drag||paused()||drag.lens!==active()||e.button!==0&&drag.work)return
    const [u,v]=coords(e)
    const {moved,work,u:x,v:y,lens,second,pan}=drag
    drag=null
    const first=lastTap
    lastTap=null
    ran=false
    if(work){swing(lens.point(x,y),lens.point(u,v));return}
    stage.style.cursor=hover(u,v)
    if(moved||e.button!==0)return
    if(!pan&&first?.lens===lens&&(second||e.timeStamp-first.time<350)&&
      Math.hypot(e.clientX-first.x,e.clientY-first.y)<9){
      ran=true
      first.sprint()
      return
    }
    const sprint=point(u,v)
    if(!pan&&sprint)lastTap={x:e.clientX,y:e.clientY,time:e.timeStamp,lens,sprint}
  }
  return ()=>!!drag
}
