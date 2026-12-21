import {icon} from './icons.js'
import {voices} from './story.js'
import {night} from './characters.js'
import {unlockAudio,speak,toggleMute,voiceLevel,fx} from './sound.js'
import {W,H,clamp,lens,interest} from './lens.js'
import {target,stops,feet,facing} from './room.js'
import {handling} from './handling.js'
import {picture} from './illustration.js'
import {household,tasks} from './humans.js'
import {localize} from './languages.js'

const $=s=>document.querySelector(s)
const stage=$('#stage'),line=$('#line'),aside=$('#aside'),choices=$('#choices'),scrim=$('#scrim')
const btn=(id,label,style='')=>`<button data-do="${id}" class="${style}">${label}</button>`
const heading=title=>`<div class="head">${title}${btn('close',icon('close'))}</div>`
const handoff=(label,k)=>label+' <kbd>'+k+'</kbd>'
const newSeed=()=>Math.floor(Math.random()*1e9)
const query=new URL(location.href)
let seed=/^\d{1,9}$/.test(query.searchParams.get('seed'))?Number(query.searchParams.get('seed')):newSeed()
function labels(t){return person().profile.dialogue[t]?.prompt||''}
for(const el of document.querySelectorAll('i[data-icon]'))el.innerHTML=icon(el.dataset.icon)
const draw=await picture(stage)
const room=lens(),camera=lens(),insert=lens()
room.cut('lodge')
let world,actor,scene,subject='gu',pointed='',clock=0,view='room',film=null,elapsed=0,until=0,lastSpeech=-10
let panel='',paused=false,ended=false,drag=null,pauseAt=0
let talking=0,lastLook=0,seen=false,radio=false,coals=false,hasKey=false
let currentLine='',standby='',dwell=0
let speed=1,lastBehind=false,muted=false,showVerbs=true,props
const person=()=>world.people[subject].person
const memory=()=>person().memory
const speaker=()=>person().profile.voice.speaker
function papers(){
  const p=world.people.gu.person
  const {identity,documents}=p.profile
  const date=scene.history.find(item=>item.topic==='sign')?.date||documents.date
  return {title:documents.issuer+'临时通行证',text:identity.title+'　'+identity.age+' 岁　'+documents.occupation+
    '<br>谷仓房　1 晚　90 元<br>落款　'+date}
}
const near=()=>Math.hypot(actor.person.x-person().x,actor.person.y-person().y)<305
const behind=()=>subject==='gu'&&actor.person.y>person().y+28
const faceGuest=()=>actor.face(person())
const subjects={}
for(const id of ['zhou','mom','dad','gu']){
  const el=document.createElement('button')
  el.dataset.person=id
  el.tabIndex=-1
  el.innerHTML='<span></span>'
  $('#residents').append(el);subjects[id]=el
}
function positions(){
  const {x,y,scale}=room.frame()
  for(const p of world.all){
    const el=subjects[p.id]
    el.style.left=(x+p.x*scale)/W*100+'%'
    el.style.top=(y+feet(p)*scale)/H*100+'%'
    el.style.width=82*scale/W*100+'%'
    el.style.height=(p.height+(p.y-627)*.104)*scale/H*100+'%'
    const selected=pointed===p.id
    const reason=p.reactionLabel||(p.walking?'走动中':tasks[p.task])
    const title=p.id==='zhou'?'我 · 庄园管理员':p.name+' · '+reason
    if(el.firstChild.textContent!==title)el.firstChild.textContent=title
    el.classList.toggle('show',selected||p.id==='zhou'&&elapsed<5.5||!!p.reactionLabel&&!panel&&!p.focus)
  }
  const p=actor.person
  const work=$('#work')
  if(p.active){
    if(!work.firstChild)work.innerHTML='<span></span>'
    const el=work.firstChild
    el.textContent=tasks[p.active.task]
    el.style.left=(x+p.x*scale)/W*100+'%';el.style.top=(y+(p.y-226)*scale)/H*100+'%'
    el.style.setProperty('--done',100*p.phase/p.active.duration+'%')
  }else if(work.firstChild)work.innerHTML=''
}
function select(id){
  if(subject!==id){seen=false;clearLine()}
  subject=id
  document.body.dataset.family=subject!=='gu'
  align()
}
function setSpeed(n){
  speed=n
  for(const button of document.querySelectorAll('[data-speed]'))button.setAttribute('aria-pressed',Number(button.dataset.speed)===n)
}
function stock(){
  $('#food').innerHTML=icon('rice')+(8+Number(props.box.taken)-Number(props.soup.delivered))
}
function signal(item){
  if(item==='hinge')fx('page')
  if(item==='clink')fx('tick')
  if(item==='supply'){stock();fx('accept')}
  if(item==='empty')note('物资箱','箱子底下只剩碎木屑。')
  if(item==='stored')note('物资箱','收好一罐午餐肉。　＋1 份口粮')
  if(item==='served'){
    stock();awaken()
    scene.state.patience=Math.max(0,scene.state.patience-3)
    showVerbs=true;align()
    note('热汤','他低头喝了一口，捧住碗暖手。')
  }
}
const active=()=>view==='room'?room:view==='insert'?insert:camera
const icons=[
  ['kitchen','stove','厨房',693,205],['drawer','drawer','柜子',1005,399],
  ['store','crate','物资箱',357,712],
]
$('#props').innerHTML=icons.map(([name,shape,text])=>`<button data-item="${name}" aria-label="${text}">${icon(shape)}<span>${text}</span></button>`).join('')
function align(){
  const {x,y,scale}=room.frame()
  const verbs=$('#verbs')
  const p=person()
  verbs.style.left=clamp((x+(p.x-53)*scale)/W*100,16,91)+'%'
  verbs.style.top=clamp((y+(p.y-142)*scale)/H*100,22,73)+'%'
  if(!verbs.querySelector('strong'))verbs.insertAdjacentHTML('afterbegin','<strong></strong>')
  verbs.firstChild.textContent=name()
  for(const [id,,,u,v] of icons){
    const el=$('[data-item="'+id+'"]')
    const px=(x+u*scale)/W,py=(y+v*scale)/H
    el.hidden=px<0||px>1||py<.14||py>.85||id==='store'&&(props?.box.lid>0||actor.person.task==='rummage')
    el.style.left=px*100+'%';el.style.top=py*100+'%'
  }
}
function hud(){
  document.body.dataset.view=view
  const close=view==='close'
  $('#return').innerHTML=icon('back')+(film?'收回视线':'回大厅')+' <kbd>Esc</kbd>'
  $('#help').innerHTML=film?'滚轮放大　·　拖动细看':
    close?'<strong>拖动环视</strong>　方向键换角度　·　滚轮细看　·　双击回正':
      '<strong>点地面走动</strong>　·　点实物互动　·　滚轮缩放'
  $('#action').innerHTML=film?btn('back','继续　'+icon('walk')):
    (close?btn('talk',icon('talk')+handoff('交谈','T')):'')+btn('decide',icon('key')+handoff('答复','Q'))
  $('#hud').textContent=''
  align()
}
function shade(){
  $('#blend').animate([{opacity:.63},{opacity:0}],{duration:245,easing:'ease-out'})
}
function hidePanel(){
  panel=''
  choices.hidden=true
  aside.hidden=true
  choices.innerHTML=''
}
function note(title,body,more=''){
  hidePanel()
  aside.innerHTML=heading(title)+'<p>'+body+'</p>'+more
  aside.hidden=false
  pauseAt=elapsed+12
}
function subtitle(text,speaker='',duration=6){
  line.innerHTML=(speaker?'<b>'+speaker+'</b>':'')+text
  line.hidden=false
  until=elapsed+duration
}
function clearLine(){
  speak(null)
  line.hidden=true
  currentLine=''
}
function inspect(fromBack=false){
  if(view!=='room')return
  hidePanel()
  actor.stop()
  faceGuest()
  view='close'
  if(!seen||fromBack!==lastBehind)camera.cut(fromBack?'rear':person().profile.appearance.portrait)
  lastBehind=fromBack
  seen=true
  lastLook=elapsed
  hud();shade()
}
function startInsert(shot,seconds,after){
  hidePanel()
  film={back:view,at:elapsed+seconds,after}
  insert.cut(shot);view='insert'
  hud();shade()
}
function back(){
  if(film){
    const previous=film
    view=previous.back;film=null;person().gesture=null
    hud();shade();previous.after?.()
  }else if(view==='close'){
    hidePanel();view='room';hud();shade()
  }
}
function name(){if(subject!=='gu')return person().name;return scene.state.asked.has('work')||scene.state.asked.has('sign')?person().title:person().name}
function showLine(data){
  if(!data)return
  const {key,topic}=data
  world.events.apply(data.effects,subject)
  lastSpeech=elapsed
  const cue=localize(speaker(),key,voices[key][1])
  subtitle(cue.subtitle,name(),topic==='contact'?7:6)
  speak(cue.audio,person().effect.stutter)
  currentLine=cue.audio
  person().attention=Math.max(6,person().attention)
  if(data.shot)person().gesture=topic==='sign'?'write':'phone'
  if(topic==='sign'){
    fx('page')
    const doc=papers()
    const show=()=>note(doc.title,doc.text,(person().profile.dialogue.date?btn('ask-date','「今天是几号？」'):'')+btn('decide','答复入住'))
    if(data.shot)startInsert(data.shot,5.3,show)
    else show()
  }else if(data.shot)startInsert(data.shot,data.seconds||7.4)
  if(topic==='leave'){pauseAt=elapsed+3.7;hidePanel();if(subject!=='gu')world.people[subject].resume()}
}
function ask(t){
  if(scene.state.over)return
  hidePanel()

  world.people[subject].attend(actor.person,6)
  const data=memory().say(t)
  if(data)showLine(data)
}
function approach(fn){
  hidePanel()
  const done=()=>{showVerbs=true;align();fn()}
  if(view!=='room'){done();return}
  props.cancel()
  world.approach(subject,done)
}
function talkMenu(tab='talk'){
  hidePanel()
  panel=tab
  const {state}=memory()
  const item=t=>btn('ask-'+t,labels(t),state.asked.has(t)?'used':'')
  let contents=heading(name())
  if(tab==='talk'&&subject!=='gu'){
    contents+=memory().topics().map(item).join('')+btn('notes','回想对话　›')
  }else if(tab==='talk'){
    const questions=memory().topics()
    const main=person().profile.opening.slice(0,4)
    const leads=questions.filter(t=>!main.includes(t))
    const pick=[...leads.slice(0,3),...main.filter(t=>questions.includes(t))]
    contents+=pick.map(item).join('')+btn('more','继续追问　›','next')+btn('notes','回想对话　›')
  }
  if(tab==='more')contents+=memory().topics().map(item).join('')+btn('talk','‹　随口聊聊','next')
  if(tab==='notes')contents+=memory().history.slice().reverse().map(({topic,key})=>
    '<p>'+(labels(topic)&&topic!=='hello'?'<small>'+labels(topic)+'</small><br>':'')+localize(speaker(),key,voices[key][1]).subtitle+'</p>').join('')+btn('talk','‹　继续交谈','next')
  if(tab==='decide'){
    const done=state.asked.has('sign')
    contents+='<p>谷仓房　·　一晚　90 元<br>'+(done?'登记簿已签字':'尚未核验证件')+'</p>'+
      (done?btn('admit',hasKey?'把红绳钥匙交给他':'取出钥匙交给他'):btn('ask-sign','请出示证件，在这里签字'))+
      btn('refuse','抱歉，今晚不收人了。')+btn('talk','再聊两句','next')
  }
  choices.innerHTML=contents
  choices.hidden=false
  choices.scrollTop=0
}
function awaken(){
  if(memory().state.started)return
  memory().state.started=true
  showLine(memory().say('hello',true))
}
function walkTo(id){
  if(view!=='room'||scene.state.over)return
  hidePanel()
  props.cancel()
  if(actor.person.holding){
    if(id==='visitor'||id==='kitchen'){select('gu');props.deliver()}
    else note('热汤','双手还端着碗。',btn('soup','继续送汤'))
    return
  }
  if(id==='store'){showVerbs=false;props.openBox();return}
  if(id==='visitor'||id==='dad'||id==='mom'){
    select(id==='visitor'?'gu':id)
    showVerbs=false
    approach(awaken)
    return
  }
  if(id==='rates'||id==='ledger')select('gu')
  const [x,y]=stops[id==='kitchen'?'mother':id]
  showVerbs=false
  const arrive=()=>{
    if(id==='rates'||id==='ledger')faceGuest()

    if(['visitor','rates','ledger'].includes(id))awaken()
    if(id==='rates'){ask('price');note('雾松庄园 · 每晚','标准间　　　60 元<br>谷仓房　　　90 元<br>阁楼床位　　45 元',btn('ask-room','「住几晚？」'));return}
    if(id==='ledger'){
      if(!scene.state.asked.has('sign'))ask('sign')
      else note('来客登记簿',papers().text,btn('decide','决定是否接待'))
      return
    }
    fx('page')
    if(id==='drawer'){
      note('前台抽屉',hasKey?'只剩两张褪色的旧房票。':'黄铜钥匙拴着一截红线。木牌上刻着「谷仓」。',hasKey?'':btn('take','拿起谷仓钥匙'))
    }
    if(id==='stove'){
      coals=!coals
      note('铸铁炉',coals?'你压了一根松木进去。火星噼啪作响，冻僵的手指暖了一点。':'你把炉门虚掩起来，挡住吹进来的风。')
      fx('step')
    }
    if(id==='radio'){

      fx('radio');radio=true
      scene.notice('bridge')
      note('林区应急台　·　91.6','「北桥自十月五日起中断通行。前往青溪镇，请绕行北山水厂。」')
    }
    if(id==='map'){scene.notice('water');note('餐桌上的地图','从青溪镇来，沿电线杆走就会到北桥。另有一条旧路从水厂背后穿过。'+(radio?'桥上已不通车。':''))}
    if(id==='kitchen')note('母亲',props.soup.delivered?'「汤还在炉子上，你也趁热喝一点吧。」':'「门口那位淋透了，给他盛碗热汤吧。」',props.soup.delivered?'':btn('soup','送过去　−1 份口粮'))
    if(id==='phone'){fx('radio');note('总机 · 内线','听筒里传来谷仓的风声。父亲此刻正在'+(world.people.dad.person.walking?'屋里走动':tasks[world.people.dad.person.task])+'。',btn('call','广播集合'))}
    if(id==='exit'){
      const facts=world.events.facts
      const marks=facts.has('printsInside')?'门内有一双湿脚印。再往里，脚印就断了。':'脚印从林子里一路延伸到门廊。'
      note('门廊',marks+(facts.has('latched')?' 门闩已经插好了。':''),facts.has('latched')?'':btn('secure','把门闩插上'))
    }
  }
  const work={radio:'radio',phone:'phone',drawer:'search',ledger:'inspect',stove:'warm'}
  actor.go([x,y],()=>{
    actor.person.target=facing[id]??-1.55
    if(!work[id])return arrive()
    actor.perform(work[id],id==='radio'?1.46:.88,arrive)
  })
}
function pause(){
  paused=true
  speak(null)
  scrim.hidden=false
  $('article').innerHTML='<small>雾松庄园　/　第一夜</small><h1>夜雨来客</h1><p>点地面行走，点旅客再选「观察」，或按 E。按住拖动或用方向键换角度，滚轮对准任何位置放大，再拖动平移。点击想问的物件，或按 T 聊天。Esc 退回大厅。</p><p>收费牌、登记簿和抽屉都能用。对方只肯等四分钟。按 Q 答复。</p>'+btn('resume','继续')+btn('sound',muted?'打开声音':'静音')+btn('full','切换全屏')+replayOptions()
}
function replayOptions(){
  return btn('again','重演这一晚　·　'+seed)+btn('reroll','换一个夜晚')
}
function recap(){
  const rows=[]
  for(const item of world.events.log){
    const who=world.people[item.who]?.person.name
    const time=Math.floor(item.time/60)+':'+String(Math.floor(item.time%60)).padStart(2,'0')
    let text=item.message
    if(item.action&&item.action!=='continue'){
      const action=tasks[item.action]
      text=who+(item.reason==='completed'?'完成了「'+action+'」':
        (item.reason==='transfer'?'为了接递物品':'被叫住')+'，中断了「'+action+'」')
    }else if(item.who==='zhou'&&item.effects?.add?.includes('latched'))text='你亲手插好了门闩。'
    if(text)rows.push('<p><small>'+time+'</small>　'+text+'</p>')
  }
  return rows.length?'<details><summary>回看这一晚</summary>'+rows.join('')+'</details>':''
}
function end(result){
  ended=true;paused=true
  fx(result==='admit'?'accept':'reject')
  hidePanel();clearLine()
  scrim.hidden=false
  const admitted=result==='admit'
  const changed=world.people.gu.person.traits.length>0
  const reveal=world.all.map(p=>'<div><b>'+p.name+'</b>'+
    (p.traits.length?p.traits.map(k=>icon(night.traits[k].icon)+night.traits[k].label).join('　'):'正常')+'</div>').join('')
  $('#cash').innerHTML=icon('coin')+(admitted?350:260)
  const outcome=admitted?
    (changed?'他付了九十元。几分钟后，谷仓里有人学着你的声音，叫母亲开门。':'他付了九十元。天亮前，谷仓房的钥匙和一封道谢的手写信放在门口。'):
    (changed?'他走下石阶。门后的收音机里又传来一遍他刚才的问话。':'他收好证件走回雨里，隔着大门朝屋里挥了挥手。')
  $('article').innerHTML='<small>第一夜　/　'+$('time').textContent+'</small><h1>'+
    (admitted?'谷仓亮了一盏灯':result==='leave'?'等得太久':'雨中的脚印')+'</h1><p>'+outcome+
    '</p><section id="results">'+reveal+'</section>'+recap()+replayOptions()
}
function reset(){
  $('#incident').hidden=true
  query.searchParams.set('seed',seed)
  history.replaceState(null,'',query)
  paused=ended=radio=coals=seen=hasKey=false
  scrim.hidden=true;hidePanel();clearLine()
  film=null;view='room';world=household(seed);actor=world.player;scene=world.people.gu.person.memory;subject='gu';document.body.dataset.family='false';clock=0
  room.cut('lodge');camera.cut('gu')
  elapsed=0;lastSpeech=-10;standby=''
  $('#cash').innerHTML=icon('coin')+'260'
  props=handling(world,signal)
  showVerbs=true;lastBehind=false;stock();setSpeed(1)
  hud();shade()
}
function act(id){
  if(id==='reroll'){seed=newSeed();reset();return}
  if(id==='again'){reset();return}
  if(ended)return
  if(id==='resume'){
    paused=false;scrim.hidden=true
    if(!line.hidden&&currentLine)speak(currentLine,person().effect.stutter)
    return
  }
  if(paused&&!['sound','full'].includes(id))return
  if(id==='sound'){
    muted=toggleMute()
    const el=$('[data-do="sound"]')
    el.innerHTML=muted?'打开声音':'静音'
    el.title=muted?'打开声音':'静音';el.setAttribute('aria-label',el.title);return
  }
  if(id==='full'){
    if(document.fullscreenElement)document.exitFullscreen()
    else $('#game').requestFullscreen().catch(()=>{})
    return
  }
  if(id==='pause'){pause();return}
  if(id==='close'){hidePanel();return}
  if(id==='back'){back();return}
  if(film||scene.state.over)return
  if(id==='secure'){
    hidePanel()
    actor.person.target=.2
    actor.perform('watch',1.25,()=>{
      world.events.apply({add:['latched']},actor.person.id)
      fx('tick')
      note('门廊','你把铁闩推到了底。')
    })
    return
  }
  if(id==='take'){hasKey=true;fx('accept');note('谷仓钥匙','你把钥匙放进了大衣口袋。');return}
  if(id==='soup'){
    hidePanel()
    select('gu')
    props.deliver()
    return
  }
  if(id==='call'){
    fx('radio')
    const own=actor.person
    const reply=own.memory.say('duty',true)
    if(reply){
      const cue=localize(own.profile.voice.speaker,reply.key,reply.text)
      subtitle(cue.subtitle,own.name)
      speak(cue.audio,own.effect.stutter)
    }
    note('点名',world.all.filter(p=>p.id!=='gu').map(p=>p.name+'　·　'+(p.walking?'走动中':tasks[p.task])).join('<br>'))
    return
  }
  if(id==='decide'){
    if(subject!=='gu'&&view==='close')return
    if(subject!=='gu')select('gu')
  }
  if(id==='sign'){walkTo('ledger');return}
  if(id==='watch'){approach(()=>{awaken();inspect(behind())});return}
  if(id==='admit'&&scene.state.asked.has('sign')||id==='refuse'){end(id);return}
  if(['talk','more','notes','decide'].includes(id)){
    if(panel===id){hidePanel();return}
    approach(()=>{awaken();talkMenu(id)})
    return
  }
  if(id.startsWith('ask-')){ask(id.slice(4));return}
  if(view==='close'&&['left','right','up','down'].includes(id)){
    hidePanel()
    const before=camera.frame().shot
    camera.look(id);lastLook=elapsed
    if(before!==camera.frame().shot)shade()
  }
}
function examine(topic){
  if(!topic||film)return
  hidePanel()
  memory().notice(topic)
  const shot=person().profile.appearance.hands
  if(topic==='hand'&&camera.frame().shot!==shot){
    camera.cut(shot);shade()
  }
  const related=memory().topics().filter(t=>t===topic||person().profile.dialogue[t]?.seen?.includes(topic==='screen'?'crack':topic))
  if(['sign','work','injury'].includes(topic)&&labels(topic)&&!related.includes(topic))related.push(topic)
  if(!related.length)return
  choices.innerHTML=heading(name())+related.map(t=>btn('ask-'+t,labels(t))).join('')+btn('talk','继续交谈　›','next')
  choices.hidden=false
  panel='object'
}
function coords(e){
  const r=stage.getBoundingClientRect()
  return [(e.clientX-r.left)*W/r.width,(e.clientY-r.top)*H/r.height]
}
function press(e){
  const button=e.target.closest('button')
  if(!button)return
  if(button.dataset.speed){setSpeed(Number(button.dataset.speed));return}
  if(button.dataset.item)walkTo(button.dataset.item)
  else act(button.dataset.do)
}
document.addEventListener('click',press)
document.addEventListener('pointerdown',()=>unlockAudio(),{capture:true})
document.addEventListener('keydown',e=>{
  if(e.repeat)return
  unlockAudio()
  if(e.code==='Escape'){
    if(paused)act('resume')
    else if(panel||!aside.hidden)hidePanel()
    else if(view!=='room')back()
    else pause()
    return
  }
  if(e.code==='KeyR'&&!paused){
    active().cut(active().frame().shot);align();return
  }
  const id={KeyE:view==='room'?'watch':'back',KeyT:'talk',KeyQ:'decide',KeyA:'left',KeyD:'right',KeyW:'up',KeyS:'down',
    ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',Space:'pause'}[e.code]
  if(id){e.preventDefault();act(id)}
})
stage.oncontextmenu=e=>e.preventDefault()
stage.onwheel=e=>{
  e.preventDefault()
  if(paused)return
  const [u,v]=coords(e)
  active().zoom(Math.exp(-e.deltaY*(e.deltaMode===1?.034:.00196)),u,v)
  if(view==='room')align()
  else if(view==='close'){
    const shot=camera.frame().shot
    const topic=interest(shot,...camera.point(u,v))
    if(camera.frame().scale>1.36&&topic)memory().notice(topic)
    lastLook=elapsed
  }
}
stage.onpointerdown=e=>{
  if(paused)return
  if(e.button===2){act(view==='room'?'watch':'back');return}
  const [u,v]=coords(e)
  drag={u,v,x:u,y:v,moved:false,scale:active().frame().scale,view}
  stage.setPointerCapture(e.pointerId)
}
stage.onpointermove=e=>{
  if(paused)return
  const [u,v]=coords(e)
  if(!drag){
    if(view==='room'){
      const xy=room.point(u,v)
      pointed=world.pick(...xy)?.id||''
      stage.style.cursor=(pointed||target(...xy))?'pointer':room.frame().scale>1?'grab':'default'
    }
    else stage.style.cursor='grab'
    return
  }
  if(drag.view!==view)return
  if(Math.hypot(u-drag.u,v-drag.v)>6)drag.moved=true
  if(drag.moved){
    active().pan(u-drag.x,v-drag.y)
    drag.x=u;drag.y=v
    if(view==='room')align()
    else{lastLook=elapsed;stage.style.cursor='grabbing'}
  }
}
stage.onlostpointercapture=()=>{drag=null}
stage.onpointerup=e=>{
  if(!drag||paused||drag.view!==view)return
  const [u,v]=coords(e),dx=u-drag.u,dy=v-drag.v
  const {moved,scale}=drag
  drag=null
  if(view!=='room')stage.style.cursor='grab'
  if(moved){
    if(view==='close'&&scale===1&&Math.hypot(dx,dy)>60){
      act(Math.abs(dx)>Math.abs(dy)?dx>0?'left':'right':dy>0?'up':'down')
    }
    return
  }
  if(film)return
  if(panel||!aside.hidden){hidePanel();if(view!=='room')return}
  const [x,y]=active().point(u,v)
  if(view==='close'){
    const topic=interest(camera.frame().shot,x,y)
    if(topic)examine(topic)
    return
  }
  const npc=world.pick(x,y)
  if(npc){walkTo(npc.id==='gu'?'visitor':npc.id);return}
  const prop=target(x,y)
  if(prop){walkTo(prop[0]);return}
  showVerbs=false
  props.cancel()
  const [endX,dest]=actor.go([x,y])
  const frame=room.frame()
  const mark=$('#aim')
  mark.style.left=(frame.x+endX*frame.scale)/W*100+'%'
  mark.style.top=(frame.y+dest*frame.scale)/H*100+'%'
  mark.animate([{opacity:1,scale:.65},{opacity:0,scale:1.35}],520)
}
stage.ondblclick=()=>{active().cut(active().frame().shot);align()}
document.addEventListener('visibilitychange',()=>{if(!paused&&document.hidden)pause()})
let then=performance.now()
function tick(now){
  const dt=clamp((now-then)/1000,0,.15)
  then=now
  requestAnimationFrame(tick)
  if(paused)return
  elapsed+=dt
  const rate=view==='room'?speed:1
  clock+=dt*rate
  if((view!=='room'||panel)&&person().focus)person().attention=Math.max(person().attention,.38)
  world.tick(dt*rate,()=>fx('step'))
  props.tick(dt*rate)
  const news=world.events.tick(dt*rate,view==='room'&&!panel&&aside.hidden&&!scene.state.over)
  if(news){
    const notice=$('#incident')
    notice.textContent=news.message
    notice.hidden=false
    notice.dataset.until=elapsed+4.6
    fx(news.sound)
  }
  if(!$('#incident').hidden&&elapsed>Number($('#incident').dataset.until))$('#incident').hidden=true
  if(view==='room'){positions();if(showVerbs||actor.person.task==='rummage')align()}
  $('#verbs').hidden=!!props.pass||!showVerbs||actor.person.walking||!near()||!!panel||!aside.hidden||scene.state.over
  if(film&&film.at<elapsed)back()
  if(scene.state.over&&pauseAt<=elapsed){end('leave');return}
  if(elapsed>pauseAt)aside.hidden=true
  if(elapsed>until)line.hidden=true
  const wait=scene.wait(dt*rate,film||elapsed-lastSpeech<6||document.body.classList.contains('speaking'))
  if(wait){
    if(subject==='gu')showLine(wait)
    else if(wait.topic==='leave'){pauseAt=elapsed+3.7;subtitle(localize(world.people.gu.person.profile.voice.speaker,wait.key,voices[wait.key][1]).subtitle,'来客')}
    else if(!panel)subtitle(localize('gu',wait.key,voices[wait.key][1]).subtitle,'来客')
  }
  if(view==='close'){
    const {shot,scale}=camera.frame()
    const topic=scale>1.36&&interest(shot,...camera.point(W/2,H/2))
    if(standby!==topic){standby=topic;dwell=elapsed}
    if(topic&&!drag&&elapsed-dwell>.55)memory().notice(topic)
  }
  const f=active().frame()
  talking+=(voiceLevel()-talking)*(1-Math.exp(-18*dt))
  draw(f,elapsed,world.all,talking,f.scale<1.2&&!drag&&elapsed-lastLook>.5,person(),world.events.facts,props)
  if(scene.state.started){
    const left=Math.max(0,240-Math.floor(scene.state.seconds))
    const timer=Math.floor(left/60)+':'+String(left%60).padStart(2,'0')
    $('#hud').textContent=(scene.state.patience>6?'不耐烦　':'')+timer
  }
  const minutes=1247+Math.floor(clock/18)
  $('time').textContent=String(Math.floor(minutes/60)%24).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0')
}
reset()
$('#opening').hidden=true
requestAnimationFrame(tick)
