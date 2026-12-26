import {atGate,samePlace} from '../core/grounds.js'
import {pranks} from '../core/conversation.js'
import {identityCard} from './identity-card.js'
import {time} from './paper.js'
import {describeVisit} from './rounds.js'
import {icon} from '../icons.js'
import {stops} from '../core/room.js'
import {msg} from '../languages.js'
import {$,btn} from './controls.js'
import {displayName} from './dialogue.js'
import {positions,alignToPerson,describeView} from './overlay.js'

export function visitOverlay(world,run,room,props,orbit,focus,panels){
  const actor=world.player
  const person=()=>focus.person
  const near=()=>!person().absent&&nearPerson()
  function nearPerson(){
    const p=person(),hero=actor.person
    if(p.private||hero.private)return false
    if(p.zone==='outside')return atGate(hero)
    if(!samePlace(hero,p))return false
    if(focus.subject==='gu'&&!focus.rounds)return Math.hypot(hero.x-stops.visitor[0],hero.y-stops.visitor[1])<40
    return Math.hypot(hero.x-p.x,hero.y-p.y)<305
  }
  let cardOwner,pointed=''
  function selectedCard(verbs){
    const {view,selectedFromFloor,photoFor}=focus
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
    const {view,rounds,gesture}=focus
    if(view==='patrol'){
      describeVisit(rounds.current(),run?.day>1?null:rounds.next,run?(run.clock?time(run.minute):''):undefined)
      orbit.decorate()
    }else{
      if(view==='room'){
        orbit.stop()
        // Keep the hit boxes at the same floor coordinates even before the
        // first animation frame after entering or returning to the lodge.
        position(room.frame())
      }
      describeView(view,rounds)
      if(view==='close')orbit.decorate()
    }
    if(view!=='room'){
      if(gesture==='phone')$('#action').insertAdjacentHTML('afterbegin',btn('lower',msg('inspect.lower')))
      else if(!gesture&&orbit.offered)$('#action').insertAdjacentHTML('afterbegin',btn('show-again',msg('inspect.again')))
    }
    if(view==='patrol')return
    if(run&&(world.people.gu.person.absent||rounds&&!rounds.next||rounds&&run.day>1)){
      const decide=$('#action [data-do=decide]')
      if(decide)decide.innerHTML=icon('moon')+' 过夜 <kbd>Q</kbd>'
    }
    align()
  }
  function update(life){
    const {selectedFromFloor,showVerbs}=focus
    const scene=world.people.gu.person.memory
    const selected=selectedFromFloor&&!person().absent&&!person().private&&samePlace(actor.person,person())&&!(person().visibility<.42)
    $('#verbs').hidden=!!life?.menu.showing()||!!props.pass||!showVerbs||actor.person.walking||!selected&&!near()||panels.occupied||scene.state.over&&!focus.left
    selectedCard($('#verbs'))
  }
  function position(frame){
    positions(frame,world,pointed,panels.panel,focus.elapsed)
  }
  return {align,hud,update,position,highlight(id){pointed=id},invalidate(){cardOwner=null}}
}
