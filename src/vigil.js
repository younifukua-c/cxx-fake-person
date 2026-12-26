import {estate,record} from './core/estate.js'
import {initLife} from './core/daily-life.js'
import {handsBusy} from './core/drinking.js'
import {rackAt} from './render/river-camera.js'
import {currentMeal,kitchenHeat,lightFire,switchOn} from './core/temperature.js'
import {atGate,samePlace,siteAt,yard} from './core/grounds.js'
import {groundPoint} from './core/property-space.js'
import {seatAt,seats} from './core/furniture.js'
import {onShelf} from './render/cup-positions.js'
import {chat,voiceMode} from './core/recollections.js'
import {briefRemark,pranks,socialBeat,tuneIn} from './core/conversation.js'
import {socialEffect} from './core/relationships.js'
import {identityCard,forgetPortrait} from './ui/identity-card.js'
import {showBook,label,word} from './ui/question-book.js'
import {endTalk} from './core/small-talk.js'
import {lifeUI} from './ui/life.js'
import {soundField} from './ui/hearing.js'
import {phoneOffer,stepPhone} from './core/phone-actions.js'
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
import {toggleMute,fx,setAmbience,mixHousehold,prepareAudio} from './ambience.js'
import {W,H,clamp} from './render/lens.js'
import {manorCamera} from './render/manor-camera.js'
import {target,stops,facing} from './core/room.js'
import {handling} from './core/handling.js'
import {picture} from './render/illustration.js'
import {newHousehold} from './core/household.js'
import {tasks} from './core/actions.js'
import {caption,msg,loadLanguage} from './languages.js'

import {$,btn,heading} from './ui/controls.js'
import {pauseMenu,outcomeMenu} from './ui/results.js'
import {conversation,displayName,papers} from './ui/dialogue.js'
import {handCamera} from './ui/field-camera.js'
import {floorLight} from './render/camera-light.js'
import {mountOverlay,identify,positions,alignToPerson,describeView,markDestination,updateTime,visitTime,sceneMinute} from './ui/overlay.js'
import {inspection} from './ui/inspection.js'
import {bindInput} from './ui/input.js'

const stage=$('#stage'),line=$('#line'),aside=$('#aside'),choices=$('#choices'),scrim=$('#scrim')
let questions,selectedFromFloor=false

const newSeed=()=>Math.floor(Math.random()*1e9)
const query=new URL(location.href)
let seed=/^\d{1,9}$/.test(query.searchParams.get('seed'))?Number(query.searchParams.get('seed')):newSeed()
document.documentElement.lang=await loadLanguage(query.searchParams.get('lang'))
document.title=msg('title')
mountOverlay(Object.keys(night.cast))
prepareAudio()
const classic=query.searchParams.has('seed')&&!query.searchParams.has('campaign')
const start=classic||query.searchParams.has('new')?{}:await titleScreen()
if(query.searchParams.has('new')){query.searchParams.delete('new');history.replaceState(null,'',query)}
if(start.save)seed=start.save.estate.seed
else if(/^\d{1,9}$/.test(query.searchParams.get('campaign')))seed=Number(query.searchParams.get('campaign'))
// Announce actual stages, including cold starts from a saved game.
const loading=document.createElement('p')
loading.className='estateLoading'
loading.setAttribute('role','status')
const openingPanel=$('#cover').hidden?$('#opening'):$('.coverPanel')
openingPanel.append(loading)
function loadingStep(id){
  loading.textContent=msg('loading.'+id)
}
loadingStep('cast')
const draw=await picture(stage,!classic)
const device=handCamera(stage,()=>handsBusy(actor?.person))
const room=manorCamera()
room.cut('lodge')
let camp,run,life,hearing
let world,actor,scene,subject='gu',pointed='',clock=0,view='room',performanceCue=null,elapsed=0,until=0,lastSpeech=-10
let rounds=null,pendingVisit=false
let panel='',paused=false,ended=false,pauseAt=0
let talking=0,radio=false,coals=false,hasKey=false
let speakingUntil=0
let speed=1,muted=!!start.muted,showVerbs=true,props
const person=()=>world.people[subject].person
const memory=()=>person().memory

