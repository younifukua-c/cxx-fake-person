import {treeAt} from '../core/tree-work.js'
import {treeHint} from './tree-work.js'
import {rackAt} from '../render/river-camera.js'
import {siteAt,yard} from '../core/grounds.js'
import {bathFixtureAt} from '../core/wash-layout.js'
import {groundPoint} from '../core/property-space.js'
import {seatAt,seats} from '../core/furniture.js'
import {onShelf} from '../render/cup-positions.js'
import {endTalk} from '../core/small-talk.js'
import {toast} from './paper.js'
import {msg} from '../languages.js'
import {target} from '../core/room.js'
import {bedroomHit} from '../core/bedroom-layout.js'
import {markDestination} from './overlay.js'
import {homeActions,homeTarget} from './home-actions.js'
import {fieldIntent} from './field-intent.js'
import {eyeActions} from './eye-actions.js'

// Resolve hits against the active room. A second click can upgrade only
// the walk begun by the first click, never a new actor after a restart.
export function roomPointer(world,run,room,{props,life,orbit,visit,panels,walkTo,save}){
  const actor=world.player
  const home=life&&homeActions(run,actor,life,props,visit,save)
  const field=life&&fieldIntent(run,room,actor,life,home,save)
  const first=room.eyes&&eyeActions(room,run,actor,{life,visit,walkTo,sitHere,field,home,props})
  const atHome=(u,v)=>home&&homeTarget(run.life,props.fixtures,room.frame(),u,v)
  const {focus,orbiting}=visit
  function visibleTarget(x,y){
    const item=target(x,y)
    return item&&!life?.menu.hiddenByWall(item[0])?item:null
  }
  function hover(u,v){
    if(first&&focus.view==='room')return 'crosshair'
    if(focus.view!=='room')return 'grab'
    const {local:xy,zone}=groundPoint(room.frame(),u,v)
    if(life){
      const item=atHome(u,v)
      const hit=!item&&zone==='yard'?treeAt(run,...xy,room.frame().scale):null
      const stage=document.getElementById('stage')
      const farm=zone==='yard'&&life.farm.hint(...xy)
      const hint=item?.hint??(farm||treeHint(run,hit,actor.person))
      if(stage.title!==hint)stage.title=hint
      if(hit||item||farm||field.onSelf(u,v)){visit.overlay.highlight('');return 'pointer'}
    }
    if(life&&zone==='yard'&&rackAt(...xy,actor.person,run.life))return 'pointer'
    const pointed=world.pick(...room.point(u,v))?.id||''
    visit.overlay.highlight(pointed)
    if(life&&actor.person.zone!==zone)return 'pointer'
    return (pointed||life&&siteAt(actor.person.zone,...xy)||zone==='hall'&&(seatAt(...xy)||visibleTarget(...xy)||life&&bedroomHit(...xy)))?'pointer':room.frame().scale>1?'grab':'default'
  }
  function sitHere(id){
    const p=actor.person
    if(p.holding||p.transfer)return toast(msg('place.seatHands'))
    if(!actor.available(id))return toast(msg('place.seatTaken'))
    visit.showActions(false)
    life?.menu.close()
    props.cancel()
    if(p.seat===id){
      actor.go(seats[id].entry)
      return
    }
    const go=()=>{
      if(!actor.takeSeat(id))return toast(msg('place.seatTaken'))
      if(run?.life&&id.startsWith('dining-'))run.life.chair=id
      markDestination(room.frame(),seats[id].at)
    }
    if(life)life.cross('hall',go)
    else go()
  }
  function point(u,v){
    field?.close()
    const p=actor?.person,previous=p?.goal
    pickPoint(u,v)
    if(focus.view!=='room'||!p?.walking||!p.goal||previous===p.goal)return
    return ()=>{
      if(focus.view!=='room'||p!==actor.person||!p.walking||p.seatGoal||p.holding||p.transfer)return
      if(life)life.sprint()
      else p.running=true
    }
  }
  function pickPoint(u,v,outside){
    if(orbit.pending||visit.pending||focus.gesture==='write')return
    if(panels.occupied){panels.hidePanel();if(focus.view!=='room')return}
    if(orbiting()){orbit.point(u,v);return}
    if(focus.view!=='room')return
    if(life&&!life.free())return
    endTalk(world,actor.person)
    if(first&&!outside){
      const hit=room.eyes.hit(u,v)
      if(!hit)return
      if(first.direct(hit))return
      ;[u,v]=first.at(hit)
      const yard=room.frame().yard
      outside={zone:'yard',local:[(u-yard.x)/yard.scale,(v-yard.y)/yard.scale]}
    }else if(!first&&field?.onSelf(u,v))return field.self()
    const {local:[x,y],zone}=outside??groundPoint(room.frame(),u,v)
    if(life?.farm.point(x,y,zone,()=>{
      // A loft descent resumes the same work site even though the
      // first-person camera has moved with the climber.
      if(outside)return pickPoint(u,v,outside)
      const f=room.frame()[zone]
      point(f.x+x*f.scale,f.y+y*f.scale)
    }))return
    const item=atHome(u,v)
    if(item&&(!first||item.zone==='yard'))return home.approach(item)
    const tool=life&&zone==='yard'&&rackAt(x,y,actor.person,run.life)
    if(tool)return life.inspect('fishing',tool)
    const furnishing=life&&zone==='hall'&&bedroomHit(x,y)
    const prop=zone==='hall'&&visibleTarget(x,y)
    const npc=!first&&world.pick(...room.point(u,v))
    let site=life&&siteAt(zone,x,y)
    if(site==='indoor')site=bathFixtureAt(x,y)
    // Keep the path through the ironwork clickable while a visitor waits.
    if(site==='gate'&&x>1200&&yard.walkable([x,y]))site=null
    if(life&&zone==='hall'&&onShelf(x,y)){life.inspect('cups');return}
    if(life?.menu.showing()&&!site&&!life.menu.known(prop?.[0]))life.menu.close()
    const tree=life&&zone==='yard'&&treeAt(run,x,y,room.frame().scale)
    if(tree&&site!=='barn'&&(tree.fruit||tree.rack||!npc&&!site)){
      visit.showActions(false)
      life.menu.close()
      props.cancel()
      return life.cross('yard',()=>life.work.trees(tree))
    }
    if(npc&&prop?.[0]!=='ledger'){walkTo(npc.id==='gu'?'visitor':npc.id);return}
    if(furnishing&&!site){life.inspect(furnishing);return}
    const chair=zone==='hall'&&seatAt(x,y)
    if(chair){sitHere(chair);return}
    if(site){life.inspect(site);return}
    if(life&&prop?.[0]==='exit'){life.inspect('exit');return}
    if(life&&prop&&life.menu.known(prop[0])){
      life.inspect(prop[0])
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
  return {point,hover,sitHere,useGear:home?.use,context:first?.context??field?.context,refresh:field?.refresh}
}
