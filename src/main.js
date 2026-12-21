import { guests, voices, family, findings } from './story.js'
import { newNight, register, fee, residents, rollCall, openBarn, finish } from './game.js'
import { icon } from './icons.js'
import { fx, unlockAudio, speak, toggleMute } from './sound.js'
import { setPicture, storm } from './weather.js'

import {reception} from './reception.js'
const $=s=>document.querySelector(s)
const main=$('main'), panel=$('dialog'),footer=$('footer')
let game=newNight(),line='lin-hello',muted=false,busy=false
let world,noticeTimer,countdown,shots,pending=false,armed=false
const visit=reception({award,notify,decide,phone,weapon,voice:key=>line=key,active:()=>game.stage==='desk'&&!busy&&!panel.open})

let seen = new Set(), journal = new Set()
try { journal = new Set(JSON.parse(localStorage.getItem('pineveil-notes') || '[]')) } catch {}
const guest = () => guests[game.index]
const num = x => String(x).padStart(2, '0')
const art = id => '/art/' + id + '.webp'
const key = k => `<kbd>${k}</kbd>`
const button = (id, contents, css='', label='') => `<button type="button" data-act="${id}" class="${css}" ${label ? 'title="'+label+'" aria-label="'+label+'"' : ''}>${contents}</button>`
const symbol = (id, name, label) => button(id,icon(name),'symbol',label)
const choice = (id, name, label, k, color='gold') => button(id,`${icon(name)}<span>${label}</span>${key(k)}`,'choice '+color)
const title = text => `<div class="eyebrow"><i></i>${text}<b></b></div>`

function award(id) {
  seen.add(id)
  journal.add(id)
  try {localStorage.setItem('pineveil-notes',JSON.stringify([...journal]))} catch {}
}

function notify(text) {
  clearTimeout(noticeTimer)
  $('#notice').textContent = text
  $('#notice').classList.add('show')
  noticeTimer = setTimeout(()=>$('#notice').classList.remove('show'),2400)
}

function hud() {
  document.body.dataset.stage = game.stage

  const atDesk = game.stage==='desk'
  const t = atDesk ? guest().time : game.stage==='dusk' ? '21:08' : '21:17'
  const stat = (shape, n, tip) => `<div class="stat" title="${tip}">${icon(shape)}${n}</div>`
  $('header').innerHTML = `<div class="brand"><img src="/mark.svg" alt=""><div>雾松庄园<small>PINEVEIL MANOR</small></div></div>
    <div class="date"><div>第 1 天</div><small>2050.10.17</small></div>
    <div class="hour">${icon(atDesk?'rain':'moon')}${t}</div>
    <div class="stats">${stat('coin',game.cash,'庄园资金')}${stat('rice',game.food,'剩余口粮')}${stat('group',residents(game)+'<em>/ 6</em>','登记人数 / 床位')}</div>
    <div class="settings">${symbol('sound',muted?'mute':'sound',muted?'开启声音':'静音')}${symbol('full','expand','切换全屏')}${symbol('menu','menu','暂停与帮助 · Esc')}</div>`
  const item = (id,img,label,k)=>button(id,icon(img)+label+key(k),'shortcut')

  footer.innerHTML=item('journal','book','图鉴','G')+item('phone','radio','手提电话','B')+
    button('weapon','<span class="pistol"></span><span id="ammo">'+(armed?'已举枪':'配枪')+'　'+game.rounds+'</span>'+key('F'),'shortcut')
}
function weapon(){
  if(game.stage==='attack')return end(true)
  armed=!armed
  document.body.classList.toggle('armed',armed)
  if(game.stage==='desk')visit.react()
  fx('tick')
  hud()
  if(armed)notify('已举枪　·　遇袭时按空格射击')
}
function phone(){
  if(game.stage==='field')return meeting()
  if(game.stage==='desk')visit.clear()
  const names=family.map(p=>p[0]).concat(guests.filter(g=>game.admitted.includes(g.id)).map(g=>g.name))
  modal('手提电话　·　A 区','<div class="lcd">庄园内部频道　　▂ ▄ ▆<br>登记在册　'+names.length+' 人</div>'+
      button('summon',icon('call')+' 广播集合','navBtn')+' '+button('roster',icon('list')+' 查看名册','navBtn'),'handset')
}
function summon(){
  if(['door','dusk'].includes(game.stage))return meeting()
  fx('radio');speak('call')
  game.called=true
  const attendees=family.map(p=>p[0]).concat(guests.filter(g=>game.admitted.includes(g.id)).map(g=>g.name))
  modal('集合回执',attendees.map(n=>'<div class="person"><strong>'+n+'</strong><span>已到主屋</span></div>').join('')+'<p>父亲带着猎枪来点过名，散会后会回谷仓。</p>'+button('close','结束通话','navBtn'),'handset')
}

