import {msg} from '../languages.js'
import {icon} from '../icons.js'
import {tasks} from '../core/actions.js'
import {btn} from './controls.js'

export function pauseMenu(seed,muted){
  return msg('pauseGuide')+btn('resume',msg('resume'))+btn('sound',muted?msg('unmute'):msg('mute'))+btn('full',msg('fullscreen'))+replayOptions(seed)
}
function replayOptions(seed){
  return btn('again',msg('replay')+seed)+btn('reroll',msg('newNight'))
}
function recap(world){
  const rows=[]
  for(const item of world.events.log){
    const who=world.people[item.who]?.person.name
    const time=Math.floor(item.time/60)+':'+String(Math.floor(item.time%60)).padStart(2,'0')
    let text=item.message&&msg('event.'+item.id,item.message)
    if(item.action&&item.action!=='continue'){
      const action=msg('action.'+item.action,tasks[item.action])
      text=who+(item.reason==='completed'?msg('completed')+action+'」':
        (item.reason==='transfer'?msg('transfer'):msg('called'))+msg('stopped')+action+'」')
    }else if(item.who==='zhou'&&item.effects?.add?.includes('latched'))text=msg('lockedSelf')
    if(text)rows.push('<p><small>'+time+'</small>　'+text+'</p>')
  }
  return rows.length?msg('recap')+rows.join('')+'</details>':''
}

export function outcomeMenu(world,result,traits,time){
  const admitted=result==='admit'
  const changed=world.people.gu.person.traits.length>0
  const reveal=world.all.map(p=>'<div><b>'+p.name+'</b>'+
    (p.traits.length?p.traits.map(k=>icon(traits[k].icon)+msg('trait.'+k,traits[k].label)).join('　'):msg('ordinary'))+'</div>').join('')
  const outcome=admitted?
    (changed?msg('dangerEnd'):msg('goodEnd')):
    (changed?msg('rejectedThreat'):msg('rejectedHuman'))
  return msg('firstNight')+time+'</small><h1>'+
    (admitted?msg('accepted'):result==='leave'?msg('left'):msg('declined'))+'</h1><p>'+outcome+
    '</p><section id="results">'+reveal+'</section>'+recap(world)+replayOptions(world.seed)
}