const left=()=>run&&(!run.people.gu.alive||['refuse','leave'].includes(run.guest))
const near=()=>!person().absent&&nearPerson()
function nearPerson(){
  const p=person(),hero=actor.person
  if(p.private||hero.private)return false
  if(p.zone==='outside')return atGate(hero)
  if(!samePlace(hero,p))return false
  if(subject==='gu'&&!rounds)return Math.hypot(hero.x-stops.visitor[0],hero.y-stops.visitor[1])<40
  return Math.hypot(hero.x-p.x,hero.y-p.y)<305
}
function behind(){
  const p=person(),viewer=actor.person
  return subject==='gu'&&(viewer.x-p.x)*Math.cos(p.heading)+(viewer.y-p.y)*2.18*Math.sin(p.heading)<-32
}
const faceGuest=()=>actor.face(person())

function select(id){
  selectedFromFloor=false
  if(subject!==id){finishGesture(false);clearLine()}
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
  viewerHeight:()=>actor.person.height,
  clear:hidePanel,refresh:hud,now:()=>elapsed,save:()=>camp?.save(),
  allowed:topic=>view!=='patrol'||rounds.topics().includes(topic),
  blocked:()=>paused||camp?.blocked(),occupied:()=>!!panel||!aside.hidden,
  open(){hidePanel();panel='kit';choices.classList.remove('atLeft')},
  detail:examine,showPhone,lower:finishGesture,
  inspectHand(thumb){if(run){lookAt(run,person(),'hand',person().profile.appearance.hands,thumb);camp.save()}},
  unavailable(text){back();toast(text)},
  roomClue(x,y){offer(rounds.examine(x,y))},
  strap(){return offer(rounds.observe('strap'))}
})
const orbiting=()=>['close','patrol'].includes(view)&&orbit.live()
const active=()=>orbiting()?orbit.lens:room
function offer(topics){
  if(!topics.length)return false
  talkMenu('object',topics)
  return true
}
const photoFor=p=>mode=>mode==='mini'?draw.portrait(p):orbit.prepare().then(stage=>stage.portrait(p))
let cardOwner
function selectedCard(verbs){
  const p=person()
  if(verbs.hidden||view!=='room'){
    if(cardOwner){verbs.querySelector('.identityCard')?.remove();cardOwner=null}
    return
  }
  if(p!==cardOwner){
    verbs.querySelector('.identityCard')?.remove()
    verbs.prepend(identityCard(p,photoFor(p)))
    cardOwner=p
  }
  const name=verbs.querySelector('strong'),label=displayName(p)
  if(name.textContent!==label)name.textContent=label
  verbs.toggleAttribute('data-picked',selectedFromFloor)
  verbs.toggleAttribute('data-scare',pranks(run,actor.person).length>0)
}
function align(){
  alignToPerson(room.frame(),person(),props?.box.lid>0||actor.person.task==='rummage')
}
function hud(){
  if(view==='patrol'){
    describeVisit(rounds.current(),run?.day>1?null:rounds.next,run?(run.clock?time(run.minute):''):undefined)
    orbit.decorate()
  }else{
    if(view==='room'){
      orbit.stop()
      // Keep the hit boxes at the same floor coordinates even before the
      // first animation frame after entering or returning to the lodge.
      positions(room.frame(),world,pointed,panel,elapsed)
    }
    describeView(view,rounds)
    if(view==='close')orbit.decorate()
  }
  if(view!=='room'){
    if(performanceCue?.kind==='phone')$('#action').insertAdjacentHTML('afterbegin',btn('lower',msg('inspect.lower')))
    else if(!performanceCue&&orbit.offered)$('#action').insertAdjacentHTML('afterbegin',btn('show-again',msg('inspect.again')))
  }
  if(view==='patrol')return
  if(run&&(world.people.gu.person.absent||rounds&&!rounds.next||rounds&&run.day>1)){
    const decide=$('#action [data-do=decide]')
    if(decide)decide.innerHTML=icon('moon')+' 过夜 <kbd>Q</kbd>'
  }
  align()
}
function shade(){
  $('#blend').animate([{opacity:.63},{opacity:0}],{duration:245,easing:'ease-out'})
}
function hidePanel(){
  life?.menu.close()
  panel=''
  choices.hidden=true
  questions=null
  delete choices.dataset.book
  delete choices.dataset.actions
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
  orbit.begin(person(),fromBack)
  if(performanceCue?.kind==='phone')showPhone()
  shade()
}
// These gestures own no camera. They can be interrupted without changing
// the observed person, the lens, the conversation or the room position.
function finishGesture(notify=true){
  if(!performanceCue)return
  const {wearer,after}=performanceCue
  wearer.gesture=null
  performanceCue=null
  delete document.body.dataset.gesture
  hud()
  if(notify)after?.()
}
function performGesture(kind,seconds,after){
  const wearer=person()
  if(performanceCue?.wearer!==wearer||performanceCue?.kind!==kind)finishGesture(false)
  wearer.gesture=kind
  document.body.dataset.gesture=kind
  performanceCue={kind,wearer,until:elapsed+seconds,after}
  hud()
}
function showPhone(display){
  if(view!=='room')orbit.offer(display)
  performGesture('phone',view==='room'?8:Infinity)
  if(view!=='room')performanceCue.offer=phoneOffer()
}
function updateOffer(dt){
  if(!performanceCue?.offer||!orbiting()||panel||!aside.hidden)return
  const event=performanceCue.offer(dt,orbit.phoneView,line.hidden||elapsed>=until)
  if(!event)return
  if(event!=='lower'&&(line.hidden||elapsed>=until)){
    lastSpeech=elapsed
    subtitle(msg('inspect.'+event),displayName(person()),2.6)
    speakingUntil=elapsed+(event==='offer'?1.15:1.8)
  }
  if(event!=='offer')finishGesture()
}
function back(){
  finishGesture(false)
  if(view==='patrol'){
    hidePanel();clearLine();view='room';setAmbience('room')
    world.people.gu.resume()
    hud();shade()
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
  if(topic==='sign'){
    fx('page')
    const doc=papers(world.people.gu.person)
    const show=()=>note(doc.title,doc.text,(person().profile.dialogue.date?btn('ask-date',msg('askDate')):'')+btn('decide',msg('decideLodging')))
    performGesture('write',2.5,show)
  }else if(data.gesture==='phone')showPhone()
  if(topic==='leave'){pauseAt=elapsed+3.7;hidePanel();if(subject!=='gu')world.people[subject].resume()}
}
function ask(t){
  if(scene.state.over&&!left())return
  hidePanel()

  world.people[subject].attend(actor.person,6)
  const repeated=memory().state.asked.has(t)
  const data=memory().say(t)
  if(run&&data&&repeated)socialEffect(run,actor.person,person(),'repeat')
  if(run&&data&&run.people[subject].home)chat(run,person(),actor.person,caption(person(),data),true)
  if(data)showLine(data)
}
function approach(fn,speaking=false){
  endTalk(world,actor.person)
  selectedFromFloor=false
  hidePanel()
  const id=subject
  const done=()=>{if(subject===id){showVerbs=true;align();fn()}}
  if(view!=='room'){done();return}
  props.cancel()
  world.approach(subject,done,reason=>toast(word(reason||'left')),speaking)
  if(speaking&&actor.person.walking)toast(word('approaching').replace('{name}',displayName(person())))
}
function talkMenu(tab='talk',follow){
  hidePanel()
  panel=tab
  const frame=room.frame()
  const p=person(),floor=(p.zone==='hall'?frame.hall:frame.yard)??frame
  const x=(floor.x+p.x*floor.scale)*100/W
  choices.classList.toggle('atLeft',view==='room'&&x>50)
  choices.style.setProperty('--actor-x',x+'%')
  if(tab==='talk'||tab==='actions'||follow){
    questions=showBook(choices,run,actor.person,p,{room:view==='room',actions:tab==='actions',
      visit:view==='patrol'?rounds.topics():null,follow},photoFor(p))
    return
  }
  choices.innerHTML=conversation(tab,person(),hasKey,run?.life?.memories[actor.person.id])
  choices.hidden=false
  choices.scrollTop=0
}
function awaken(){
  if(memory().state.started)return
  memory().state.started=true
  showLine(memory().say('hello',true))
}
function walkTo(id,intent){
  if(view!=='room'||scene.state.over&&!left())return

  if(life&&id==='kitchen'&&currentMeal(run)){life.command('kitchen');return}
  if(life&&!life.free())return
  if(life?.gatePending()){
    if(id==='exit'||id==='visitor'&&life.addressed()){life.command('gate');return}
    if(id==='ledger'||id==='rates'){
      if(life.addressed()){note('铁门登记','登记簿在外院铁门边。',btn('life-gate','走去铁门'));return}
      select('gu');awaken()
      if(id==='rates'){ask('price');return}
      if(!scene.state.asked.has('sign'))ask('sign')
      else note(msg('ledger'),papers(person()).text,btn('decide',msg('decideGuest')))
      return
    }
    if(id==='kitchen'){camp.show('warehouse');return}
  }
  if(life&&id==='exit'){life.command('yard');return}
  if(life&&actor.person.zone==='yard'&&!['visitor','mom','dad'].includes(id)){
    life.cross('hall',()=>walkTo(id,intent));return
  }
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
  if(rounds&&(id==='ledger'||id==='rates')){
    note(msg('registered'),papers(world.people.gu.person).text,btn('notes',msg('testimony')))
    select('gu')
    return
  }
  if(id==='visitor'||id==='dad'||id==='mom'){
    select(id==='visitor'?'gu':id)
    if(actor.person.walking)actor.stop()
    selectedFromFloor=showVerbs=true
    return
  }
  if(id==='rates'||id==='ledger'){
    select('gu')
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
      lightFire(run,coals)
      note(msg('stove'),coals?msg('fireOn'):msg('fireOff'))
      fx('step')
    }
    if(id==='radio'||id==='tv'){
      switchOn(run,id)
      if(id==='radio'){fx('radio');radio=true;scene.notice('bridge')}
      const fresh=tuneIn(run,actor.person,id)
      const report=(id==='radio'?msg('bulletin')+'<br><br>':'')+word('report.'+id)
      note(word(id+'Name'),report+(fresh?'<br><br>'+word('learn'):''))
      camp?.save()
    }
    if(id==='map'){scene.notice('water');if(run){camp.show('map');return}note(msg('tableMap'),msg('route')+(radio?msg('bridgeClosed'):''))}
    if(id==='kitchen'&&run&&(left()||!run.stock.food))return camp.show('warehouse')
    if(id==='kitchen')note(msg('mother'),props.soup.delivered?msg('warmSoup'):msg('giveSoup'),props.soup.delivered?'':btn('soup',msg('sendSoup')))
    if(id==='phone'){
      if(intent==='directory'){life.command('town-book');return}
      const dad=world.people.dad.person
      fx('radio')
      const status=dad.absent?'听筒里只有电流声。':msg('dadDuty')+(dad.walking?msg('walkingIndoor'):tasks[dad.task])+'。'
      note(msg('switchboard'),status,(dad.absent?'':btn('call',msg('call')))+(life?btn('life-town-book',msg('town.name')):''))
    }
    if(id==='exit'){
      const facts=world.events.facts
      const marks=facts.has('printsInside')?msg('printsIndoor'):msg('printsOutdoor')
      note(msg('porch'),marks+(facts.has('latched')?msg('secured'):''),facts.has('latched')?'':btn('secure',msg('lockDoor')))
    }
  }
  const work={radio:'radio',tv:'look',phone:'phone',drawer:'search',ledger:'inspect',stove:'warm'}
  actor.go([x,y],()=>{
    actor.person.target=facing[id]??-1.55
    if(!work[id])return arrive()
    actor.perform(work[id],id==='radio'||id==='tv'?1.46:.88,arrive)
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
  finishGesture(false)
  pendingVisit=true
  orbit.stop()
  hidePanel();clearLine()
  try{
    const stage=await orbit.prepare()
    await stage.prepareRoom(person().profile.appearance.model,visit.portrait.shot)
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
  orbit.begin(person(),false,visit.portrait.shot)
  shade();showLine(opening)
}
function leaveGate(){
  if(!life?.gatePending())return
  run.life.gate=false
  life.command('home')
}
function admit(){
  if(!world.admit())return
  leaveGate()
  rounds=patrol(person())
  if(!rounds){end('admit');return}
  if(run)camp.resolve('admit')
  else $('#cash').innerHTML=icon('coin')+'350'
  if(!run)$('#population').innerHTML=icon('group')+'4/6'
  $('#incident').hidden=true
  fx('accept')
  hidePanel();clearLine();view='room';showVerbs=true
  document.body.dataset.admitted='true'
  hud();if(!life)shade()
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
    leaveGate()
    finishGesture(false)
    view='room';showVerbs=false
    camp.resolve(result)
    $('#hud').textContent=''
    document.body.dataset.admitted='true'
    setAmbience('room');hud()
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
  paused=ended=radio=coals=hasKey=false
  scrim.hidden=true;hidePanel();clearLine()
  performanceCue=null;delete document.body.dataset.gesture;view='room'
  world=start.save?restoreWorld(start.save):newHousehold(seed,classic)
  actor=world.player;scene=world.people.gu.person.memory;subject='gu';document.body.dataset.family='false';clock=0
  room.cut('lodge')
  elapsed=0;lastSpeech=-10
  $('#cash').innerHTML=icon('coin')+'260'
  props=handling(world,signal,()=>run)
  if(!classic)beginCampaign(start.save)
  hearing=soundField($('#sounds'),run,world)
  room.connect(classic?null:actor.person)
  selectedFromFloor=false
  showVerbs=!left()&&!life?.addressed();stock();setSpeed(1)
  hud();shade()
  if(run&&!start.save)subtitle(msg('place.help'),'',7)
}
function beginCampaign(saved){
  run=saved?.estate??estate(world)
  initLife(run,world,!!saved)
  if(saved){
    const flags=saved.flags
    ;({radio,coals,hasKey}=flags)
    if(radio)tuneIn(run,actor.person,'radio')
    props.box.taken=saved.box;props.box.lid=Number(saved.box)
    props.soup.delivered=saved.soup
    if(run.guest==='admit')rounds=patrol(world.people.gu.person,flags.completed)
    document.body.dataset.admitted=String(run.guest!=='waiting')
  }
  function returnHome(){
    props.putAway();actor.stop();hidePanel();clearLine();finishGesture(false)
    showVerbs=false;view='room';setAmbience('room');hud()
    $('#incident').hidden=true
  }
  camp=campaign(run,world,()=>checkpoint(run,world,props,{radio,coals,hasKey,completed:rounds?.completed||0}),{
    finishCapture:device.finish,
    drink(quick){
      if(view!=='room')return toast(msg('cup.room'))
      life.command(quick?'cup-quick':actor.person.cupId?'cup-toggle':'cup-fill')
    },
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
  life=lifeUI(run,world,{
    focusWork:mode=>room.cut(mode||'lodge'),
    editStats:['127.0.0.1','localhost','[::1]'].includes(query.hostname)&&query.searchParams.get('stats')==='edit',
    soup:props.soup,useItem:walkTo,sit:sitHere,stowCamera:device.stow,
    dismiss(){hidePanel();showVerbs=false},
    note,select,save:()=>camp.save(),waterChanged:()=>camp.changed(),open:page=>camp.show(page),
    clear(){hidePanel();clearLine();props.cancel();showVerbs=false},
    arrivedAtDoor(){hud()},
    arrive(){
      if(!atGate(actor.person)||run.guest!=='waiting')return
      select('gu');world.people.gu.attend(actor.person,8)
      showVerbs=true;awaken();hud()
    },
    speak(p,text,mode){
      hidePanel()
      if(mode==='call')showVerbs=false
      lastSpeech=elapsed
      speakingUntil=elapsed+clamp(text.length*.14,1.2,5.4)
      const speaker=mode==='call'?word('calledBack').replace('{name}',displayName(p)):displayName(p)
      subtitle(text,speaker)
    }
  })
}
function respondTo(row){
  const p=person(),hero=actor.person
  if(view==='room')clearLine()
  const brief=view==='room'&&life&&run?.people[p.id]?.home&&briefRemark(row)
  function reply(){
    if(row.id==='question'){act(row.id);return}
    if(row.topic){ask(row.topic);return}
    if(row.id.startsWith('life-')){life.command(row.id.slice(5),p);return}
    const answer=socialBeat(run,hero,p,row)
    if(!answer)return toast(word('busy'))
    const text=word(answer.startsWith('weather.')?answer:'answer.'+answer)
    if(brief)return life.reply(p,label(p,row),text)
    if(run){
      chat(run,hero,p,label(p,row))
      chat(run,p,hero,text,true)
      camp.save()
    }
    subtitle(text,displayName(p),5)
    lastSpeech=elapsed;speakingUntil=elapsed+2.3
  }
  if(brief){
    if(!life.free()||p.serving||p.exchange&&p.exchange!==hero.exchange)return toast(word('busy'))
    if(voiceMode(run,hero,p)){
      // A passing word doesn't cancel a walk, turn a cook away from the
      // stove or make a seated family member get up.
      endTalk(world,hero)
      return reply()
    }
  }
  approach(reply,brief)
}
function act(id,value){
  if(life?.gardening())return
  if(camp?.blocked())return
  if(!paused&&questions?.has(id))return respondTo(questions.get(id))
  if(life&&view==='room'){
    if(id==='river-trail'){
      if(!paused&&!panel&&life.free()&&!actor.person.active&&!actor.person.holding&&!life.work.valid()&&stage.dataset.world==='estate'){
        room.cut('lodge')
        life.command('trail')
      }
      return
    }
    if(id==='escape'&&life.work.cancel())return
    if(id==='escape'&&life.water.close())return
    if(id==='escape'&&life.menu.showing()){life.menu.back();return}
    if(!id.startsWith('life-')&&id!=='item')life.menu.close()
    if(id==='escape'&&!$('#heatPanel').hidden){life.command('heat');return}
    if(id==='escape'&&!$('#naturePanel').hidden){life.panel.toggle();return}
    if(/^life-(about-|promise-|signal-|test$|people$)/.test(id)){
      approach(()=>life.command(id.slice(5),person()))
      return
    }
    if(id.startsWith('life-')){life.command(id.slice(5),person());return}
    if(!life.free()&&!['escape','pause','speed','reset-camera','close'].includes(id))return
    if(life.addressed()&&(['decide','admit','refuse','sign'].includes(id)||subject==='gu'&&
        (['talk','watch','observe','notes','actions'].includes(id)||id.startsWith('ask-')))){
      note('铁门登记','到铁门前才能当面交谈和登记。',btn('life-gate','走去铁门'))
      return
    }
  }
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
  if(run&&person().absent&&['talk','watch','observe','notes','actions'].includes(id)&&view==='room'){
    toast('先点一位在场的住户');return
  }
  if(id==='escape'){
    if(paused)act('resume')
    else if(panel||!aside.hidden)hidePanel()
    else if(performanceCue)finishGesture()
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
  if(id==='item'){if(life)life.inspect(value);else walkTo(value);return}
  if(id==='observe')id=view==='room'?'watch':'back'
  if(id==='style'){
    if(view!=='room')return
    draw.switchStyle(world.all).then(style=>{
      if(!style)return
      for(const p of world.all)forgetPortrait(p)
      cardOwner=null
      if(style==='woodcut')query.searchParams.set('style',style)
      else query.searchParams.delete('style')
      history.replaceState(null,'',query)
      toast(msg('style.'+style))
    }).catch(error=>{console.error(error);toast(msg('style.failed'))})
    return
  }
  if(id==='lower'){finishGesture();return}
  if(id==='show-again'){
    if(orbiting()&&orbit.offered&&!performanceCue){clearLine();showPhone(orbit.display)}
    return
  }
  if(performanceCue?.kind==='write')return
  if((view==='close'||view==='patrol')&&orbit.command(id))return
  if(id==='homestead'&&view==='room'&&life){room.homestead();align();return}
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
      if(id==='watch'){callResident();return}
      if(id==='notes'){talkMenu('notes');return}
      if(id==='sign'||id.startsWith('ask-'))return
    }
  }
  if(scene.state.over&&!left())return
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
    if(actor.person.cupId||actor.person.cupMotion||world.people.mom.person.cupId||world.people.mom.person.cupMotion)return toast(msg('cup.hands'))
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
  if(['talk','notes','decide','actions'].includes(id)){
    if(panel===id){hidePanel();return}
    if(id==='decide')approach(()=>{awaken();talkMenu(id)})
    else talkMenu(id)
    return
  }
  if(id.startsWith('ask-')){ask(id.slice(4));return}
}
// Only a hit on the actual hand mesh can record an extra digit.
function examine(topic,thumb=false){
  if(!topic)return
  hidePanel()
  memory().notice(topic)
  if(run){lookAt(run,person(),topic,person().profile.appearance.hands,thumb);camp.save()}
  offer(memory().relatedTopics(topic))
}
function hover(u,v){
  if(view!=='room')return 'grab'
  const {local:xy,zone}=groundPoint(room.frame(),u,v)
  if(life&&zone==='yard'&&rackAt(...xy,actor.person,run.life))return 'pointer'
  pointed=world.pick(...room.point(u,v))?.id||''
  if(life&&actor.person.zone!==zone)return 'pointer'
  return (pointed||life&&siteAt(actor.person.zone,...xy)||zone==='hall'&&(seatAt(...xy)||target(...xy)))?'pointer':room.frame().scale>1?'grab':'default'
}
function sitHere(id){
  const p=actor.person
  if(p.holding||p.transfer)return toast('先放好手上的东西')
  if(!actor.available(id))return toast('这里已经有人了')
  showVerbs=false
  life?.menu.close()
  props.cancel()
  if(p.seat===id){
    actor.go(seats[id].entry)
    return
  }
  const go=()=>{
    if(!actor.takeSeat(id))return toast('这里已经有人了')
    if(run?.life&&id.startsWith('dining-'))run.life.chair=id
    markDestination(room.frame(),seats[id].at)
  }
  if(life)life.cross('hall',go)
  else go()
}
function moveCamera(){
  if(view==='room')align()
}
function point(u,v){
  const p=actor?.person,previous=p?.goal
  pickPoint(u,v)
  if(view!=='room'||!p?.walking||!p.goal||previous===p.goal)return
  return ()=>{
    if(view!=='room'||p!==actor.person||!p.walking||p.seatGoal||p.holding||p.transfer)return
    if(life)life.sprint()
    else p.running=true
  }
}
function pickPoint(u,v){
  if(orbit.pending||pendingVisit||performanceCue?.kind==='write')return
  if(panel||!aside.hidden){hidePanel();if(view!=='room')return}
  if(orbiting()){orbit.point(u,v);return}
  if(view!=='room')return
  if(life&&!life.free())return
  endTalk(world,actor.person)
  const {local:[x,y],zone}=groundPoint(room.frame(),u,v)
  const tool=life&&zone==='yard'&&rackAt(x,y,actor.person,run.life)
  if(tool)return life.inspect('fishing',tool)
  const prop=zone==='hall'&&target(x,y)
  const npc=world.pick(...room.point(u,v))
  const site=life&&siteAt(zone,x,y)
  if(life&&zone==='hall'&&onShelf(x,y)){life.inspect('cups');return}
  if(life?.menu.showing()&&!site&&!life.menu.known(prop?.[0]))life.menu.close()
  if(npc&&prop?.[0]!=='ledger'){walkTo(npc.id==='gu'?'visitor':npc.id);return}
  const chair=zone==='hall'&&seatAt(x,y)
  if(chair){sitHere(chair);return}
  if(site){life.inspect(site);return}
  if(life&&prop&&life.menu.known(prop[0])){
    life.inspect(prop[0]==='exit'&&actor.person.zone==='yard'?'home':prop[0])
    return
  }
  if(life&&zone!==actor.person.zone){
    if(zone==='yard'&&!yard.walkable([x,y]))return
    life.cross(zone,()=>prop?walkTo(prop[0]):actor.go([x,y]))
    return
  }
  if(prop){walkTo(prop[0]);return}
  showVerbs=false
  props.cancel()
  markDestination(room.frame(),actor.go([x,y]))
}
bindInput(stage,{active,identify,paused:()=>paused||orbit.pending||pendingVisit||camp?.blocked(),act,hover,point,moveCamera,
  working:()=>view==='room'&&life?.work.valid(),
  aim:(xy,down)=>life?.work.aim(xy,elapsed,props.bankAngle,down),release:()=>life?.work.release(),
  swing:(start,end)=>life?.work.swing(start,end,elapsed,props.bankAngle)})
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
  if(life?.gardening()){
    device.suspend(true,true,false)
    mixHousehold(null)
    if(!document.hidden&&!camp.blocked()){
      world.tick(dt)
      camp.step(dt)
    }
    return
  }
  const menu=paused||!!camp?.blocked()
  const blocked=menu||device.review()
  device.suspend(menu,blocked||orbit.pending||pendingVisit,ended||run?.ending)
  if(blocked||view!=='room'||pendingVisit)mixHousehold(null)
  if(blocked)return
  elapsed+=dt
  if(performanceCue&&elapsed>=performanceCue.until)finishGesture()
  if(!orbit.pending&&!pendingVisit)for(const p of world.all)stepPhone(p,dt)
  updateOffer(dt)
  if(view==='patrol'||pendingVisit){
    if(elapsed>until)line.hidden=true
    if(!left()&&scene.state.over&&pauseAt<=elapsed){end('admit');return}
    if(view==='patrol')renderFrame(dt)
    return
  }
  const rate=view==='room'&&!life?.work.valid()?speed:1
  clock+=dt*rate
  camp?.step(dt*rate)
  if(view!=='room'&&person().focus)person().attention=Math.max(person().attention,dt*rate+.38)
  const steps=view==='room'?hearing.footfall:null
  world.tick(dt*rate,steps,steps)
  life?.work.step(elapsed,dt)
  if(stage.dataset.seat!==(actor.person.seat||''))stage.dataset.seat=actor.person.seat||''
  props.tick(dt*rate)
  const news=world.events.tick(dt*rate,(!run||run.day===1&&run.guest!=='waiting')&&
    actor.person.zone!=='yard'&&view==='room'&&(!panel||!!questions)&&aside.hidden&&(!scene.state.over||left()))
  if(news){
    const notice=$('#incident')
    notice.textContent=msg('event.'+news.id,news.message)
    notice.hidden=false
    notice.dataset.until=elapsed+4.6
    fx(news.sound)
  }
  if(!$('#incident').hidden&&elapsed>Number($('#incident').dataset.until))$('#incident').hidden=true
  if(view==='room'){
    room.step(dt)
    const frame=room.frame()
    positions(frame,world,pointed,panel,elapsed)
    const occupied=life?.update(frame,elapsed,!!panel||!aside.hidden||!!props.pass||!!performanceCue,
      props.box.lid>0||actor.person.task==='rummage')
    hearing.update(frame,elapsed,occupied)
    if(life||showVerbs||actor.person.task==='rummage')align()
  }
  const selected=selectedFromFloor&&!person().absent&&!person().private&&samePlace(actor.person,person())&&!(person().visibility<.42)
  $('#verbs').hidden=!!life?.menu.showing()||!!props.pass||!showVerbs||actor.person.walking||!selected&&!near()||!!panel||!aside.hidden||scene.state.over&&!left()
  selectedCard($('#verbs'))
  if(!left()&&scene.state.over&&pauseAt<=elapsed){end('leave');return}
  if(elapsed>pauseAt&&!aside.querySelector('[data-do^="life-town-"]'))aside.hidden=true
  if(elapsed>until)line.hidden=true
  const wait=!world.people.gu.person.absent&&scene.wait(dt*rate,performanceCue?.kind==='write'||elapsed-lastSpeech<6)
  if(wait){
    if(subject==='gu')showLine(wait)
    else if(wait.topic==='leave'){pauseAt=elapsed+3.7;subtitle(caption(world.people.gu.person,wait),msg('visitor'))}
    else if(!panel)subtitle(caption(world.people.gu.person,wait),msg('visitor'))
  }
  renderFrame(dt)
  updateTime(clock,scene.state,run?.minute)
  if(world.people.gu.person.absent)$('#hud').textContent=''
}
function renderFrame(dt){
  if(orbit.pending||pendingVisit)return
  const articulation=elapsed<speakingUntil?Math.max(0,.35+.27*Math.sin(21*elapsed)+.22*Math.sin(35*elapsed)):0
  talking+=(articulation-talking)*(1-Math.exp(-18*dt))
  if(orbiting())orbit.paint(elapsed,talking,device.lit)
  else if(view==='room'){
    props.life=run?.life
    props.riverJob=life?.work.current()
    props.bankAngle=0
    props.clock=run?.clock?run.minute:null
    props.heat=run?kitchenHeat(run,world.all):null
    const frame=room.frame()
    draw(frame,elapsed,world.all,world.events.facts,props,lightLevel(run))
    if(device.lit)floorLight(stage,frame,actor.person)
  }else return
  device.frame(view,actor.person.zone??'hall',run?.day??1,sceneMinute(clock,run?.minute))
}
reset()
loadingStep('estate')
await draw.prepare(world.all,loadingStep)
loading.remove()
then=performance.now()
$('#cover').hidden=true
$('#opening').hidden=true
requestAnimationFrame(tick)
const inspectionTarget=query.searchParams.get('inspect')
if(classic&&['gu','dad','mom'].includes(inspectionTarget)){
  select(inspectionTarget)
  act('watch')
  // Single-night motion preview only. It doesn't ask a question, inspect
  // a pocket or mark the phone as discovered.
  if(inspectionTarget==='gu'&&query.searchParams.get('demo')==='phone'&&view==='close'){
    clearLine()
    const album=query.searchParams.get('device')==='working'
    showPhone(album?'album':undefined)
    const entry=document.createElement('a')
    entry.id='storyEntry'
    entry.href=query.searchParams.has('lang')?'/?lang='+encodeURIComponent(document.documentElement.lang):'/'
    entry.textContent=msg('inspect.play')
    if(album)entry.dataset.preview=msg('inspect.demoPhone')
    $('#game').append(entry)
  }
}
