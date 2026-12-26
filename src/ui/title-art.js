import {msg,currentDescriptor} from '../languages.js'

export function wordmark(){
  const symbol=currentDescriptor().wordmark==='symbol'
  const mark='<img src="/symbiosis-title.svg" alt="">'
  const letters=symbol?'<span lang="en">Symbiosis</span>':'<span>'+msg('front.name')+'</span>'
  return '<h1 aria-label="'+msg('front.name')+'">'+(symbol?mark+letters:letters+mark)+'</h1>'
}

// Keep a single context across all pages. Resource loading must never
// trap input or delay a player who has already chosen to enter.
export function titleArt(cover,ids){
  const canvas=document.createElement('canvas')
  canvas.className='keepsakes'
  canvas.setAttribute('aria-hidden','true')
  cover.append(canvas)
  let selection='',destroyed=false,stage,create
  // Keep the matching first frame visible until the GPU has drawn a frame.
  const lost=()=>cover.classList.remove('hasProps')
  canvas.addEventListener('webglcontextlost',lost)
  import('../render/title-keepsakes.js').then(({createKeepsakes})=>{
    create=createKeepsakes
    select(selection)
  }).catch(error=>console.warn('Title props unavailable',error))
  function select(id){
    selection=ids.includes(id)?id:''
    if(selection&&!stage&&create&&!destroyed){
      try{stage=create(canvas,ids,()=>cover.classList.add('hasProps'))}
      catch(error){console.warn('Title props unavailable',error)}
      create=null
    }
    stage?.select(selection)
  }
  function dispose(){
    destroyed=true
    canvas.removeEventListener('webglcontextlost',lost)
    stage?.dispose()
  }
  function point(e,button){
    if(!selection||!button||!stage)return
    const bounds=button.getBoundingClientRect()
    stage.tilt((e.clientX-bounds.left)/bounds.width-.5,(e.clientY-bounds.top)/bounds.height-.5)
  }
  return {select,dispose,point,press:held=>stage?.hold(held)}
}
