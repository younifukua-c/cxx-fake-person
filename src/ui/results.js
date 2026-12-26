import {msg} from '../languages.js'
import {icon} from '../icons.js'
import {tasks} from '../core/actions.js'
import {btn,$} from './controls.js'
import {night} from '../core/catalog.js'

export function showOutcome(world,result){
  $('#scrim').hidden=false
  $('#cash').innerHTML=icon('coin')+(result==='admit'?350:260)
  $('article').innerHTML=outcomeMenu(world,result,night.traits,$('time').textContent)
}

export function pauseMenu(seed,muted){
  return msg('pauseGuide')+btn('resume',msg('resume'))+btn('sound',muted?msg('unmute'):msg('mute'))+btn('full',msg('fullscreen'))+replayOptions(seed)
}
function replayOptions(seed){
  return btn('again',msg('replay')+seed)+btn('reroll',msg('newNight'))
}
const personName=p=>p?msg('person.'+p.profileId,p.name):''
function recap(world){
  const rows=[]
  for(const item of world.events.log){
    const time=Math.floor(item.time/60)+':'+String(Math.floor(item.time%60)).padStart(2,'0')
    let text=item.message&&msg('event.'+item.id,item.message)
    if(item.action&&item.action!=='continue'){
      const action=msg('action.'+item.action,tasks[item.action])
      const line=item.reason==='completed'?msg('completed'):item.reason==='transfer'?msg('transfer'):msg('called')
      text=line.replace('{who}',()=>personName(world.people[item.who]?.person)).replace('{action}',()=>action)
    }else if(item.who==='zhou'&&item.effects?.add?.includes('latched'))text=msg('lockedSelf')
    if(text)rows.push('<p><small>'+time+'</small>　'+text+'</p>')
  }
  return rows.length?msg('recap')+rows.join('')+'</details>':''
}

export function outcomeMenu(world,result,traits,time){
  const admitted=result==='admit'
  const changed=world.people.gu.person.traits.length>0
  const reveal=world.all.map(p=>'<div><b>'+personName(p)+'</b>'+
    (p.traits.length?p.traits.map(k=>icon(traits[k].icon)+msg('trait.'+k,traits[k].label)).join('　'):msg('ordinary'))+'</div>').join('')
  const outcome=admitted?
    (changed?msg('dangerEnd'):msg('goodEnd')):
    (changed?msg('rejectedThreat'):msg('rejectedHuman'))
  return msg('firstNight')+time+'</small><h1>'+
    (admitted?msg('accepted'):result==='leave'?msg('left'):msg('declined'))+'</h1><p>'+outcome+
    '</p><section id="results">'+reveal+'</section>'+recap(world)+replayOptions(world.seed)
}
