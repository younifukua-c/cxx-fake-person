import {clamp} from '../render/lens.js'
import {$,heading} from './controls.js'

// One owner for overlays, question selection and the subtitle clock.
// Durations use simulation time so pauses never consume a reply.
export function visitPanels(now,closeMenu){
  const line=$('#line'),aside=$('#aside'),choices=$('#choices')
  let questions,panel='',until=0,pauseAt=0,lastSpeech=-10,speakingUntil=0,talking=0
  function hidePanel(){
    closeMenu()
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
    pauseAt=now()+12
  }
  function subtitle(text,speaker='',duration=6){
    line.innerHTML=(speaker?'<b>'+speaker+'</b>':'')+text
    line.hidden=false
    until=now()+duration
  }
  function clearLine(){
    line.hidden=true
    speakingUntil=0
  }
  function openBook(tab,position,fill){
    hidePanel()
    panel=tab
    choices.classList.toggle('atLeft',position.left)
    choices.style.setProperty('--actor-x',position.x+'%')
    questions=fill(choices)
  }
  function openKit(){
    hidePanel()
    panel='kit'
    choices.classList.remove('atLeft')
  }
  function speak(text,speaker,{length=text.length,duration=6,voice=clamp(length*.14,1.2,5.4)}={}){
    lastSpeech=now()
    subtitle(text,speaker,duration)
    speakingUntil=lastSpeech+voice
  }
  function expire(inRoom){
    if(inRoom&&now()>pauseAt&&!aside.querySelector('[data-do^="life-town-"]'))aside.hidden=true
    if(now()>until)line.hidden=true
  }
  function articulation(dt){
    const elapsed=now()
    const amount=elapsed<speakingUntil?Math.max(0,.35+.27*Math.sin(21*elapsed)+.22*Math.sin(35*elapsed)):0
    talking+=(amount-talking)*(1-Math.exp(-18*dt))
    return talking
  }
  return {hidePanel,note,subtitle,speak,clearLine,openBook,openKit,expire,articulation,
    get panel(){return panel},
    get occupied(){return !!panel||!aside.hidden},
    get eventAllowed(){return (!panel||!!questions)&&aside.hidden},
    get lineFree(){return line.hidden||now()>=until},
    get canLeave(){return now()>=pauseAt},
    get justSpoke(){return now()-lastSpeech<6},
    departing(){pauseAt=now()+3.7},
    question:id=>questions?.get(id)}
}
