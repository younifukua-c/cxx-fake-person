import {rackAt} from '../render/river-camera.js'
import {siteAt,yard} from '../core/grounds.js'
import {groundPoint} from '../core/property-space.js'
import {seatAt,seats} from '../core/furniture.js'
import {onShelf} from '../render/cup-positions.js'
import {endTalk} from '../core/small-talk.js'
import {toast} from './paper.js'
import {target} from '../core/room.js'
import {markDestination} from './overlay.js'

// Resolve hits against the active room. A second click can upgrade only
// the walk begun by the first click, never a new actor after a restart.
export function roomPointer(world,run,room,{props,life,orbit,visit,panels,walkTo}){
  const actor=world.player
  const {focus,orbiting}=visit
  function hover(u,v){
    if(focus.view!=='room')return 'grab'
    const {local:xy,zone}=groundPoint(room.frame(),u,v)
    if(life&&zone==='yard'&&rackAt(...xy,actor.person,run.life))return 'pointer'
    const pointed=world.pick(...room.point(u,v))?.id||''
    visit.overlay.highlight(pointed)
    if(life&&actor.person.zone!==zone)return 'pointer'
    return (pointed||life&&siteAt(actor.person.zone,...xy)||zone==='hall'&&(seatAt(...xy)||target(...xy)))?'pointer':room.frame().scale>1?'grab':'default'
  }
  function sitHere(id){
    const p=actor.person
    if(p.holding||p.transfer)return toast('先放好手上的东西')
    if(!actor.available(id))return toast('这里已经有人了')
    visit.showActions(false)
    life?.menu.close()
    props.cancel()
    if(p.seat===id){
      actor.go(seats[id].entry)
      return
    }
    const go=()=>{
      if(!actor.takeSeat(id))return toast('这里已经有人了')
      if(run?.life&&id.startsWith('dining-'))run.life.chair=id
      markDestination(room.frame(),seats[id].at)
    }
    if(life)life.cross('hall',go)
    else go()
  }
  function point(u,v){
    const p=actor?.person,previous=p?.goal
    pickPoint(u,v)
    if(focus.view!=='room'||!p?.walking||!p.goal||previous===p.goal)return
    return ()=>{
      if(focus.view!=='room'||p!==actor.person||!p.walking||p.seatGoal||p.holding||p.transfer)return
      if(life)life.sprint()
      else p.running=true
    }
  }
  function pickPoint(u,v){
    if(orbit.pending||visit.pending||focus.gesture==='write')return
    if(panels.occupied){panels.hidePanel();if(focus.view!=='room')return}
    if(orbiting()){orbit.point(u,v);return}
    if(focus.view!=='room')return
    if(life&&!life.free())return
    endTalk(world,actor.person)
    const {local:[x,y],zone}=groundPoint(room.frame(),u,v)
    const tool=life&&zone==='yard'&&rackAt(x,y,actor.person,run.life)
    if(tool)return life.inspect('fishing',tool)
    const prop=zone==='hall'&&target(x,y)
    const npc=world.pick(...room.point(u,v))
    const site=life&&siteAt(zone,x,y)
    if(life&&zone==='hall'&&onShelf(x,y)){life.inspect('cups');return}
    if(life?.menu.showing()&&!site&&!life.menu.known(prop?.[0]))life.menu.close()
    if(npc&&prop?.[0]!=='ledger'){walkTo(npc.id==='gu'?'visitor':npc.id);return}
    const chair=zone==='hall'&&seatAt(x,y)
    if(chair){sitHere(chair);return}
    if(site){life.inspect(site);return}
    if(life&&prop&&life.menu.known(prop[0])){
      life.inspect(prop[0]==='exit'&&actor.person.zone==='yard'?'home':prop[0])
      return
    }
    if(life&&zone!==actor.person.zone){
      if(zone==='yard'&&!yard.walkable([x,y]))return
      life.cross(zone,()=>prop?walkTo(prop[0]):actor.go([x,y]))
      return
    }
    if(prop){walkTo(prop[0]);return}
    visit.showActions(false)
    props.cancel()
    markDestination(room.frame(),actor.go([x,y]))
  }
  return {point,hover,sitHere}
}
