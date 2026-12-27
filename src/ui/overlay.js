import {msg} from '../languages.js'
import {planPoint} from '../core/plan-angle.js'
import {icon} from '../icons.js'
import {tasks} from '../core/actions.js'
import {feet} from '../core/room.js'
import {seatedPosition} from '../core/seat-projection.js'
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

export function translateOverlay(){
  $('#brand b').textContent=msg('brand')
  const guide=$('#line .manorGuide')
  if(guide)guide.textContent=msg('place.help')
  if(document.body.dataset.view==='room')$('#help').innerHTML=msg('roomHelp')
  for(const [name,,key] of icons){
    const b=$('#props [data-item="'+name+'"]')
    if(!b)continue
    b.setAttribute('aria-label',msg(key))
    if(b.querySelector('span'))b.querySelector('span').textContent=msg(key)
  }
  for(const button of document.querySelectorAll('#verbs [data-do]')){
    const key=button.dataset.do
    button.lastChild.textContent=msg(key==='watch'&&document.body.dataset?.eyes?'eye.near':key)
  }
  $('[data-do="pause"]').setAttribute('aria-label',msg('pause'))
  $('[data-do="pause"]').title=msg('house.pauseHelp','暂停 / 玩法')
  $('#population').title=msg('house.beds','住客与床位')
  $('#food').title=msg('house.food','剩余口粮')
  $('#cash').title=msg('house.cash','现金')
  $('#stage').setAttribute('aria-label',msg('house.stage','点击地面走动，点击来客互动'))
  const speed={1:msg('house.normal','正常速度'),2:msg('house.double','两倍速度'),4:msg('house.fast','四倍速度')}
  for(const button of document.querySelectorAll('#speed [data-speed]')){
    button.title=speed[button.dataset.speed]
    button.setAttribute('aria-label',button.title)
  }
}
export function mountOverlay(slots){
  translateOverlay()
  $('#time').firstChild.textContent=msg('day')+' '
  for(const el of document.querySelectorAll('i[data-icon]'))el.innerHTML=icon(el.dataset.icon)
  $('#props').innerHTML=icons.map(([name,shape,text])=>`<button data-item="${name}" aria-label="${msg(text)}">${['tv','radio'].includes(name)?'<i></i>':icon(shape)}<span>${msg(text)}</span></button>`).join('')
  for(const id of slots){
    if(subjects[id]?.isConnected)continue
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
  if(!frame.eyes)$('#residents').classList.toggle('identifying',showNames)
  if(!frame.eyes)for(const p of world.all){
    const el=subjects[p.id]
    el.hidden=!!p.absent||!!p.private||p.visibility<.42||
      (world.player.person.zone==='yard')!==['yard','outside'].includes(p.zone)
    if(el.hidden)continue
    const [px,py]=planPoint(frame,p.x,feet(p))
    el.style.left=px/W*100+'%'
    el.style.top=py/H*100+'%'
    el.style.width=82*scale/W*100+'%'
    el.style.height=height(p)*scale/H*100+'%'
    const selected=pointed===p.id
    const label=p.reactionLabel||p.dailyLabel
    const reason=label?msg('house.'+label,label):p.walking?msg('walking'):msg('action.'+p.task,tasks[p.task])
    const name=displayName(p)
    if(showNames){
      const body=p.seatContact?seatedPosition(p):{x:p.x,y:feet(p),height:height(p)}
      badge(el,p,...planPoint(frame,body.x,body.y,1.08*body.height),occupied)
    }
    const title=showNames?name:p.id==='zhou'?msg('player'):name+' · '+reason
    if(el.firstChild.textContent!==title)el.firstChild.textContent=title
    el.classList.toggle('show',selected||!frame.hall&&p.id==='zhou'&&elapsed<5.5||!!p.reactionLabel&&!panel&&!p.focus)
  }
  const p=world.player.person
  const work=$('#work')
  if(p.active&&!p.active.treeClimb&&p.active.chore!=='spear'){
    if(!work.firstChild)work.innerHTML='<span></span>'
    const el=work.firstChild
    el.textContent=p.active.floorTool?.cleaning?msg(p.active.floorTool.tool==='mop'?'house.拖地':'house.扫地'):
      p.active.treePick?msg(p.active.treePick.lift?'yard.climb':'yard.pick'):
      p.active.tree?msg('yard.fell'):p.active.rackAxe?msg('yard.'+p.active.rackAxe):
      p.active.cupAction==='fill'?msg('cup.filling'):p.active.cupAction?msg('cup.'+p.active.cupAction):
      p.active.chore?msg('yard.'+p.active.chore):msg('action.'+p.active.task,tasks[p.active.task])
    const height=p.active.treePick?Math.max(p.height+38,p.active.treePick.height+62):226
    const [px,py]=planPoint(frame,p.x,p.y,height)
    el.style.left=px/W*100+'%';el.style.top=py/H*100+'%'
    el.style.setProperty('--done',100*p.phase/p.active.duration+'%')
  }else if(work.firstChild)work.innerHTML=''
}

export function alignToPerson(frame,p,hideStore){
  const {x,y,scale}=(p.zone==='hall'?frame.hall:frame.yard)??frame
  const verbs=$('#verbs')
  const body=p.seatContact?seatedPosition(p):p
  const [px,py]=planPoint((p.zone==='hall'?frame.hall:frame.yard)??frame,body.x,body.y,p.seatContact?body.height*.55:110)
  const u=px/W*100
  const left=u>48
  const gap=clamp(80*scale/W*100,5,14)
  verbs.classList.toggle('atLeft',left)
  verbs.style.setProperty('--menu-x',(left?clamp(u-gap,36,96):clamp(u+gap,4,64))+'%')
  verbs.style.setProperty('--menu-y',clamp(py/H*100,32,68)+'%')
  if(frame.hall)return
  const hall=frame
  for(const [id,,,u,v] of icons){
    const el=$('[data-item="'+id+'"]')
    const px=(hall.x+u*scale)/W,py=(hall.y+v*scale)/H
    el.hidden=px<0||px>1||py<.14||py>.85||id==='store'&&hideStore
    el.style.left=px*100+'%';el.style.top=py*100+'%'
  }
}

export function describeView(view,rounds,canDecide=true){
  identify(false)
  document.body.dataset.view=view
  const close=view==='close'
  $('#return').innerHTML=icon('back')+msg(close?'stopInspect':'returnHall')+' <kbd>Esc</kbd>'
  $('#help').innerHTML=close?msg('inspect.orbitHelp'):msg('roomHelp')
  const actions=close?btn('talk',icon('talk')+handoff(msg('talk'),'T'))+btn('actions',icon('hand')+msg('actions')):''
  const decision=rounds?.next?msg('rounds')+msg('scene.'+rounds.next.location,rounds.next.label):msg(rounds?'finish':'decide')
  $('#action').innerHTML=actions+(canDecide?btn('decide',icon('key')+handoff(decision,'Q')):'')
  $('#hud').textContent=''
}

export function markDestination(frame,[endX,dest]){
  const mark=$('#aim')
  const [x,y]=planPoint(frame,endX,dest)
  mark.style.left=x/W*100+'%'
  mark.style.top=y/H*100+'%'
  mark.animate([{opacity:1,scale:.65},{opacity:0,scale:1.35}],520)
}

const openingMinute=20*60+47,secondsPerMinute=18
export function visitTime(time){
  const [hours,minutes]=time.split(':').map(Number)
  return (hours*60+minutes-openingMinute)*secondsPerMinute
}
export const sceneMinute=(clock,minute)=>minute??openingMinute+Math.floor(clock/secondsPerMinute)
export function updateTime(clock,state,minute){
  if(state?.started&&!state.admitted){
    const left=Math.max(0,240-Math.floor(state.seconds))
    const timer=Math.floor(left/60)+':'+String(left%60).padStart(2,'0')
    $('#hud').textContent=(state.patience>6?msg('impatient'):'')+timer
  }
  const minutes=sceneMinute(clock,minute)
  $('time').textContent=String(Math.floor(minutes/60)%24).padStart(2,'0')+':'+String(Math.floor(minutes%60)).padStart(2,'0')
}
