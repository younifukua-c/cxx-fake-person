import {word} from './question-book.js'
import {endTalk} from '../core/small-talk.js'
import {phoneOffer,stepPhone} from '../core/phone-actions.js'
import {toast} from './paper.js'
import {patrol} from '../core/rounds.js'
import {inspectionBearing} from '../core/inspection-bearing.js'
import {icon} from '../icons.js'
import {fx,setAmbience} from '../ambience.js'
import {msg} from '../languages.js'
import {$,btn} from './controls.js'
import {displayName} from './dialogue.js'
import {visitTime} from './overlay.js'
import {visitOverlay} from './visit-overlay.js'
import {visitorDialogue} from './visitor-dialogue.js'

// A visit owns the selected person and camera transitions. Both the dialogue
// and overlay read the current selection, including after a resident moves.
export function visitSession(world,run,{room,orbit,draw,panels,life,camp,props,flags,now,end,advanceClock}){
  const actor=world.player,scene=world.people.gu.person.memory
  const {hidePanel,clearLine,note,subtitle}=panels
  let subject='gu',view='room',selectedFromFloor=false,showVerbs=true
  let pendingVisit=false,performanceCue=null
  let rounds=run?.guest==='admit'?patrol(world.people.gu.person,flags.completed):null
  const person=()=>world.people[subject].person
  const left=()=>run&&(!run.people.gu.alive||['refuse','leave'].includes(run.guest))
  const orbiting=()=>['close','patrol'].includes(view)&&orbit.live()
  const focus={
    get person(){return person()},
    get subject(){return subject},
    get view(){return view},
    get elapsed(){return now()},
    get left(){return left()},
    get selectedFromFloor(){return selectedFromFloor},
    get showVerbs(){return showVerbs},
    get rounds(){return rounds},
    get hasKey(){return flags.hasKey},
    get gesture(){return performanceCue?.kind},
    photoFor:p=>mode=>mode==='mini'?draw.portrait(p):orbit.prepare().then(stage=>stage.portrait(p)),
    frame:()=>room.frame()
  }
  const overlay=visitOverlay(world,run,room,props,orbit,focus,panels)
  const {align,hud}=overlay
  const dialogue=visitorDialogue(world,run,focus,panels,{camp,life,approach,question,gesture:performGesture,showPhone})
  const {awaken,talkMenu,ask,showLine}=dialogue
  function question(){
    const last=run?.cases.find(c=>c.accounts[subject])
    if(last){hidePanel();camp.openCase(last,subject)}
  }
  const faceGuest=()=>actor.face(person())

  function select(id,fromFloor=false){
    selectedFromFloor=fromFloor
    if(fromFloor)showVerbs=true
    if(subject!==id){finishGesture(false);clearLine()}
    subject=id
    document.body.dataset.family=subject!=='gu'
    align()
  }
  function shade(){
    if(room?.eyes||!orbit.transitionsEnabled())return
    $('#blend').animate([{opacity:.63},{opacity:0}],{duration:245,easing:'ease-out'})
  }
  function inspect(){
    if(view!=='room')return
    hidePanel()
    if(!run||room?.eyes){actor.stop();faceGuest()}
    view='close'
    orbit.begin(person())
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
    performanceCue={kind,wearer,until:now()+seconds,after}
    hud()
  }
  function showPhone(display){
    if(view!=='room')orbit.offer(display)
    performGesture('phone',view==='room'?8:Infinity)
    if(view!=='room')performanceCue.offer=phoneOffer()
  }
  function updateOffer(dt){
    if(!performanceCue?.offer||!orbiting()||panels.occupied)return
    const event=performanceCue.offer(dt,orbit.phoneView,panels.lineFree)
    if(!event)return
    if(event!=='lower'&&(panels.lineFree)){
      panels.speak(msg('inspect.'+event),displayName(person()),{duration:2.6,voice:event==='offer'?1.15:1.8})
    }
    if(event!=='offer')finishGesture()
  }
  function back(){
    finishGesture(false)
    if(view==='patrol'){
      hidePanel();clearLine();view='room';setAmbience('room')
      hud();shade()
    }else if(view==='close'){
      hidePanel();view='room';hud();shade()
    }
  }
  function step(dt){
    if(performanceCue&&now()>=performanceCue.until)finishGesture()
    if(!orbit.pending&&!pendingVisit)for(const p of world.all)stepPhone(p,dt)
    updateOffer(dt)
  }
  function approach(fn,speaking=false,watching=false){
    endTalk(world,actor.person)
    selectedFromFloor=false
    hidePanel()
    const id=subject
    const done=()=>{if(subject===id){showVerbs=true;align();fn()}}
    if(view!=='room'){done();return}
    props.cancel()
    const cancel=reason=>toast(word(reason||'left'))
    if(watching){
      if(run&&!room?.eyes&&inspectionBearing(actor.person,person(),false).visible)return done()
      world.watch(subject,done,cancel)
      // Use the walk to load only the requested model. Arrival still owns the
      // camera, the live pose and the visibility check, even on a cache miss.
      if(actor.person.walking&&view==='room'){
        const model=person().profile.appearance.model
        orbit.prepare().then(stage=>stage.prepareSubject(model))
          .catch(error=>console.warn('Inspection preload failed',error))
      }
      return
    }
    world.approach(subject,done,cancel,speaking)
    if(speaking&&actor.person.walking)toast(word('approaching').replace('{name}',displayName(person())))
  }
  function callResident(){
    select('gu')
    showVerbs=false
    approach(()=>{
      const visit=rounds.at(world.people.gu.location())
      if(visit)nextVisit(visit)
      else inspect()
    },false,true)
  }
  function patrolAt(site){
    if(run?.day===1&&run.guest==='admit'&&view==='room'&&!pendingVisit)return rounds?.availableAt(site)
  }
  function inspectStop(site){
    const stop=patrolAt(site)
    if(!stop)return
    const notice=msg('inspect.meeting').replace('{name}',displayName(world.people.gu.person))
    const started=world.meetAt(site,()=>{
      if($('#toast').textContent===notice)$('#toast').hidden=true
      if(patrolAt(site)===stop)nextVisit(stop)
    },reason=>toast(word(reason)))
    if(started&&view==='room'&&!pendingVisit)toast(notice)
  }
  async function nextVisit(visit=rounds.next){
    const activePatrol=rounds
    if(!visit){if(run)back();else end('admit');return}
    select('gu')
    finishGesture(false)
    pendingVisit=true
    orbit.stop()
    hidePanel();clearLine()
    try{
      const stage=await orbit.prepare()
      await stage.prepareSubject(person().profile.appearance.model)
    }catch(error){
      if(rounds!==activePatrol)return
      console.error(error)
      note(visit.label,msg('noScene'),btn('retry',msg('retry'))+btn('finish',msg('finish')))
      return
    }finally{
      if(rounds===activePatrol)pendingVisit=false
    }
    if(rounds!==activePatrol)return
    if(!inspectionBearing(actor.person,person()).visible){
      back()
      toast(msg('inspect.lost'))
      return
    }
    const opening=rounds.enter(visit)
    // The single-night visit starts a conversation without the campaign's
    // meeting stop. Let the speaker face us for the opening reply, then resume.
    if(!run&&opening)world.people[subject].attend(actor.person,6)
    if(visit.time&&!run)advanceClock(visitTime(visit.time))
    $('#incident').hidden=true
    setAmbience(visit.location)
    view='patrol'
    orbit.begin(person(),visit)
    shade();showLine(opening)
  }
  function leaveGate(){
    if(!life?.gatePending())return
    // The guest follows their own route. The keeper stays where they answered.
    run.life.gate=false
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
  function returnHome(exitGate=false){
    props.putAway();actor.stop();hidePanel();clearLine()
    if(exitGate)leaveGate()
    finishGesture(false)
    showVerbs=false;view='room';setAmbience('room');hud()
    $('#incident').hidden=true
  }
  function command(id,items){
    const {panel}=panels
    if(orbit.obscured&&!['back','close','escape'].includes(id))return
    const active=()=>orbiting()?orbit.lens:room
    if(id==='lower'){finishGesture();return}
    if(id==='show-again'){
      if(orbiting()&&orbit.offered&&!performanceCue){clearLine();showPhone(orbit.display)}
      return
    }
    if(performanceCue?.kind==='write')return
    if((view==='close'||view==='patrol')&&orbit.command(id))return
    if(id==='homestead'&&view==='room'&&life){room.homestead();align();return}
    if(id==='reset-camera'){(room.eyes??active()).cut(active().frame().shot);align();return}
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
    if(items.command(id))return
    if(id==='decide'){
      if(subject!=='gu'&&view==='close')return
      if(subject!=='gu')select('gu')
    }
    if(id==='sign'){items.walkTo('ledger');return}
    if(id==='watch'){
      approach(()=>{
        if(subject==='gu'&&!rounds)awaken()
        inspect()
      },false,true)
      return
    }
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
  return {focus,dialogue,overlay,select,orbiting,step,approach,question,command,returnHome,patrolAt,inspectStop,
    dispose(){rounds=null;finishGesture(false);orbit.stop()},
    showPhone,finishGesture,back,awaken,shade,
    get pending(){return pendingVisit},
    showActions(on){showVerbs=on}}
}
