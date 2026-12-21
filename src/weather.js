import {fx} from './ambience.js'
const picture=document.querySelector('#backdrop')
const canvas=document.querySelector('#weather')
const ctx=canvas.getContext('2d')
let width, height, focus, scale, id, prev=0
const drops=Array.from({length:460},()=>({x:Math.random(),y:Math.random(),v:Math.random()*.9+.35}))
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n))

function place(){
  const w=Math.max(width,height*16/9), h=w*9/16
  const z=scale||1
  let x=(width-w)*.5, y=(height-h)*.14
  if (focus) {
    x=clamp(width*.5-focus[0]*w*z/100,width-w*z,0)
    y=clamp(height*.43-focus[1]*h*z/100,height-h*z,0)
  }
  picture.style.width=w+'px'
  picture.style.height=h+'px'
  picture.style.transform=`translate3d(${x}px,${y}px,0) scale(${z})`
}

export function setPicture(name,target,zoom){
  if(id!==name) {
    id=name
    picture.style.backgroundImage=`url('/art/${id}.webp')`
    picture.getAnimations().forEach(a=>a.cancel())
    picture.animate([{opacity:.18},{opacity:1}],{duration:250})
  }
  focus=target
  scale=zoom
  place()
}

function resize() {
  width=canvas.width=innerWidth
  height=canvas.height=innerHeight
  place()
}
window.addEventListener('resize',resize)
resize()

export function storm(){
  document.querySelector('#flash').animate([{opacity:.43},{opacity:0,offset:.16},{opacity:.17,offset:.24},{opacity:0}],650)
}

function draw(t) {
  requestAnimationFrame(draw)
  if(t-prev<32)return
  const dt=Math.min((t-prev)*.001,.06)
  prev=t
  ctx.clearRect(0,0,width,height)
  const desk=document.body.dataset.stage==='desk'
  if(!desk && !['field','door','dusk'].includes(document.body.dataset.stage))return
  const outside=desk && !focus && !id?.endsWith('action')
  for(const d of drops){
    d.y+=dt*d.v*1.23
    d.x-=dt*d.v*.049
    if(d.y>1.08 || d.x<-.01){d.x=Math.random();d.y=-Math.random()*.25}
    const x=d.x*width,y=d.y*height
    if(desk && (!outside || Math.abs(x-width/2)<height*(d.y<.34?.21:.44) || d.y>.84))continue
    const len=d.v*height*.024
    ctx.strokeStyle='rgba(196,226,245,'+(d.v*(desk?.19:.115))+')'
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-len*.075,y+len);ctx.stroke()
  }
}
requestAnimationFrame(draw)
setInterval(()=>{
  if (!document.hidden && ['desk','field'].includes(document.body.dataset.stage) && !document.querySelector('dialog').open) {
    storm()
    setTimeout(()=>fx('thunder'),1150)
  }
},29000)
