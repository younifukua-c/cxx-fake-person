import {estate} from './core/estate.js'
import {initLife} from './core/daily-life.js'
import {handsBusy} from './core/drinking.js'
import {kitchenHeat} from './core/temperature.js'
import {atGate} from './core/grounds.js'
import {tuneIn} from './core/conversation.js'
import {word} from './ui/question-book.js'
import {lifeUI} from './ui/life.js'
import {soundField} from './ui/hearing.js'
import {checkpoint,restoreWorld} from './core/checkpoint.js'
import {lightLevel} from './render/sight.js'
import {campaign} from './ui/campaign.js'
import {lookAt} from './ui/findings.js'
import {toast} from './ui/paper.js'
import {icon} from './icons.js'
import {night} from './core/catalog.js'
import {toggleMute,fx,setAmbience,mixHousehold} from './ambience.js'
import {W,H,clamp} from './render/lens.js'
import {manorCamera} from './render/manor-camera.js'
import {handling} from './core/handling.js'
import {newHousehold} from './core/household.js'
import {msg} from './languages.js'
import {$} from './ui/controls.js'
import {pauseMenu,outcomeMenu} from './ui/results.js'
import {displayName} from './ui/dialogue.js'
import {handCamera} from './ui/field-camera.js'
import {floorLight} from './render/camera-light.js'
import {identify,updateTime,sceneMinute} from './ui/overlay.js'
import {inspection} from './ui/inspection.js'
import {bindInput} from './ui/input.js'
import {gameStart,newSeed,previewVisitor} from './ui/game-start.js'
import {visitSession} from './ui/visit-session.js'
import {visitPanels} from './ui/visit-panels.js'
import {roomObjects} from './ui/room-objects.js'
import {roomPointer} from './ui/room-pointer.js'
import {playCommands} from './ui/play-commands.js'

const stage=$('#stage'),scrim=$('#scrim'),query=new URL(location.href)
const opening=await gameStart(query,stage)
const {classic,start,draw}=opening
let seed=opening.seed
const device=handCamera(stage,()=>handsBusy(actor?.person))
const room=manorCamera()
room.cut('lodge')
let camp,run,life,hearing,world,actor,scene,props,visit,panels,items,pointer,act
let clock=0,elapsed=0,speed=1,muted=!!start.muted,paused=false,ended=false
const now=()=>elapsed
const orbit=inspection(stage,{
  viewerHeight:()=>actor.person.height,
  clear:()=>panels.hidePanel(),refresh:()=>visit.overlay.hud(),now,save:()=>camp?.save(),
  allowed:topic=>visit.focus.view!=='patrol'||visit.focus.rounds.topics().includes(topic),
  blocked:()=>paused||camp?.blocked(),occupied:()=>panels.occupied,
  open:()=>panels.openKit(),
  detail:(...args)=>visit.dialogue.examine(...args),
  showPhone:display=>visit.showPhone(display),lower:()=>visit.finishGesture(),
  inspectHand(thumb){
    const p=visit.focus.person
    if(run){lookAt(run,p,'hand',p.profile.appearance.hands,thumb);camp.save()}
  },
  unavailable(text){visit.back();toast(text)},
  roomClue(x,y){visit.dialogue.offer(visit.focus.rounds.examine(x,y))},
  strap(){return visit.dialogue.offer(visit.focus.rounds.observe('strap'))}
})
function setSpeed(n){
  speed=n
  for(const button of document.querySelectorAll('[data-speed]'))button.setAttribute('aria-pressed',Number(button.dataset.speed)===n)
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
    visit.returnHome(true)
    camp.resolve(result)
    $('#hud').textContent=''
    document.body.dataset.admitted='true'
    visit.overlay.hud()
    return
  }
  ended=true;paused=true
  if(!visit.focus.rounds)fx(result==='admit'?'accept':'reject')
  panels.hidePanel();panels.clearLine()
  scrim.hidden=false
  $('#cash').innerHTML=icon('coin')+(result==='admit'?350:260)
  $('article').innerHTML=outcomeMenu(world,result,night.traits,$('time').textContent)
}
const playback={
  pause,setSpeed,
  get paused(){return paused},
  get ended(){return ended},
  resume(){paused=false;scrim.hidden=true},
  restart(reroll){if(reroll)seed=newSeed();reset()},
  sound(){muted=toggleMute();return muted}
}