function dialogue(id, who) {
  const bars = [5,10,16,9,21,13,7,14,5].map((h,i)=>`<i style="height:${h}px;animation-delay:-${i*.153}s"></i>`).join('')
  return `<div class="dialogue">${button('replay','<span class="wave">'+bars+'</span>'+who+icon('sound'),'voice','重听对白')}<p>${voices[id][1]}</p></div>`
}


function desk(){
  hud()
  visit.show(guest())
}

function cut(run, delay=310) {
  busy = true
  $('#curtain').classList.add('show')
  setTimeout(()=>{
    run()
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      $('#curtain').classList.remove('show')
      busy = false
    }))
  },delay)
}

function decide(accept) {
  const g = guest()
  fx(accept?'accept':'reject')
  speak()

  visit.stop()
  register(game,accept)
  const message=accept?g.name+' 已入住　·　房费 +'+fee(g):g.name+' 离开了庄园'
  cut(()=>{
    if(game.stage==='desk')desk()
    else dusk()
    notify(message)
  })
}

function dusk() {
  hud()
  setPicture('manor')
  line='mother'
  fx('thunder')
  speak(line)
  main.innerHTML = `<section class="story">
    ${title('第一夜　 /　 21:08')}<h1>谷仓里的敲门声</h1>
    <p>病毒暴发后的第 17 天。<br>晚餐用掉了 ${residents(game)} 份口粮。父亲端走的那碗汤，<br>原封不动地搁在谷仓外。</p>
    <div class="rule"></div>
    ${dialogue(line,'母亲 · 对讲机')}
    ${choice('start','moon','出门巡夜','E')}
  </section>`
  prepareField()
}

async function prepareField() {
  if (world || pending) return
  pending = true
  try {
    if(!visit.webgl)throw Error('WebGL 2 unavailable')
    const mod = await import('./field.js')
    world = mod.createField($('#field'), distance)
    world.reset()
  } catch(error) {
    console.warn(error)
    // Keep roll call, door puzzle and endings playable on browsers without WebGL.
    let metres=20
    world={
      simple:true, reset(){metres=20}, start(){}, stop(){}, light(){},
      distance:()=>metres,
      approach(){
        metres=2
        setPicture('manor',[79,48],2.6)
        distance(metres)
      }
    }
  } finally {pending = false}
}

function distance(d) {
  const target = $('#target')
  if(!target) return
  target.textContent = d>2.6 ? '谷仓　'+Math.ceil(d)+' m' : '谷仓门前'
  const action = $('[data-act=approach]')
  if (action && action.dataset.near !== String(d<=2.6)) {
    action.dataset.near=String(d<=2.6)
    action.innerHTML=icon(d<=2.6?'hand':'walk')+(d<=2.6?'贴门听声':'走向谷仓')+key('E')
  }
}

function field() {
  game.stage='field'
  hud()
  speak()
  main.innerHTML=`<section class="objective">${title('庄园夜巡')}<h2>寻找父亲</h2>
    <p>${game.called?'点名结束，去谷仓核实动静。':'按 B 广播集合，核对缺席者。'}</p></section>
    <div class="reticle"></div><div class="lower"><div id="target"></div>
    ${button('approach','','navBtn')}<div class="guide">${world.simple?'浏览器未能启动 3D，按 E 切换场景':'W A S D　移动　 ·　 拖动环视　 ·　 L　手电'}</div></div>`
  world.start()
  distance(world.distance())
}

function door() {
  game.stage='door'
  world.stop()
  hud()
  line = game.danger?'echo':'door'
  main.innerHTML=`<section class="lower door">${dialogue(line,'门后 · 父亲的声音')}
    ${button('listen',icon('sound')+' 重听敲门声 <span id="beats"></span>','listen')}
    <div class="decisions">${choice('armed','aim','举枪开门','Q','red')}${choice('open','hand','直接开门','E')}</div></section>`
  knock()
}

let knocks = []
function knock() {
  knocks.forEach(clearTimeout)
  speak(line)
  $('#beats').textContent=''
  const beats = game.danger ? [0,370,740] : [0,240,1240]
  knocks=beats.map((ms,i)=>setTimeout(()=>{
    if(game.stage!=='door')return
    fx('knock')
    $('#beats').textContent+= i && ms-beats[i-1]>600 ? '　　 ●' : ' ●'
  },3000+ms))
}

