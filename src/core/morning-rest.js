import {restOvernight} from './relationships.js'
import {endTalk} from './small-talk.js'
import {entryLane} from './grounds.js'

// Keep the last physical position and any real bed. Clear stale callbacks,
// so a cancelled journey or unfinished conversation cannot resume at dawn.
export function resumeMorning(s,world){
  const player=world.player.person,life=s.life
  for(const h of Object.values(world.people)){
    const p=h.person
    endTalk(world,p)
    if(s.lastNight?.records[p.id]?.minutes)restOvernight(s,p)
    else if(s.lastNight?.day===s.day-1)life.plan.wake[p.id]=s.minute
    delete s.people[p.id].recovery
    delete p.recovery
    // Finish an accepted invitation along the entrance lane, including
    // old saves where admission was recorded before the walk began.
    if(p.zone==='outside'&&p.memory.state.admitted&&!p.absent){
      h.relocate(entryLane,'yard',[p.x,p.y],p.heading)
      p.arriving='gate'
    }
    p.private=!!p.bed;p.daily=p!==player;p.dailyLabel=p.bed?'睡觉':''
    p.signal=null;p.reaction?.cancel('morning');p.reaction=null
    p.reactionLabel='';p.reserved=false
    if(p.bed)continue
    h.stop()
    p.dailyTarget=null
  }
}