function reset(){
  visit?.dispose()
  visit=null
  setAmbience('room');document.body.dataset.admitted='false'
  $('#population').innerHTML=icon('group')+'3/6'
  $('#incident').hidden=true
  if(classic)query.searchParams.set('seed',seed)
  history.replaceState(null,'',query)
  paused=ended=false
  scrim.hidden=true
  panels=visitPanels(now,()=>life?.menu.close())
  panels.hidePanel();panels.clearLine()
  delete document.body.dataset.gesture
  world=start.save?restoreWorld(start.save):newHousehold(seed,classic)
  actor=world.player;scene=world.people.gu.person.memory
  document.body.dataset.family='false'
  room.cut('lodge')
  elapsed=clock=0
  $('#cash').innerHTML=icon('coin')+'260'
  const flags={radio:false,coals:false,hasKey:false,completed:0,...start.save?.flags}
  props=handling(world,event=>items.signal(event),()=>run)
  if(!classic)beginCampaign(start.save,flags)
  hearing=soundField($('#sounds'),run,world)
  room.connect(classic?null:actor.person)
  visit=visitSession(world,run,{room,orbit,draw,panels,life,camp,props,flags,now,end,
    advanceClock:minute=>{clock=Math.max(clock,minute)}})
  items=roomObjects(world,run,props,flags,{camp,life,visit,panels})
  pointer=roomPointer(world,run,room,{props,life,orbit,visit,panels,walkTo:items.walkTo})
  act=playCommands(world,run,{life,camp,visit,panels,items,stage,room,draw,query,playback})
  visit.showActions(!visit.focus.left&&!life?.addressed())
  items.stock();setSpeed(1)
  visit.overlay.hud();visit.shade()
  if(run&&!start.save)panels.subtitle(msg('place.help'),'',7)
}

