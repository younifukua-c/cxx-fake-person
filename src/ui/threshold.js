import {$} from './controls.js'
import {msg} from '../languages.js'
import {loadingScene} from './loading-scene.js'

// At UHD sizes the rain and lamp halos share the existing particle canvas.
// Keep the large text and the interactive models on their own native layers.
function hallLight(ctx,t){
  ctx.save()
  for(const [x,y,r,color] of [[1335,454,156,'#ffd68366'],[1559,445,195,'#ff9b3d52'],[424,396,126,'#ff963933']]){
    const lamp=ctx.createRadialGradient(x,y,0,x,y,r)
    lamp.addColorStop(0,color)
    lamp.addColorStop(1,'transparent')
    ctx.fillStyle=lamp
    ctx.globalAlpha=.58+.18*Math.sin(t*3+x)+.07*Math.sin(t*8)
    ctx.fillRect(x-r,y-r,r*2,r*2)
  }
  ctx.globalAlpha=.15
  ctx.strokeStyle='#b8d8f4'
  ctx.beginPath()
  for(let i=0;i<72;i++){
    const y=(i*71+t*(285+i%5*61))%186-25
    const x=748+i*121%960-y*.16
    if(y>36+(x-1200)*.13)continue
    ctx.moveTo(x,y)
    ctx.lineTo(x-3,y+11+i%9)
  }
  ctx.stroke()
  ctx.restore()
}

// Only the entrance illustration receives this light. It never moves the
// camera or takes a value from the daily simulation's random sequence.
function atmosphere(scene){
  const canvas=scene.querySelector('canvas'),ctx=canvas.getContext('2d')
  const reduced=matchMedia('(prefers-reduced-motion:reduce)')
  const large=matchMedia('(min-width:3000px)')
  const motes=Array.from({length:78},(_,i)=>[Math.sin(i*83),Math.sin(i*41),Math.cos(i*53)])
  let frame,last=-100
  function drift(now){
    frame=requestAnimationFrame(drift)
    if(now-last<45)return
    last=now
    ctx.clearRect(0,0,canvas.width,canvas.height)
    const t=.001*now
    if(large.matches)hallLight(ctx,t)
    for(const [x,y,z] of motes){
      const px=canvas.width*(.62+.33*x)+Math.sin(t*.3+z*21)*20
      const py=(canvas.height*(1+y)-(z+2)*5*t%canvas.height+canvas.height)%canvas.height
      ctx.beginPath()
      ctx.arc(px,py,.48+(1+x)*.6,0,Math.PI*2)
      ctx.fillStyle='rgba(255,220,156,'+(.2+.19*Math.sin(t+y*83))+')'
      ctx.fill()
    }
  }
  function motion(){
    cancelAnimationFrame(frame)
    ctx.clearRect(0,0,canvas.width,canvas.height)
    if(!document.hidden&&!reduced.matches&&!document.body.classList.contains('still'))frame=requestAnimationFrame(drift)
  }
  const observe=new MutationObserver(motion)
  observe.observe(document.body,{attributes:true,attributeFilter:['class']})
  reduced.addEventListener('change',motion)
  document.addEventListener('visibilitychange',motion)
  motion()
  return ()=>{
    observe.disconnect()
    reduced.removeEventListener('change',motion)
    document.removeEventListener('visibilitychange',motion)
    cancelAnimationFrame(frame)
  }
}

const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
export function threshold(){
  const scene=$('#opening'),cover=$('#cover')
  const stop=atmosphere(scene)
  let arrival
  // Title and collection own all focus until the house is actually visible.
  const hidden=[...$('#game').children].filter(node=>!node.inert&&![scene,cover,$('#album'),$('#toast')].includes(node))
  for(const node of hidden)node.inert=true
  const block=event=>{
    if(event.altKey||event.ctrlKey||event.metaKey||/^F\d+$/.test(event.key))return
    event.stopImmediatePropagation()
    if(event.type==='keydown')event.preventDefault()
  }
  function loading(newStory){
    document.body.dataset.view='loading'
    window.addEventListener('keydown',block,true)
    window.addEventListener('keyup',block,true)
    stop()
    scene.dataset.shot='arrive'
    arrival=loadingScene(scene,newStory)
    return arrival.progress
  }
  async function reveal(){
    const quick=document.body.classList.contains('still')||matchMedia('(prefers-reduced-motion:reduce)').matches
    arrival.progress('render')
    cover.hidden=true
    // Room shortcuts belong to the first playable frame, including during
    // its dissolve. The foreground still catches clicks until it disappears.
    for(const node of hidden)node.inert=false
    window.removeEventListener('keydown',block,true)
    window.removeEventListener('keyup',block,true)
    // Never expose the temporary silhouette from shader compilation.
    // Keep the clock stopped until the painted frame can accept input.
    if(!quick&&!document.hidden){
      await frame()
      await scene.animate([{opacity:1},{opacity:0}],{duration:440,easing:'ease-in-out'}).finished.catch(()=>{})
    }
    scene.hidden=true
    scene.replaceChildren()
    cover.replaceChildren()
  }
  function failure(error){
    arrival.stop()
    console.error(error)
    cover.hidden=true
    window.removeEventListener('keydown',block,true)
    window.removeEventListener('keyup',block,true)
    const status=scene.querySelector('.entryStatus')
    status.innerHTML='<p role="alert">'+msg('front.failure')+'</p><button>'+msg('front.retry')+'</button>'
    const retry=status.querySelector('button')
    retry.onclick=()=>location.reload()
    retry.focus()
    throw error
  }
  return {loading,reveal,failure}
}
