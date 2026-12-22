import {estate,record} from './core/estate.js'
import {checkpoint,restoreWorld} from './core/checkpoint.js'
import {lightLevel} from './render/sight.js'
import {campaign} from './ui/campaign.js'
import {learn,lookAt} from './ui/findings.js'
import {toast,time} from './ui/paper.js'
import {titleScreen} from './ui/title.js'
import {patrol} from './core/rounds.js'
import {describeVisit} from './ui/rounds.js'
import {icon} from './icons.js'
import {night} from './core/catalog.js'
import {toggleMute,fx,setAmbience} from './ambience.js'
import {W,H,clamp,lens,interest} from './render/lens.js'
import {target,stops,facing} from './core/room.js'
import {handling} from './core/handling.js'
import {picture} from './render/illustration.js'
import {household} from './core/household.js'
import {tasks} from './core/actions.js'
import {caption,msg,loadLanguage} from './languages.js'

import {$,btn,heading} from './ui/controls.js'
import {pauseMenu,outcomeMenu} from './ui/results.js'
import {conversation,displayName,followUps,papers} from './ui/dialogue.js'
import {mountOverlay,identify,positions,alignToPerson,describeView,markDestination,updateTime,visitTime} from './ui/overlay.js'
import {inspection} from './ui/inspection.js'
import {bindInput} from './ui/input.js'

const stage=$('#stage'),line=$('#line'),aside=$('#aside'),choices=$('#choices'),scrim=$('#scrim')

const newSeed=()=>Math.floor(Math.random()*1e9)
const query=new URL(location.href)
let seed=/^\d{1,9}$/.test(query.searchParams.get('seed'))?Number(query.searchParams.get('seed')):newSeed()
document.documentElement.lang=await loadLanguage(query.searchParams.get('lang'))
document.title=msg('title')
mountOverlay(Object.keys(night.cast))
const classic=query.searchParams.has('seed')&&!query.searchParams.has('campaign')
const start=classic||query.searchParams.has('new')?{}:await titleScreen()
if(query.searchParams.has('new')){query.searchParams.delete('new');history.replaceState(null,'',query)}
if(start.save)seed=start.save.estate.seed
else if(/^\d{1,9}$/.test(query.searchParams.get('campaign')))seed=Number(query.searchParams.get('campaign'))
const draw=await picture(stage)
const room=lens(),camera=lens(),insert=lens()
room.cut('lodge')
let camp,run
let world,actor,scene,subject='gu',pointed='',clock=0,view='room',film=null,elapsed=0,until=0,lastSpeech=-10
let rounds=null,pendingVisit=false
let panel='',paused=false,ended=false,pauseAt=0
let talking=0,lastLook=0,seen=false,radio=false,coals=false,hasKey=false
let speakingUntil=0,standby='',dwell=0
let speed=1,lastBehind=false,muted=!!start.muted,showVerbs=true,props
const person=()=>world.people[subject].person
const memory=()=>person().memory

const left=()=>run&&(!run.people.gu.alive||['refuse','leave'].includes(run.guest))
const near=()=>!person().absent&&nearPerson()
const nearPerson=()=>subject==='gu'&&!rounds?Math.hypot(actor.person.x-stops.visitor[0],actor.person.y-stops.visitor[1])<40:
  Math.hypot(actor.person.x-person().x,actor.person.y-person().y)<305
