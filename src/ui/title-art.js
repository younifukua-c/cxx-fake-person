import {msg,currentDescriptor} from '../languages.js'
import {hudRenderer,releaseHud} from '../render/hud-renderer.js'

export function wordmark(){
  const symbol=currentDescriptor().wordmark==='symbol'
  const mark='<img src="/symbiosis-title.svg" alt="">'
  const letters=symbol?'<span lang="en">Symbiosis</span>':'<span>'+msg('front.name')+'</span>'
  return '<h1 aria-label="'+msg('front.name')+'">'+(symbol?mark+letters:letters+mark)+'</h1>'
}

// Keep a single context across all pages. Resource loading must never
// trap input or delay a player who has already chosen to enter.
export function titleArt(cover,ids){
  let canvas=document.createElement('canvas')
  canvas.className='keepsakes'
  canvas.setAttribute('aria-hidden','true')
  cover.append(canvas)
  let selection='',destroyed=false,stage,create
  // Open the shared title/camera context during boot, before the first
  // interactive frame. Defer building the props until the module arrives.
  let renderer
  try{
    renderer=hudRenderer(canvas)
    canvas=renderer.domElement
  }catch(error){console.warn('Title graphics unavailable',error)}
  // Keep the matching first frame visible until the GPU has drawn a frame.
  const lost=()=>cover.classList.remove('hasProps')
  canvas.addEventListener('webglcontextlost',lost)
  if(renderer)import('../render/title-keepsakes.js').then(({createKeepsakes})=>{
    if(destroyed)return
    create=createKeepsakes
    select(selection)
  }).catch(error=>console.warn('Title props unavailable',error))
  function select(id){
    selection=ids.includes(id)?id:''
    if(selection&&!stage&&create&&!destroyed){
      try{stage=create(renderer,ids,()=>cover.classList.add('hasProps'))}
      catch(error){console.warn('Title props unavailable',error)}
      create=null
    }
    stage?.select(selection)
  }
  function dispose(){
    destroyed=true
    canvas.removeEventListener('webglcontextlost',lost)
    if(stage)stage.dispose()
    else if(renderer)releaseHud(renderer)
  }
  function point(x,y){
    if(selection)stage?.tilt(x,y)
  }
  return {select,dispose,point,press:held=>stage?.hold(held)}
}
