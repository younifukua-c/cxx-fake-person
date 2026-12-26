import {msg} from '../languages.js'
import {icon} from '../icons.js'
import {tasks} from '../core/actions.js'
import {feet} from '../core/room.js'
import {television} from '../core/estate-layout.js'
import {height} from '../core/gait.js'
import {W,H,clamp} from '../render/lens.js'
import {portraitRow} from '../render/woodcut-portrait.js'
import {displayName} from './dialogue.js'
import {$,btn,handoff} from './controls.js'

const subjects={}
let identifying=false

export function identify(held){
  identifying=held&&document.body.dataset.view==='room'
  if(!identifying)$('#residents').classList.remove('identifying')
}

// Stack only colliding badges, in scene units, without moving hit boxes.
function badge(el,p,left,top,occupied){
  const row=portraitRow(p.profile.appearance.model)
  el.classList.toggle('portrait',row!=null)
  if(row!=null)el.style.setProperty('--face-y',row*100/3+'%')
  let lift=p.active?44:0
  while(occupied.some(([x,y])=>Math.abs(x-left)<128&&Math.abs(y-top+lift)<46))lift+=48
  occupied.push([left,top-lift])
  el.style.setProperty('--raise',lift/W*100+'cqw')
}
const icons=[
  ['phone','phone','switchboard',1263,552],['tv','screen','book.device.tv',...television.screen],['radio','radio','book.device.radio',1337,514],
  ['kitchen','stove','kitchen',649,193],['drawer','drawer','cabinet',1005,399],
  ['store','crate','supplyBox',357,712],['exit','key','latch',1370,626],
]

export function mountOverlay(slots){
  $('#brand b').textContent=msg('brand')
  $('#time').firstChild.textContent=msg('day')+' '
  for(const button of document.querySelectorAll('#verbs [data-do]'))button.lastChild.textContent=msg(button.dataset.do)
  $('[data-do="pause"]').setAttribute('aria-label',msg('pause'))
  for(const el of document.querySelectorAll('i[data-icon]'))el.innerHTML=icon(el.dataset.icon)
  $('#props').innerHTML=icons.map(([name,shape,text])=>`<button data-item="${name}" aria-label="${msg(text)}">${['tv','radio'].includes(name)?'<i></i>':icon(shape)}<span>${msg(text)}</span></button>`).join('')
  for(const id of slots){
    const el=document.createElement('button')
    el.dataset.person=id
    el.tabIndex=-1
    el.innerHTML='<span></span>'
    $('#residents').append(el);subjects[id]=el
  }
}

export function positions(frame,world,pointed,panel,elapsed){
  const {x,y,scale}=frame
  const showNames=identifying&&!panel
  const occupied=[]
  $('#residents').classList.toggle('identifying',showNames)
  for(const p of world.all){
    const el=subjects[p.id]
    el.hidden=!!p.absent||!!p.private||p.visibility<.42||
      (world.player.person.zone==='yard')!==['yard','outside'].includes(p.zone)
    if(el.hidden)continue
    el.style.left=(x+p.x*scale)/W*100+'%'
    el.style.top=(y+feet(p)*scale)/H*100+'%'
    el.style.width=82*scale/W*100+'%'
    el.style.height=height(p)*scale/H*100+'%'
    const selected=pointed===p.id
    const reason=p.reactionLabel||p.dailyLabel||(p.walking?msg('walking'):msg('action.'+p.task,tasks[p.task]))
    const name=displayName(p)
    if(showNames)badge(el,p,x+p.x*scale,y+(feet(p)-1.08*height(p))*scale,occupied)
    const title=showNames?name:p.id==='zhou'?msg('player'):name+' · '+reason
    if(el.firstChild.textContent!==title)el.firstChild.textContent=title
    el.classList.toggle('show',selected||!frame.hall&&p.id==='zhou'&&elapsed<5.5||!!p.reactionLabel&&!panel&&!p.focus)
  }
  const p=world.player.person
  const work=$('#work')
  if(p.active&&p.active.chore!=='spear'){
    if(!work.firstChild)work.innerHTML='<span></span>'
    const el=work.firstChild
    el.textContent=p.active.cupAction==='fill'?msg('cup.filling'):p.active.cupAction?msg('cup.'+p.active.cupAction):
      p.active.chore?msg('yard.'+p.active.chore):msg('action.'+p.active.task,tasks[p.active.task])
    el.style.left=(x+p.x*scale)/W*100+'%';el.style.top=(y+(p.y-226)*scale)/H*100+'%'
    el.style.setProperty('--done',100*p.phase/p.active.duration+'%')
  }else if(work.firstChild)work.innerHTML=''
}

export function alignToPerson(frame,p,hideStore){
  const {x,y,scale}=(p.zone==='hall'?frame.hall:frame.yard)??frame
  const verbs=$('#verbs')
  const u=(x+p.x*scale)/W*100
  const left=u>48
  const gap=clamp(80*scale/W*100,5,14)
  verbs.classList.toggle('atLeft',left)
  verbs.style.setProperty('--menu-x',(left?clamp(u-gap,36,96):clamp(u+gap,4,64))+'%')
  verbs.style.setProperty('--menu-y',clamp((y+(p.y-110)*scale)/H*100,32,68)+'%')
  if(frame.hall)return
  const hall=frame
  for(const [id,,,u,v] of icons){
    const el=$('[data-item="'+id+'"]')
    const px=(hall.x+u*scale)/W,py=(hall.y+v*scale)/H
    el.hidden=px<0||px>1||py<.14||py>.85||id==='store'&&hideStore
    el.style.left=px*100+'%';el.style.top=py*100+'%'
  }
}

export function describeView(view,rounds){
  identify(false)
  document.body.dataset.view=view
  const close=view==='close'
  $('#return').innerHTML=icon('back')+msg('returnHall')+' <kbd>Esc</kbd>'
  $('#help').innerHTML=close?msg('inspect.orbitHelp'):msg('roomHelp')
  $('#action').innerHTML=
    (close?btn('talk',icon('talk')+handoff(msg('talk'),'T'))+btn('actions',icon('hand')+msg('actions')):'')+btn('decide',icon('key')+handoff(rounds?(rounds.next?msg('rounds')+msg('scene.'+rounds.next.location,rounds.next.label):msg('finish')):msg('decide'),'Q'))
  $('#hud').textContent=''
}

export function markDestination(frame,[endX,dest]){
  const mark=$('#aim')
  mark.style.left=(frame.x+endX*frame.scale)/W*100+'%'
  mark.style.top=(frame.y+dest*frame.scale)/H*100+'%'
  mark.animate([{opacity:1,scale:.65},{opacity:0,scale:1.35}],520)
}

const openingMinute=20*60+47,secondsPerMinute=18
export function visitTime(time){
  const [hours,minutes]=time.split(':').map(Number)
  return (hours*60+minutes-openingMinute)*secondsPerMinute
}
export const sceneMinute=(clock,minute)=>minute??openingMinute+Math.floor(clock/secondsPerMinute)
export function updateTime(clock,state,minute){
  if(state.started&&!state.admitted){
    const left=Math.max(0,240-Math.floor(state.seconds))
    const timer=Math.floor(left/60)+':'+String(left%60).padStart(2,'0')
    $('#hud').textContent=(state.patience>6?msg('impatient'):'')+timer
  }
  const minutes=sceneMinute(clock,minute)
  $('time').textContent=String(Math.floor(minutes/60)%24).padStart(2,'0')+':'+String(Math.floor(minutes%60)).padStart(2,'0')
}
