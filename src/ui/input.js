import {W,H} from '../render/lens.js'
import {unlockAudio} from '../ambience.js'

const shortcuts={Escape:'escape',KeyF:'orbit',KeyV:'style',KeyR:'reset-camera',KeyE:'observe',KeyT:'talk',KeyQ:'decide',
  KeyA:'left',KeyD:'right',KeyW:'up',KeyS:'down',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',Space:'pause'}

// The active lens identifies a view. A gesture that spans a cut must not click through.
export function bindInput(stage,{active,paused,act,hover,point,moveCamera,identify}){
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
    unlockAudio()
    if(e.code==='KeyC'&&!paused()){identify(true);return}
    const command=shortcuts[e.code]
    if(command){e.preventDefault();act(command)}
  })
  document.addEventListener('keyup',e=>{if(e.code==='KeyC')identify(false)})
  window.addEventListener('blur',()=>identify(false))
  document.addEventListener('visibilitychange',()=>{if(document.hidden){identify(false);act('pause')}})
  stage.oncontextmenu=e=>e.preventDefault()
  stage.ondblclick=()=>act('reset-camera')
  stage.onwheel=e=>{
    e.preventDefault()
    if(paused())return
    const [u,v]=coords(e)
    active().zoom(Math.exp(-e.deltaY*(e.deltaMode===1?.034:.00196)),u,v)
    moveCamera(u,v)
  }
  stage.onpointerdown=e=>{
    if(paused())return
    if(e.button===2&&!active().rotate){act('observe');return}
    const [u,v]=coords(e)
    const lens=active()
    drag={pan:e.shiftKey||e.button===2,u,v,x:u,y:v,moved:false,scale:lens.frame().scale,lens}
    stage.setPointerCapture(e.pointerId)
  }
  stage.onpointermove=e=>{
    if(paused())return
    const [u,v]=coords(e)
    if(!drag){stage.style.cursor=hover(u,v);return}
    if(drag.lens!==active())return
    if(Math.hypot(u-drag.u,v-drag.v)>6)drag.moved=true
    if(drag.moved){
      if(drag.lens.rotate&&!drag.pan)drag.lens.rotate(u-drag.x,v-drag.y)
      else drag.lens.pan(u-drag.x,v-drag.y)
      drag.x=u;drag.y=v
      moveCamera()
      stage.style.cursor='grabbing'
    }
  }
  stage.onlostpointercapture=()=>{drag=null}
  stage.onpointerup=e=>{
    if(!drag||paused()||drag.lens!==active())return
    const [u,v]=coords(e),dx=u-drag.u,dy=v-drag.v
    const {moved,scale}=drag
    drag=null
    stage.style.cursor=hover(u,v)
    if(!moved){if(e.button===0)point(u,v);return}
    if(!active().rotate&&scale===1&&Math.hypot(dx,dy)>60){
      act(Math.abs(dx)>Math.abs(dy)?dx>0?'left':'right':dy>0?'up':'down')
    }
  }
  return ()=>!!drag
}