function confront(armed) {
  knocks.forEach(clearTimeout)
  speak()
  openBarn(game,armed || document.body.classList.contains('armed'))
  hud()
  setPicture(game.danger?'echo':'father')
  if(!game.danger) {
    line='father'
    speak(line)
    main.innerHTML=`<section class="lower">${dialogue(line,'父亲')}${choice('finish','walk','回到主屋','E')}</section>`
    return
  }
  award('echo')
  fx('roar')
  shots = game.armed ? 5.5 : 2.8
  countdown=shots

  main.innerHTML=`<section class="lower combat"><h2>那不是父亲！</h2><progress max="1" value="1"></progress>
    ${choice('shoot','aim','开枪','空格','red')}</section>`
}

function end(fired) {
  if(fired)game.rounds--
  finish(game,fired)
  if(fired||game.result.counter) { fx('shot'); storm() }
  cut(()=>{
    hud()
    const r = game.result
    if(r.alive && game.danger && r.savedDad && !r.counter) speak('help')
    else if(!r.alive) speak('death')
    else speak()
    setPicture(r.alive ? 'pines' : 'echo')
    main.innerHTML=`<section class="story end">${title('第一夜　 /　 '+(r.alive?'幸存':'遇难'))}
      <h1>${r.title}</h1><p>${r.summary}</p>
      <div class="rule"></div>
      <div class="results"><div>房费收入<strong>+${game.cash-260}</strong></div><div>本夜发现<strong>${seen.size}</strong></div><div>父亲<strong>${r.savedDad?'生还':'遇难'}</strong></div></div>
      <div class="decisions">${choice('again','refresh','重返黄昏','R')}${choice('journal','book','观察图鉴','G','dark')}</div></section>`
  },420)
}

function restart() {
  if(panel.open)panel.close()
  speak()
  knocks.forEach(clearTimeout)
  world?.stop()
  cut(()=>{
    game=newNight()
    world?.reset()
    seen.clear()

    armed=false
    document.body.classList.remove('armed')

    desk()
  })
}

function modal(name,content,css='') {
  panel.className=css
  panel.innerHTML=`<div class="panelHead"><h2 id="panelTitle">${name}</h2>${symbol('close','close','返回游戏')}</div>${content}`
  visit.clear()
  if(!panel.open) panel.showModal()
  fx('page')
}

function journalPage() {
  const entry = f => {
    const open=journal.has(f.id)
    const label = open?f.title:'未解锁'
    let body = icon('lock')
    if (open) {
      const [x,y] = f.focus || [50,50]
      body = `<div style="background-image:url('${art(f.source+(f.id.endsWith('3')?'-action':''))}');background-position:${x}% ${y}%;background-size:${f.focus?'260%':'cover'}"></div>`
    }
    return `<button class="clue" data-act="entry-${f.id}" ${open?'':'disabled'}>${body}<span>${label}</span></button>`
  }
  modal('观察图鉴　<small>'+journal.size+' / '+findings.length+'</small>',
    '<div class="clues">'+findings.map(entry).join('')+'</div><p>查验来客、亲历异变可解锁记录。再次试玩会保留已发现的线索。</p>','catalog')
}

function showEntry(id) {
  const f=findings.find(x=>x.id===id)
  if(!f || !journal.has(id))return
  modal(f.title,`<img class="evidence" alt="${f.owner}" src="${art(f.source+(id.endsWith('3')?'-action':''))}"><h3>${f.owner}</h3><p>${f.note}</p>${button('journal',icon('back')+' 返回图鉴','navBtn')}`)
}

function roster() {
  const people = [...family,...guests.filter(g=>game.admitted.includes(g.id)).map(g=>[g.name,g.job+' · '+g.nights+' 晚'])]
  modal('庄园名册', people.map(([name,role],i)=>`<div class="person"><em>0${i+1}</em><strong>${name}</strong>${role}</div>`).join('')+
    `<p>每人每晚消耗 1 份口粮。庄园有 6 张床位。</p><p class="goldText">防疫通告　·　北桥自 10 月 5 日起冲毁，来客须经水厂绕行。警惕会模仿他人声音的感染者。</p>`)
}

function meeting() {
  const rows=rollCall(game)
  fx('radio')
  speak('call')
  modal('广播集合',rows.map(([name,ok],i)=>`<div class="person"><em>0${i+1}</em><strong>${name}</strong><span class="${ok?'':'warn'}">${ok?'已到主屋':'未应答'}</span></div>`).join('')+
    `<p>母亲说，家里的暗号是两声短响，停一拍，再敲一声。</p>${game.admitted.includes('lu')?'<p class="goldText">陆鸣修好了对讲机。'+(game.danger?'谷仓里传来了两道相同的声音。':'他听到了父亲修补屋顶的动静。')+'</p>':''}${button('close','继续巡夜','navBtn')}`)
  if($('.objective p'))$('.objective p').textContent='点名结束，去谷仓核实动静。'
}

