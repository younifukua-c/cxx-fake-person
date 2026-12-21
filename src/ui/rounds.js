import {msg} from '../languages.js'
import {icon} from '../icons.js'
import {$,btn,handoff} from './controls.js'

export function describeVisit(visit,next,at){
  document.body.dataset.view='patrol'
  $('#return').innerHTML=icon('back')+msg('backKey')
  if(at===undefined&&visit.time)$('time').textContent=visit.time
  const stamp=at??$('time').textContent
  $('#hud').textContent=(stamp?stamp+'　·　':'')+msg('scene.'+visit.location,visit.label)
  $('#help').innerHTML=msg('visitHelp')
  $('#action').innerHTML=btn('talk',icon('talk')+handoff(msg('talk'),'T'))+
    btn('decide',icon('walk')+handoff(next?msg('visitGo')+msg('scene.'+next.location,next.label):msg('finish'),'Q'))
}