function beginCampaign(saved,flags){
  run=saved?.estate??estate(world)
  initLife(run,world,!!saved)
  if(saved){
    if(flags.radio)tuneIn(run,actor.person,'radio')
    props.box.taken=saved.box;props.box.lid=Number(saved.box)
    props.soup.delivered=saved.soup
    document.body.dataset.admitted=String(run.guest!=='waiting')
  }
  const returnHome=()=>visit.returnHome()
  const {hidePanel,clearLine,note}=panels
  const select=id=>visit.select(id)
  camp=campaign(run,world,()=>checkpoint(run,world,props,{
    ...flags,completed:visit?.focus.rounds?.completed??flags.completed
  }),{
    finishCapture:device.finish,
    drink(quick){
      if(visit.focus.view!=='room')return toast(msg('cup.room'))
      life.command(quick?'cup-quick':actor.person.cupId?'cup-toggle':'cup-fill')
    },
    pack:()=>props.putAway(),
    roster(){
      if(visit.focus.person.absent){
        visit.showActions(false);hidePanel();clearLine();actor.stop()
      }
      visit.overlay.hud()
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
    soup:props.soup,useItem:(...args)=>items.walkTo(...args),sit:id=>pointer.sitHere(id),stowCamera:device.stow,
    dismiss(){hidePanel();visit.showActions(false)},
    note,select,save:()=>camp.save(),waterChanged:()=>camp.changed(),open:page=>camp.show(page),
    clear(){hidePanel();clearLine();props.cancel();visit.showActions(false)},
    arrivedAtDoor(){visit.overlay.hud()},
    arrive(){
      if(!atGate(actor.person)||run.guest!=='waiting')return
      select('gu');world.people.gu.attend(actor.person,8)
      visit.showActions(true);visit.awaken();visit.overlay.hud()
    },
    speak(p,text,mode){
      hidePanel()
      if(mode==='call')visit.showActions(false)
      const speaker=mode==='call'?word('calledBack').replace('{name}',displayName(p)):displayName(p)
      panels.speak(text,speaker)
    }
  })
}

bindInput(stage,{
  active:()=>visit.orbiting()?orbit.lens:room,identify,
  paused:()=>paused||orbit.pending||visit.pending||camp?.blocked(),
  act:(...args)=>act(...args),hover:(u,v)=>pointer.hover(u,v),point(u,v){
    const source=pointer,sprint=source.point(u,v)
    if(sprint)return ()=>{if(pointer===source)sprint()}
  },
  moveCamera(){if(visit.focus.view==='room')visit.overlay.align()},
  working:()=>visit.focus.view==='room'&&life?.work.valid(),
  aim:(xy,down)=>life?.work.aim(xy,elapsed,props.bankAngle,down),release:()=>life?.work.release(),
  swing:(start,end)=>life?.work.swing(start,end,elapsed,props.bankAngle)})
stage.addEventListener('pointermove',e=>{
  if(!run||visit.focus.view!=='room'||!e.shiftKey||camp.blocked()||actor.person.walking||actor.person.active)return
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
  const {focus,pending}=visit
  const menu=paused||!!camp?.blocked()
  const blocked=menu||device.review()
  device.suspend(menu,blocked||orbit.pending||pending,ended||run?.ending)
  if(blocked||focus.view!=='room'||pending)mixHousehold(null)
  if(blocked)return
  elapsed+=dt
  visit.step(dt)
  if(focus.view==='patrol'||pending){
    panels.expire(false)
    if(!focus.left&&scene.state.over&&panels.canLeave){end('admit');return}
    if(focus.view==='patrol')renderFrame(dt)
    return
  }
  const rate=focus.view==='room'&&!life?.work.valid()?speed:1
  clock+=dt*rate
  camp?.step(dt*rate)
  if(focus.view!=='room'&&focus.person.focus)focus.person.attention=Math.max(focus.person.attention,dt*rate+.38)
  const steps=focus.view==='room'?hearing.footfall:null
  world.tick(dt*rate,steps,steps)
  life?.work.step(elapsed,dt)
  if(stage.dataset.seat!==(actor.person.seat||''))stage.dataset.seat=actor.person.seat||''
  props.tick(dt*rate)
  const news=world.events.tick(dt*rate,(!run||run.day===1&&run.guest!=='waiting')&&
    actor.person.zone!=='yard'&&focus.view==='room'&&panels.eventAllowed&&(!scene.state.over||focus.left))
  if(news){
    const notice=$('#incident')
    notice.textContent=msg('event.'+news.id,news.message)
    notice.hidden=false
    notice.dataset.until=elapsed+4.6
    fx(news.sound)
  }
  if(!$('#incident').hidden&&elapsed>Number($('#incident').dataset.until))$('#incident').hidden=true
  if(focus.view==='room'){
    room.step(dt)
    const frame=room.frame()
    visit.overlay.position(frame)
    const occupied=life?.update(frame,elapsed,panels.occupied||!!props.pass||!!focus.gesture,
      props.box.lid>0||actor.person.task==='rummage')
    hearing.update(frame,elapsed,occupied)
    if(life||focus.showVerbs||actor.person.task==='rummage')visit.overlay.align()
  }
  visit.overlay.update(life)
  if(!focus.left&&scene.state.over&&panels.canLeave){end('leave');return}
  panels.expire(true)
  visit.dialogue.wait(dt*rate)
  renderFrame(dt)
  updateTime(clock,scene.state,run?.minute)
  if(world.people.gu.person.absent)$('#hud').textContent=''
}
function renderFrame(dt){
  if(orbit.pending||visit.pending)return
  const talking=panels.articulation(dt)
  const {view}=visit.focus
  if(visit.orbiting())orbit.paint(elapsed,talking,device.lit)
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
await opening.ready(world.all)
then=performance.now()
requestAnimationFrame(tick)
if(classic)previewVisitor(query,visit,act,panels.clearLine)
