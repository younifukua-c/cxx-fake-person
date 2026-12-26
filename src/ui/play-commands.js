import {forgetPortrait} from './identity-card.js'
import {toast} from './paper.js'
import {msg} from '../languages.js'
import {$,btn} from './controls.js'

// Campaign and single-night inputs share the same priority order. Resolve
// the active menu before allowing any world action or camera transition.
export function playCommands(world,run,{life,camp,visit,panels,items,stage,room,draw,query,playback}){
  const actor=world.player
  const {note,hidePanel}=panels
  const {focus,approach,finishGesture,back}=visit
  function act(id,value){
    if(life?.gardening()||camp?.blocked())return
    const {subject,rounds,view,hasKey}=focus
    const {paused,ended}=playback
    const {panel}=panels
    const row=!paused&&panels.question(id)
    if(row)return visit.dialogue.respondTo(row)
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
        approach(()=>life.command(id.slice(5),focus.person))
        return
      }
      if(id.startsWith('life-')){life.command(id.slice(5),focus.person);return}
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
    if(run&&id==='question')return visit.question()
    if(run&&id==='decide'&&(world.people.gu.person.absent||rounds&&(!rounds.next||run.day>1))){camp.show('night');return}
    if(run&&focus.person.absent&&['talk','watch','observe','notes','actions'].includes(id)&&view==='room'){
      toast('先点一位在场的住户');return
    }
    if(id==='escape'){
      if(paused)act('resume')
      else if(panels.occupied)hidePanel()
      else if(focus.gesture)finishGesture()
      else if(view!=='room')back()
      else playback.pause()
      return
    }
    if(id==='reroll'){playback.restart(true);return}
    if(id==='again'){playback.restart(false);return}
    if(ended)return
    if(id==='resume'){
      playback.resume()
      return
    }
    if(paused&&!['sound','full'].includes(id))return
    if(id==='sound'){
      const muted=playback.sound()
      const el=$('[data-do="sound"]')
      el.innerHTML=muted?msg('unmute'):msg('mute')
      el.title=muted?msg('unmute'):msg('mute');el.setAttribute('aria-label',el.title);return
    }
    if(id==='full'){
      if(document.fullscreenElement)document.exitFullscreen()
      else $('#game').requestFullscreen().catch(()=>{})
      return
    }
    if(id==='pause'){playback.pause();return}
    if(visit.pending)return
    if(id==='speed'){playback.setSpeed(value);return}
    if(id==='item'){if(life)life.inspect(value);else items.walkTo(value);return}
    if(id==='observe')id=view==='room'?'watch':'back'
    if(id==='style'){
      if(view!=='room')return
      draw.switchStyle(world.all).then(style=>{
        if(!style)return
        for(const p of world.all)forgetPortrait(p)
        visit.overlay.invalidate()
        if(style==='woodcut')query.searchParams.set('style',style)
        else query.searchParams.delete('style')
        history.replaceState(null,'',query)
        toast(msg('style.'+style))
      }).catch(error=>{console.error(error);toast(msg('style.failed'))})
      return
    }
    visit.command(id,items)
  }
  return act
}
