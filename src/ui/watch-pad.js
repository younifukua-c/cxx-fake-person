import {msg} from '../languages.js'

// The pad sits next to the live inset. It owns only its initiating pointer,
// even if a second finger lands or the first finger slides past the edge.
export function watchPad(guide,release){
  if(!guide)return
  const pad=document.createElement('div')
  pad.id='watchPad'
  pad.hidden=true
  pad.setAttribute('role','group')
  pad.setAttribute('aria-keyshortcuts','W A S D')
  pad.innerHTML=`<svg viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="50" cy="50" r="48" />
    <path d="M43 17L50 10L57 17 M83 43L90 50L83 57 M57 83L50 90L43 83 M17 57L10 50L17 43"/>
    <circle class="grip" cx="50" cy="50" r="15"/>
  </svg>`
  const grip=pad.querySelector('.grip')
  guide.append(pad)
  let pointer=null,axis=null,locale
  function neutral(){
    if(!axis)return
    axis=null
    grip.removeAttribute('transform')
    release()
  }
  function reset(){
    if(pointer===null)return
    const id=pointer
    pointer=null
    axis=null
    grip.removeAttribute('transform')
    if(pad.hasPointerCapture(id))pad.releasePointerCapture(id)
  }
  function move(e){
    if(pointer!==e.pointerId)return
    const rect=pad.getBoundingClientRect()
    const x=e.clientX-rect.left-rect.width/2,z=e.clientY-rect.top-rect.height/2
    const d=Math.hypot(x,z)
    if(d<rect.width*.11)return neutral()
    axis=[x/d,z/d]
    const scale=Math.min(29,d/rect.width*100)
    grip.setAttribute('transform','translate('+axis[0]*scale+' '+axis[1]*scale+')')
  }
  pad.onpointerdown=e=>{
    if(pointer!==null||e.button!==0||pad.hidden)return
    e.preventDefault()
    pointer=e.pointerId
    pad.setPointerCapture(pointer)
    move(e)
  }
  pad.onpointermove=move
  pad.onpointerup=pad.onpointercancel=pad.onlostpointercapture=e=>{
    if(e.pointerId!==pointer)return
    reset()
    release()
  }
  pad.oncontextmenu=e=>e.preventDefault()
  return {
    get visible(){return !guide.hidden||!pad.hidden},
    get active(){return !guide.hidden&&!pad.hidden},
    get axis(){return axis},
    contains:target=>pad.contains(target),
    reset,
    show(active){
      if(guide.hidden)active=false
      if(pad.hidden===active)pad.hidden=!active
      if(!active&&pointer!==null){reset();release()}
      if(active&&locale!==document.documentElement.lang){
        locale=document.documentElement.lang
        pad.setAttribute('aria-label',msg('walking'))
      }
    }
  }
}
