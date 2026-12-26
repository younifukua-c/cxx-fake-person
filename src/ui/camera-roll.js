import {captures,mediaPath,removeCapture} from './camera-media.js'
import {msg} from '../languages.js'
import {time} from './paper.js'
import {localized} from './localized-view.js'

export const camText=id=>msg('cam.'+id)
export const dayText=day=>camText('day').replace('{n}',day)
export const lengthText=ms=>[Math.floor(ms/60000),Math.floor(ms/1000)%60].map(n=>String(n).padStart(2,'0')).join(':')

export function cameraRoll(){
  const dialog=document.createElement('dialog')
  dialog.id='cameraRoll'
  dialog.innerHTML=`<div class="cardHeading"><strong></strong><span></span>
    <button value="back"></button></div>
    <div class="cardPreview"></div>
    <div class="cardActions"><button value="prev">‹</button>
    <b></b><button value="next">›</button>
    <div></div><a></a><button value="delete"></button></div>`
  document.querySelector('#game').append(dialog)
  const find=s=>dialog.querySelector(s)
  const preview=find('.cardPreview'),actions=find('.cardActions'),remove=find('[value=delete]')
  let list=[],index=0,loading=false,confirming=false
  function heading(item){
    find('.cardHeading span').textContent=item?dayText(item.day)+'　'+time(item.minute)+'　·　'+camText(item.view==='close'?'closeup':item.view):''
  }
  function message(id){
    preview.dataset.message=id
    preview.textContent=camText(id)
  }
  localized(dialog,()=>{
    // Leave the media element and its playback position intact.
    dialog.setAttribute('aria-label',camText('roll'))
    find('strong').textContent=camText('roll')
    for(const key of ['back','prev','next'])find('[value='+key+']').setAttribute('aria-label',camText(key))
    find('[value=back]').textContent=camText('back')+'　×'
    find('a').textContent=camText('save')+' ↓'
    remove.textContent=camText(confirming?'confirm':'delete')
    if(!dialog.open)return
    heading(list[index])
    const photo=preview.querySelector('img')
    if(photo)photo.alt=camText('photo')
    if(preview.dataset.message)message(preview.dataset.message)
  })
  function show(i){
    const item=list[i]
    index=i;confirming=false
    preview.replaceChildren()
    delete preview.dataset.message
    actions.hidden=!item
    heading(item)
    if(!item){message('empty');return}
    const movie=item.ext==='webm'
    const media=document.createElement(movie?'video':'img')
    if(movie){media.controls=true;media.playsInline=true;media.preload='auto'}
    else media.alt=camText('photo')
    media.onerror=()=>{if(preview.contains(media))message('error')}
    media.src=mediaPath(item.id)
    preview.append(media)
    find('b').textContent=(index+1)+' / '+list.length
    find('[value=prev]').disabled=!index
    find('[value=next]').disabled=index===list.length-1
    actions.querySelector('div').textContent=(movie?lengthText(item.duration)+'　·　':'')+item.width+' × '+item.height
    const download=find('a')
    download.href=media.src
    download.download='Pineveil-D'+item.day+'-'+time(item.minute).replace(':','')+'-'+item.id.slice(0,8)+'.'+item.ext
    remove.textContent=camText('delete')
  }
  async function open(){
    if(loading||dialog.open)return
    loading=true
    dialog.showModal()
    actions.hidden=true
    message('loading')
    heading()
    try{
      list=await captures()
      if(dialog.open)show(0)
    }catch{message('error')}
    finally{loading=false}
  }
  dialog.onclose=()=>{preview.replaceChildren();list=[]}
  dialog.onclick=async e=>{
    const key=e.target.closest('button')?.value
    if(key==='back'){dialog.close();return}
    if(loading||!list.length)return
    if(key==='next'||key==='prev')show(index+(key==='prev'?-1:1))
    if(key==='delete'){
      if(!confirming){confirming=true;remove.textContent=camText('confirm');return}
      const item=list[index]
      loading=true
      preview.replaceChildren()
      try{
        await removeCapture(item.id)
        list.splice(index,1)
        if(dialog.open)show(Math.max(0,Math.min(list.length-1,index)))
      }catch{message('error')}
      finally{loading=false}
    }
  }
  // The native dialog owns its keyboard. Do not let arrows orbit a subject
  // behind the preview, or let Escape both close a photo and leave the visit.
  window.addEventListener('keydown',e=>{
    if(!dialog.open)return
    e.stopImmediatePropagation()
    if(e.code==='Escape'){e.preventDefault();dialog.close()}
    else if(!loading&&list.length&&!e.target.matches('video')){
      if(e.code==='ArrowLeft'&&index>0)show(index-1)
      if(e.code==='ArrowRight'&&index<list.length-1)show(index+1)
    }
  },true)
  return {open,visible:()=>dialog.open}
}
