import {msg} from '../languages.js'
import {icon} from '../icons.js'

// Milestones are reported by the live loader. The glint can travel within
// a stage, but only a successful first paint can complete the track.
const phases=['cast','estate','materials','lights','render']
const stops=[.04,.27,.73,.92,1]
const timings=[3200,7600,3600,1700,180]
const tips=['walk','talk','look','bell']
const views=['porch','manor']
const tipTime=6100
const viewTime=5500
export function loadingScene(scene,newStory){
  const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches||document.body.classList.contains('still')
  const status=document.createElement('section')
  status.className='entryStatus'
  status.innerHTML='<div class="arrival"><img src="/symbiosis.svg" alt=""><span></span></div>'+
    '<div class="travelNote"><div>'+icon('book')+'<span></span></div><p></p></div>'+
    '<div class="travelLine"><i></i></div><p class="estateLoading" role="status"></p>'
  const find=selector=>status.querySelector(selector)
  find('.arrival span').textContent=msg('front.where')
  find('.travelNote span').textContent=msg('loading.tip')
  let note=find('.travelNote p')
  const label=find('.estateLoading'),bar=find('.travelLine i')
  const track=find('.travelLine')
  track.setAttribute('role','progressbar')
  track.setAttribute('aria-label',msg('front.name'))
  track.setAttribute('aria-valuemax',String(phases.length))
  let tip=newStory?0:2,shot=0,step=-1,picture,active=true
  note.textContent=msg('loading.'+tips[tip])
  scene.append(status)
  const changeNote=async()=>{
    if(!active||document.hidden)return
    // Don't fade the outgoing tip until the next one is ready to arrive.
    if(!reduced){
      const fade=note.animate([{opacity:1},{opacity:.24}],{duration:280,fill:'forwards',easing:'ease-in'})
      await fade.finished.catch(()=>{})
      if(!active){fade.cancel();return}
    }
    tip=(tip+1)%tips.length
    const next=note.cloneNode(false)
    next.textContent=msg('loading.'+tips[tip])
    note.replaceWith(next)
    note=next
  }
  // Keep just one additional image resident. Decode off the critical path,
  // and leave the hall visible if the next backdrop is unavailable.
  function changeShot(){
    if(!active||document.hidden)return
    if(picture){picture.classList.remove('lit');picture=null;return}
    const photo=new Image()
    photo.alt=''
    photo.className='arrivalView'
    photo.fetchPriority='low'
    photo.src='/art/'+views[shot++%views.length]+'.webp'
    picture=photo
    photo.decode().then(()=>{
      if(!active||picture!==photo)return
      scene.insertBefore(photo,scene.querySelector('.entryShade'))
      photo.addEventListener('transitionend',event=>{
        if(event.propertyName==='opacity'&&!photo.classList.contains('lit'))photo.remove()
      })
      requestAnimationFrame(()=>requestAnimationFrame(()=>{
        if(active&&picture===photo)photo.classList.add('lit')
        else photo.remove()
      }))
    }).catch(()=>{if(picture===photo)picture=null})
  }
  const cycle=setInterval(changeNote,tipTime)
  const landscape=reduced?null:setInterval(changeShot,viewTime)
  function stop(){
    active=false
    clearInterval(cycle)
    clearInterval(landscape)
  }
  function progress(id){
    const index=phases.indexOf(id)
    if(index<=step)return
    step=index
    label.textContent=msg(id==='render'?'front.render':'loading.'+id)
    track.setAttribute('aria-valuenow',String(index+1))
    track.setAttribute('aria-valuetext',label.textContent)
    const start=stops[index],limit=stops[index+1]??1
    const from=reduced?start:new DOMMatrixReadOnly(getComputedStyle(bar).transform).a
    bar.getAnimations().forEach(run=>run.cancel())
    bar.style.transform='scaleX('+start+')'
    if(!reduced){
      const finish=index===phases.length-1
      const frames=[{transform:'scaleX('+from+')'}, {transform:'scaleX('+start+')',offset:finish?1:.13}]
      if(!finish)frames.push({transform:'scaleX('+(limit-.015)+')'})
      bar.animate(frames,{duration:timings[index],easing:'cubic-bezier(.28,.52,.6,1)',fill:'forwards'})
    }
    if(id==='render')stop()
  }
  return {progress,stop}
}