function menu(){
  modal('雾松庄园 · 第一夜',`<p>2050 年，病毒让一些人变得善于模仿。你是管理员周野，和父母守着六张床位。辨认来客，别把危险留在家里。</p>
  <p class="goldText">十月五日，北桥被冲毁。镇上的人只能从水厂绕行。</p>
  <p>W S 靠近或后退，A D 绕行，C 蹲下，拖动转头，滚轮放大，R 回正。<br>点旅客身上的细节、桌上的收费牌和登记簿。右键请旅客站定，T 聊天，E 答复入住。<br>G 图鉴，B 手提电话，M 名册，F 举枪，夜巡按 L 切换手电。</p>
  <div class="decisions">${button('close','继续游戏','navBtn')}${button('again','重新开始','navBtn')}</div>`)
}

function act(action) {
  if(busy)return
  if(action.startsWith('desk-')&&game.stage==='desk')return visit.action(action.slice(5))
  if(action==='weapon')return weapon()
  if(action==='phone')return phone()
  if(action==='summon')return summon()
  if(action==='close')return panel.close()
  if(action==='again')return restart()
  if(action==='journal')return journalPage()
  if(action.startsWith('entry-'))return showEntry(action.slice(6))
  if(action==='roster')return roster()
  if(action==='menu')return menu()
  if(action==='sound') {
    muted=toggleMute()
    if(!muted && ['desk','dusk','door','reunion'].includes(game.stage))speak(line)
    hud()
    return
  }
  if(action==='full') {
    const promise = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()
    promise?.catch(()=>notify('浏览器未允许全屏'))
    return
  }
  if(action==='replay')return speak(line)
  switch(game.stage){
    case 'desk': break
    case 'dusk':
      if(action==='start'){
        if(!world){ prepareField(); return notify('正在准备夜巡场景…') }
        cut(field)
      } break
    case 'field':
      if(action==='call')meeting()
      if(action==='approach'){
        if(world.distance()<=2.6)door()
        else world.approach()
      }
      if(action==='lamp')world.light()
      break
    case 'door':
      if(action==='listen')knock()
      if(action==='open'||action==='armed')confront(action==='armed')
      break
    case 'reunion': if(action==='finish')end(false); break
    case 'attack': if(action==='shoot')end(true); break
  }
}

document.addEventListener('pointerdown',()=>unlockAudio(line),{once:true})
document.addEventListener('click',event=>{
  if(event.target===panel && !event.target.closest('button')){
    const r=panel.getBoundingClientRect()
    if(event.clientX<r.left || event.clientX>r.right || event.clientY<r.top || event.clientY>r.bottom) panel.close()
  }
  const target=event.target.closest('button[data-act]')
  if(target){fx('tick');act(target.dataset.act)}
})
document.addEventListener('keydown',e=>{
  if(e.repeat||e.altKey||e.ctrlKey||e.metaKey)return
  unlockAudio(line)
  const k=e.key.toLowerCase()
  if(panel.open){
    if (k==='g' && panel.classList.contains('catalog'))panel.close()
    return
  }
  if(game.stage==='desk' && !busy && visit.key(e)){e.preventDefault();return}
  const common = {f:'weapon',b:'phone',g:'journal',m:'roster',escape:'menu'}
  const bindings = {
    desk: {},
    dusk: {e:'start'},field: {b:'phone',e:'approach',l:'lamp'},door:{q:'armed',e:'open'},
    attack:{' ':'shoot'},reunion:{e:'finish'},end:{r:'again'}
  }
  const action=bindings[game.stage][k]||common[k]
  if(action){e.preventDefault();act(action)}
})

let prev = performance.now()
function tick(t){
  const dt = Math.min(.2,(t-prev)/1000)
  prev=t
  if(!document.hidden && !panel.open && !busy){
    if(game.stage==='desk')visit.tick(dt)
    if(game.stage==='attack'){
      countdown-=dt
      $('progress').value=countdown/shots
      if(countdown<=0)end(false)
    }
  }
  requestAnimationFrame(tick)
}
desk()
requestAnimationFrame(tick)
for(const id of ['gu','lu','lin-action','gu-action','lu-action','echo','manor','pines','father']) new Image().src=art(id)
