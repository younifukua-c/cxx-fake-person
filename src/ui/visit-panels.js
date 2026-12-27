import {clamp} from '../render/lens.js'
import {$,heading} from './controls.js'
import {positionSpeech} from './nearby-speech.js'

// One owner for overlays, question selection and the subtitle clock.
// Durations use simulation time so pauses never consume a reply.
export function visitPanels(now,closeMenu,reply){
  const line=$('#line'),aside=$('#aside'),choices=$('#choices')
  let source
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
  function unpin(){
    if(!source&&!line.dataset?.speaker)return
    source=null
    delete line.dataset.unseen
    delete line.dataset.below
    line.style.removeProperty('top')
    line.style.removeProperty('left')
    delete line.dataset.speaker
  }
  function subtitle(text,speaker='',duration=6,person){
    unpin()
    if(person&&document.body.dataset.run==='true'&&document.body.dataset.view==='room'&&!document.body.dataset.eyes)source=person
    line.innerHTML=(speaker?'<b>'+speaker+'</b>':'')+text
    if(source){
      line.dataset.unseen=''
      line.dataset.speaker=source.id
      const words=document.createElement('button')
      words.onclick=()=>{
        if(source!==person||line.hidden||line.dataset.unseen!=null||person.absent||person.private||person.visibility<.42)return
        reply?.(person)
      }
      words.append(...line.childNodes)
      line.append(words)
    }
    line.hidden=false
    until=now()+duration
  }
  function clearLine(){
    line.hidden=true
    unpin()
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
  function speak(text,speaker,{length=text.length,duration=6,voice=clamp(length*.14,1.2,5.4),person}={}){
    lastSpeech=now()
    subtitle(text,speaker,duration,person)
    speakingUntil=lastSpeech+voice
  }
  function expire(inRoom){
    if(inRoom&&now()>pauseAt&&!aside.querySelector('[data-do^="life-town-"]'))aside.hidden=true
    if(now()>until&&!line.hidden)clearLine()
  }
  function articulation(dt){
    const elapsed=now()
    const amount=elapsed<speakingUntil?Math.max(0,.35+.27*Math.sin(21*elapsed)+.22*Math.sin(35*elapsed)):0
    talking+=(amount-talking)*(1-Math.exp(-18*dt))
    return talking
  }
  return {hidePanel,note,subtitle,speak,clearLine,openBook,openKit,expire,articulation,
    leaveRoom(){
      if(!source)return
      const words=line.querySelector('button')
      if(words)words.replaceWith(...words.childNodes)
      unpin()
    },
    position(frame){if(source&&!line.hidden)positionSpeech(line,frame,source)},
    get panel(){return panel},
    get occupied(){return !!panel||!aside.hidden},
    get eventAllowed(){return (!panel||!!questions)&&aside.hidden},
    get lineFree(){return line.hidden||now()>=until},
    get canLeave(){return now()>=pauseAt},
    get justSpoke(){return now()-lastSpeech<6},
    departing(){pauseAt=now()+3.7},
    question:id=>questions?.get(id)}
}