function behind(){
  const p=person(),viewer=actor.person
  return subject==='gu'&&(viewer.x-p.x)*Math.cos(p.heading)+(viewer.y-p.y)*2.18*Math.sin(p.heading)<-32
}
const faceGuest=()=>actor.face(person())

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
  if(run){camp?.changed();return}
  $('#food').innerHTML=icon('rice')+(8+Number(props.box.taken)-Number(props.soup.delivered))
}
function signal(item){
  if(item==='hinge')fx('page')
  if(item==='clink')fx('tick')
  if(item==='supply'){
    if(run){run.stock.food++;record(run,{kind:'supply'})}
    stock();fx('accept')}
  if(run&&(item==='empty'||item==='stored')){camp.show('warehouse');return}
  if(item==='empty')note(msg('supplyBox'),msg('emptyBox'))
  if(item==='stored')note(msg('supplyBox'),msg('stored'))
  if(item==='served'){
    if(run)run.stock.food=Math.max(0,run.stock.food-1)
    stock();awaken()
    scene.state.patience=Math.max(0,scene.state.patience-3)
    showVerbs=true;align()
    note(msg('soup'),msg('served'))
  }
}
const orbit=inspection(stage,{
  clear:hidePanel,refresh:hud,warn:toast,now:()=>elapsed,save:()=>camp?.save(),
  allowed:topic=>view!=='patrol'||rounds.topics().includes(topic),
  blocked:()=>paused||camp?.blocked(),occupied:()=>!!panel||!aside.hidden,
  open(){hidePanel();panel='kit';choices.classList.remove('atLeft')},
  detail(shot,topic){
    if(shot){camera.cut(shot);shade()}
    if(topic)examine(topic)
  }
})
const orbiting=()=>['close','patrol'].includes(view)&&orbit.live()
const active=()=>view==='room'?room:view==='insert'?insert:orbiting()?orbit.lens:camera
function align(){
  alignToPerson(room.frame(),person(),props?.box.lid>0||actor.person.task==='rummage')
}
function hud(){
  if(view==='patrol'){
    describeVisit(rounds.current(),run?.day>1?null:rounds.next,run?(run.clock?time(run.minute):''):undefined)
    if(orbit.active)orbit.decorate()
    else $('#action').insertAdjacentHTML('afterbegin',btn('orbit',msg('inspect.orbit')+' <kbd>F</kbd>'))
    return
  }
  if(view==='room')orbit.stop()
  describeView(view,film,rounds)
  if(view==='close')orbit.decorate()
  if(run&&!film&&(world.people.gu.person.absent||rounds&&!rounds.next||rounds&&run.day>1)){
    const decide=$('#action [data-do=decide]')
    if(decide)decide.innerHTML=icon('moon')+' 过夜 <kbd>Q</kbd>'
  }
  align()
}
function shade(){
  $('#blend').animate([{opacity:.63},{opacity:0}],{duration:245,easing:'ease-out'})
}
function hidePanel(){
  panel=''
  choices.hidden=true
  delete choices.dataset.kit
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
  line.hidden=true
  speakingUntil=0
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
  orbit.begin(person(),fromBack)
  if(!orbit.active)hud()
  shade()
}
function startInsert(shot,seconds,after){
  hidePanel()
  film={back:view,at:elapsed+seconds,after}
  insert.cut(shot);view='insert'
  hud();shade()
}
function back(){
  if(view==='patrol'){
    hidePanel();clearLine();view='room';setAmbience('room')
    world.people.gu.resume()
    hud();shade()
  }else if(film){
    const previous=film
    view=previous.back;film=null;person().gesture=null
    hud();shade();previous.after?.()
  }else if(view==='close'){
    hidePanel();view='room';hud();shade()
  }
}
function showLine(data){
  if(!data)return
  const {topic}=data
  world.events.apply(data.effects,subject)
  if(run){learn(run,person(),topic);camp.save()}
  lastSpeech=elapsed
  subtitle(caption(person(),data),displayName(person()),topic==='contact'?7:6)
  speakingUntil=elapsed+clamp(data.text.length*.14,1.2,5.4)
  person().attention=Math.max(6,person().attention)
  if(data.shot)person().gesture=topic==='sign'?'write':'phone'
  if(topic==='sign'){
    fx('page')
    const doc=papers(world.people.gu.person)
    const show=()=>note(doc.title,doc.text,(person().profile.dialogue.date?btn('ask-date',msg('askDate')):'')+btn('decide',msg('decideLodging')))
    if(data.shot)startInsert(data.shot,5.3,show)
    else show()
  }else if(data.shot)startInsert(data.shot,data.seconds||7.4)
  if(topic==='leave'){pauseAt=elapsed+3.7;hidePanel();if(subject!=='gu')world.people[subject].resume()}
}
function ask(t){
  if(scene.state.over&&!left())return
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
  const frame=room.frame()
  choices.classList.toggle('atLeft',view==='room'&&frame.x+person().x*frame.scale>W*.55)
  choices.innerHTML=conversation(tab,person(),hasKey,view==='patrol'?rounds.topics():null)
  if(run&&tab==='talk'){
    const last=run.cases.find(c=>c.accounts[subject])
    if(last)choices.querySelector('.head').insertAdjacentHTML('afterend',btn('question','第 '+last.day+' 夜，你在做什么？','next'))
  }
  choices.hidden=false
  choices.scrollTop=0
}
function awaken(){
  if(memory().state.started)return
  memory().state.started=true
  showLine(memory().say('hello',true))
}
function walkTo(id){
  if(view!=='room'||scene.state.over&&!left())return
  if((left()||world.people.gu.person.absent)&&['visitor','ledger','rates'].includes(id)){camp.show('log');return}
  if(run&&id==='kitchen'&&(world.people.mom.person.absent||world.people.gu.person.absent)){camp.show('warehouse');return}
  hidePanel()
  props.cancel()
  if(actor.person.holding){
    if(id==='visitor'||id==='kitchen'){select('gu');props.deliver()}
    else note(msg('soup'),msg('carrying'),btn('soup',msg('continueSoup')))
    return
  }
  if(id==='store'){showVerbs=false;props.openBox();return}
  if(id==='visitor'&&rounds){callResident();return}
  if(rounds&&(id==='ledger'||id==='rates')){
    note(msg('registered'),papers(world.people.gu.person).text,btn('notes',msg('testimony')))
    select('gu')
    return
  }
  if(id==='visitor'||id==='dad'||id==='mom'){
    select(id==='visitor'?'gu':id)
    showVerbs=false
    approach(awaken)
    return
  }
  if(id==='rates'||id==='ledger'){
    select('gu')
    world.people.gu.attend(actor.person,9)
  }
  const [x,y]=stops[id==='kitchen'?'mother':id]
  showVerbs=false
  const arrive=()=>{
    if(id==='rates'||id==='ledger')faceGuest()

    if(['visitor','rates','ledger'].includes(id))awaken()
    if(id==='rates'){ask('price');note(msg('rates'),msg('rateList'),btn('ask-room',msg('stay')));return}
    if(id==='ledger'){
      if(!scene.state.asked.has('sign'))ask('sign')
      else note(msg('ledger'),papers(world.people.gu.person).text,btn('decide',msg('decideGuest')))
      return
    }
    fx('page')
    if(id==='drawer'){
      const clockReady=run&&!run.clock&&!run.foundClock
      note(msg('drawer'),(hasKey?msg('emptyDrawer'):msg('keyDetail'))+(clockReady?'<br>绒布底下还压着一座停摆的小钟。':''),
        (hasKey?'':btn('take',msg('takeKey')))+(clockReady?btn('clock','取出座钟，拧紧发条'):''))
    }
    if(id==='stove'){
      coals=!coals
      note(msg('stove'),coals?msg('fireOn'):msg('fireOff'))
      fx('step')
    }
    if(id==='radio'){

      fx('radio');radio=true
      scene.notice('bridge')
      note(msg('station'),msg('bulletin'))
    }
    if(id==='map'){scene.notice('water');if(run){camp.show('map');return}note(msg('tableMap'),msg('route')+(radio?msg('bridgeClosed'):''))}
    if(id==='kitchen'&&run&&(left()||!run.stock.food))return camp.show('warehouse')
    if(id==='kitchen')note(msg('mother'),props.soup.delivered?msg('warmSoup'):msg('giveSoup'),props.soup.delivered?'':btn('soup',msg('sendSoup')))
    if(id==='phone'&&world.people.dad.person.absent){note(msg('switchboard'),'听筒里只有电流声。');return}
    if(id==='phone'){fx('radio');note(msg('switchboard'),msg('dadDuty')+(world.people.dad.person.walking?msg('walkingIndoor'):tasks[world.people.dad.person.task])+'。',btn('call',msg('call')))}
    if(id==='exit'){
      const facts=world.events.facts
      const marks=facts.has('printsInside')?msg('printsIndoor'):msg('printsOutdoor')
      note(msg('porch'),marks+(facts.has('latched')?msg('secured'):''),facts.has('latched')?'':btn('secure',msg('lockDoor')))
    }
  }
  const work={radio:'radio',phone:'phone',drawer:'search',ledger:'inspect',stove:'warm'}
  actor.go([x,y],()=>{
    actor.person.target=facing[id]??-1.55
    if(!work[id])return arrive()
    actor.perform(work[id],id==='radio'?1.46:.88,arrive)
  })
}
function callResident(){
  select('gu')
  const visit=rounds.at(world.people.gu.location())
  if(!visit){
    subtitle(msg('waitUntilStopped'),'',2.5)
    return
  }
  showVerbs=false
  approach(()=>nextVisit(visit))
}
async function nextVisit(visit=rounds.next){
  const activePatrol=rounds
  if(!visit){if(run)camp.show('night');else end('admit');return}
  select('gu')
  pendingVisit=true
  orbit.stop()
  hidePanel();clearLine()
  try{
    await draw.prepare(visit.portrait.shot)
  }catch(error){
    console.error(error)
    note(visit.label,msg('noScene'),btn('retry',msg('retry'))+btn('finish',msg('finish')))
    return
  }finally{
    if(rounds===activePatrol)pendingVisit=false
  }
  if(rounds!==activePatrol)return
  const opening=rounds.enter(visit)
  if(visit.time&&(!run||run.day===1)){
    clock=Math.max(clock,visitTime(visit.time))
    if(run)run.minute=Math.max(run.minute,1247+visitTime(visit.time)/18)
  }
  $('#incident').hidden=true
  setAmbience(visit.location)
  view='patrol'
  camera.cut(visit.portrait.shot)
  orbit.begin(person(),false,visit.portrait.shot)
  if(!orbit.active)hud()
  shade();showLine(opening)
}
function admit(){
  if(!world.admit())return
  rounds=patrol(person())
  if(!rounds){end('admit');return}
  if(run)camp.resolve('admit')
  else $('#cash').innerHTML=icon('coin')+'350'
  if(!run)$('#population').innerHTML=icon('group')+'4/6'
  $('#incident').hidden=true
  fx('accept')
  hidePanel();clearLine();view='room';showVerbs=true
  document.body.dataset.admitted='true'
  hud();shade()
  subtitle(msg('paid'),msg('barnRoom'),5)
}
function pause(){
  if(camp){camp.show('pause');return}
  paused=true
  scrim.hidden=false
  $('article').innerHTML=pauseMenu(seed,muted)
}
function end(result){
  if(run){
    if(result==='admit'){camp.show('night');return}
    props.putAway();actor.stop();hidePanel();clearLine()
    view='room';film=null;showVerbs=false
    camp.resolve(result)
    $('#hud').textContent=''
    document.body.dataset.admitted='true'
    setAmbience('room');hud();shade()
    return
  }
  ended=true;paused=true
  if(!rounds)fx(result==='admit'?'accept':'reject')
  hidePanel();clearLine()
  scrim.hidden=false
  $('#cash').innerHTML=icon('coin')+(result==='admit'?350:260)
  $('article').innerHTML=outcomeMenu(world,result,night.traits,$('time').textContent)
}
function reset(){
  rounds=null;pendingVisit=false
  setAmbience('room');document.body.dataset.admitted='false'
  $('#population').innerHTML=icon('group')+'3/6'
  $('#incident').hidden=true
  if(classic)query.searchParams.set('seed',seed)
  history.replaceState(null,'',query)
  paused=ended=radio=coals=seen=hasKey=false
  scrim.hidden=true;hidePanel();clearLine()
  film=null;view='room'
  world=start.save?restoreWorld(start.save):household(seed,classic?{}:{zhou:{traits:[]}})
  actor=world.player;scene=world.people.gu.person.memory;subject='gu';document.body.dataset.family='false';clock=0
  room.cut('lodge');camera.cut('gu')
  elapsed=0;lastSpeech=-10;standby=''
  $('#cash').innerHTML=icon('coin')+'260'
  props=handling(world,signal)
  if(!classic)beginCampaign(start.save)
  showVerbs=!left();lastBehind=false;stock();setSpeed(1)
  hud();shade()
  if(run&&!start.save)subtitle('点人交谈或观察　·　按住 Shift 移动鼠标，转身看向屋内','',7)
}
function beginCampaign(saved){
  run=saved?.estate??estate(world)
  if(saved){
    const flags=saved.flags
    ;({radio,coals,hasKey}=flags)
    props.box.taken=saved.box;props.box.lid=Number(saved.box)
    props.soup.delivered=saved.soup
    if(run.guest==='admit')rounds=patrol(world.people.gu.person,flags.completed)
    document.body.dataset.admitted=String(run.guest!=='waiting')
  }
  function returnHome(){
    props.putAway();actor.stop();hidePanel();clearLine();film=null
    showVerbs=false;view='room';setAmbience('room');hud()
    $('#incident').hidden=true
  }
  camp=campaign(run,world,()=>checkpoint(run,world,props,{radio,coals,hasKey,completed:rounds?.completed||0}),{
    pack:()=>props.putAway(),
    roster(){
      if(person().absent){
        showVerbs=false;hidePanel();clearLine();actor.stop()
      }
      hud()
    },
    morning(){
      for(const p of world.all)p.memory.state.patience=0
      returnHome()
      for(const h of Object.values(world.people))h.resume()
    },
    returned:returnHome,
    decide:()=>{returnHome();act('decide')},
    interview:id=>{returnHome();select(id);act('talk')}
  },muted)
}
function act(id,value){
  if(camp?.blocked())return
  if(run&&id==='clock'){
    run.foundClock=true;run.clock=true
    camp.changed('座钟恢复走动，时间已显示在右上角')
    note(msg('drawer'),'滴答声重新响了起来。',hasKey?'':btn('take',msg('takeKey')))
    return
  }
  if(run&&id==='question'){
    const last=run.cases.find(c=>c.accounts[subject])
    if(last){hidePanel();camp.openCase(last,subject)}
    return
  }
  if(run&&id==='decide'&&(world.people.gu.person.absent||rounds&&(!rounds.next||run.day>1))){camp.show('night');return}
  if(run&&person().absent&&['talk','watch','observe','more','notes'].includes(id)&&view==='room'){
    toast('先点一位在场的住户');return
  }
  if(id==='escape'){
    if(paused)act('resume')
    else if(panel||!aside.hidden)hidePanel()
    else if(view!=='room')back()
    else pause()
    return
  }
  if(id==='reroll'){seed=newSeed();reset();return}
  if(id==='again'){reset();return}
  if(ended)return
  if(id==='resume'){
    paused=false;scrim.hidden=true
    return
  }
  if(paused&&!['sound','full'].includes(id))return
  if(id==='sound'){
    muted=toggleMute()
    const el=$('[data-do="sound"]')
    el.innerHTML=muted?msg('unmute'):msg('mute')
    el.title=muted?msg('unmute'):msg('mute');el.setAttribute('aria-label',el.title);return
  }
  if(id==='full'){
    if(document.fullscreenElement)document.exitFullscreen()
    else $('#game').requestFullscreen().catch(()=>{})
    return
  }
  if(id==='pause'){pause();return}
  if(pendingVisit)return
  if(id==='speed'){setSpeed(value);return}
  if(id==='item'){walkTo(value);return}
  if(id==='observe')id=view==='room'?'watch':'back'
  if(id==='style'){
    if(view!=='room')return
    draw.switchStyle().then(style=>{
      if(!style)return
      if(style==='woodcut')query.searchParams.set('style',style)
      else query.searchParams.delete('style')
      history.replaceState(null,'',query)
      toast(msg('style.'+style))
    }).catch(error=>{console.error(error);toast(msg('style.failed'))})
    return
  }
  if(view==='patrol'&&id==='orbit'&&!orbit.active){
    hidePanel()
    orbit.begin(person(),false,rounds.current().portrait.shot)
    return
  }
  if((view==='close'||view==='patrol')&&orbit.command(id))return
  if(id==='reset-camera'){active().cut(active().frame().shot);align();return}
  if(id==='close'){hidePanel();return}
  if(view==='patrol'||rounds&&['retry','finish'].includes(id)){
    if(id==='finish'){end('admit');return}
    if(id==='decide'||id==='retry'){nextVisit();return}
    if(id==='back'){back();return}
    if(id==='notes'||id==='talk'){
      const tab=id
      if(tab===panel)hidePanel()
      else talkMenu(tab)
    }else if(id.startsWith('ask-')&&rounds.topics().includes(id.slice(4)))ask(id.slice(4))
    return
  }
  if(id==='back'){back();return}
  if(rounds&&view==='room'){
    if(id==='decide'){props.cancel();nextVisit();return}
    if(subject==='gu'){
      if(['watch','talk'].includes(id)){callResident();return}
      if(id==='notes'){talkMenu('notes');return}
      if(id==='sign'||id.startsWith('ask-'))return
    }
  }
  if(film||scene.state.over&&!left())return
  if(id==='secure'){
    hidePanel()
    actor.person.target=.2
    actor.perform('watch',1.25,()=>{
      world.events.apply({add:['latched']},actor.person.id)
      fx('tick')
      note(msg('porch'),msg('locked'))
    })
    return
  }
  if(id==='take'){hasKey=true;fx('accept');camp?.save()
    note(msg('keyName'),msg('storedKey'),run&&!run.clock&&!run.foundClock?btn('clock','取出座钟，拧紧发条'):'');return}
  if(id==='soup'){
    if(run&&(!run.stock.food||world.people.gu.person.absent||world.people.mom.person.absent)){camp.show('warehouse');return}
    hidePanel()
    select('gu')
    props.deliver()
    return
  }
  if(id==='call'){
    fx('radio')
    const own=actor.person
    const reply=own.memory.say('duty',true)
    if(reply)subtitle(caption(own,reply),own.name)
    note(msg('attendance'),world.all.filter(p=>!p.absent&&(p.id!=='gu'||run?.guest==='admit')).map(p=>p.name+'　·　'+(p.walking?msg('walking'):msg('action.'+p.task,tasks[p.task]))).join('<br>'))
    return
  }
  if(id==='decide'){
    if(subject!=='gu'&&view==='close')return
    if(subject!=='gu')select('gu')
  }
  if(id==='sign'){walkTo('ledger');return}
  if(id==='watch'){approach(()=>{awaken();inspect(behind())});return}
  if(id==='admit'&&scene.state.asked.has('sign')){admit();return}
  if(id==='refuse'){end(id);return}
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
  if(run){lookAt(run,person(),topic,camera.frame().shot);camp.save()}
  const related=memory().relatedTopics(topic)
  if(!related.length)return
  choices.innerHTML=followUps(person(),related)
  choices.hidden=false
  panel='object'
}
function hover(u,v){
  if(view!=='room')return 'grab'
  const xy=room.point(u,v)
  pointed=world.pick(...xy)?.id||''
  return (pointed||target(...xy))?'pointer':room.frame().scale>1?'grab':'default'
}
function moveCamera(u,v){
  if(view==='room'){align();return}
  lastLook=elapsed
  if(orbiting()||orbit.pending)return
  if(view==='patrol'&&u!==undefined&&camera.frame().scale>1.36)rounds.examine(...camera.point(u,v))
  if(view==='close'&&u!==undefined&&camera.frame().scale>1.36){
    const topic=interest(camera.frame().shot,...camera.point(u,v))
    if(topic)memory().notice(topic)
  }
}
function point(u,v){
  if(film||orbit.pending||pendingVisit)return
  if(panel||!aside.hidden){hidePanel();if(view!=='room')return}
  if(orbiting()){orbit.point(u,v);return}
  const [x,y]=active().point(u,v)
  if(view==='patrol'){
    const topics=rounds.examine(x,y)
    if(topics.length){
      choices.innerHTML=followUps(person(),topics)
      choices.hidden=false
      panel='object'
    }
    return
  }
  if(view==='close'){
    const topic=interest(camera.frame().shot,x,y)
    if(topic)examine(topic)
    return
  }
  const prop=target(x,y)
  if(prop?.[0]==='ledger'){walkTo('ledger');return}
  const npc=world.pick(x,y)
  if(npc){walkTo(npc.id==='gu'?'visitor':npc.id);return}
  if(prop){walkTo(prop[0]);return}
  showVerbs=false
  props.cancel()
  markDestination(room.frame(),actor.go([x,y]))
}
const dragging=bindInput(stage,{active,identify,paused:()=>paused||camp?.blocked(),act,hover,point,moveCamera})
stage.addEventListener('pointermove',e=>{
  if(!run||view!=='room'||!e.shiftKey||camp.blocked()||actor.person.walking||actor.person.active)return
  const box=stage.getBoundingClientRect()
  const [x,y]=room.point((e.clientX-box.left)*W/box.width,(e.clientY-box.top)*H/box.height)
  actor.face({x,y})
})
let then=performance.now()
function tick(now){
  const dt=clamp((now-then)/1000,0,.15)
  then=now
  requestAnimationFrame(tick)
  if(paused||camp?.blocked())return
  elapsed+=dt
  if(view==='patrol'||pendingVisit){
    if(elapsed>until)line.hidden=true
    if(!left()&&scene.state.over&&pauseAt<=elapsed){end('admit');return}
    if(view==='patrol')renderFrame(dt)
    return
  }
  const rate=view==='room'?speed:1
  clock+=dt*rate
  camp?.step(dt*rate)
  if((view!=='room'||panel)&&person().focus)person().attention=Math.max(person().attention,.38)
  world.tick(dt*rate,()=>fx('step'))
  props.tick(dt*rate)
  const news=world.events.tick(dt*rate,view==='room'&&!panel&&aside.hidden&&(!scene.state.over||left()))
  if(news){
    const notice=$('#incident')
    notice.textContent=msg('event.'+news.id,news.message)
    notice.hidden=false
    notice.dataset.until=elapsed+4.6
    fx(news.sound)
  }
  if(!$('#incident').hidden&&elapsed>Number($('#incident').dataset.until))$('#incident').hidden=true
  if(view==='room'){positions(room.frame(),world,pointed,panel,elapsed);if(showVerbs||actor.person.task==='rummage')align()}
  $('#verbs').hidden=!!props.pass||!showVerbs||actor.person.walking||!near()||!!panel||!aside.hidden||scene.state.over&&!left()
  if(film&&film.at<elapsed)back()
  if(!left()&&scene.state.over&&pauseAt<=elapsed){end('leave');return}
  if(elapsed>pauseAt)aside.hidden=true
  if(elapsed>until)line.hidden=true
  const wait=!world.people.gu.person.absent&&scene.wait(dt*rate,film||elapsed-lastSpeech<6)
  if(wait){
    if(subject==='gu')showLine(wait)
    else if(wait.topic==='leave'){pauseAt=elapsed+3.7;subtitle(caption(world.people.gu.person,wait),msg('visitor'))}
    else if(!panel)subtitle(caption(world.people.gu.person,wait),msg('visitor'))
  }
  if(view==='close'&&!orbiting()&&!orbit.pending){
    const {shot,scale}=camera.frame()
    const topic=scale>1.36&&interest(shot,...camera.point(W/2,H/2))
    if(standby!==topic){standby=topic;dwell=elapsed}
    if(topic&&!dragging()&&elapsed-dwell>.55)memory().notice(topic)
  }
  renderFrame(dt)
  updateTime(clock,scene.state,run?.minute)
  if(world.people.gu.person.absent)$('#hud').textContent=''
}
function renderFrame(dt){
  if(!film&&(orbit.pending||pendingVisit))return
  const f=active().frame()
  const articulation=elapsed<speakingUntil?Math.max(0,.35+.27*Math.sin(21*elapsed)+.22*Math.sin(35*elapsed)):0
  talking+=(articulation-talking)*(1-Math.exp(-18*dt))
  if(orbiting()){orbit.paint(elapsed,talking);return}
  props.clock=run?.clock?run.minute:null
  draw(f,elapsed,world.all,talking,f.scale<1.2&&!dragging()&&elapsed-lastLook>.5,person(),world.events.facts,props,lightLevel(run))
}
reset()
$('#cover').hidden=true
$('#opening').hidden=true
requestAnimationFrame(tick)
const inspectionTarget=query.searchParams.get('inspect')
if(classic&&['gu','dad','mom'].includes(inspectionTarget)){
  select(inspectionTarget)
  act('watch')
}
