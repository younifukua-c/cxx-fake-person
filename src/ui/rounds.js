import {msg} from '../languages.js'
import {icon} from '../icons.js'
import {$,btn,handoff} from './controls.js'

export function describeVisit(visit,next){
  document.body.dataset.view='patrol'
  $('#return').innerHTML=icon('back')+msg('backKey')
  if(visit.time)$('time').textContent=visit.time
  $('#hud').textContent=(visit.time||$('time').textContent)+'　·　'+msg('scene.'+visit.location,visit.label)
  $('#help').innerHTML=msg('visitHelp')
  $('#action').innerHTML=btn('talk',icon('talk')+handoff(msg('talk'),'T'))+
    btn('decide',icon('walk')+handoff(next?msg('visitGo')+msg('scene.'+next.location,next.label):msg('finish'),'Q'))
}
