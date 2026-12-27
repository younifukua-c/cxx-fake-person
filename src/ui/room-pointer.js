import {treeAt} from '../core/tree-work.js'
import {planPicker} from './plan-pick.js'
import {planPoint} from '../core/plan-angle.js'
import {actionBubbles} from './action-bubbles.js'
import {jarTarget} from './jar-target.js'
import {doorTarget,interiorHandle,onBathPanel} from './door-target.js'
import {single,doorOffer,passageOffer,homeOffer,spiceOffer,treeOffer,selfOffer,personOffer,pinOffer,placeOffer} from './room-offers.js'
import {rackAt} from '../render/river-camera.js'
import {siteAt,yard} from '../core/grounds.js'
import {bathFixtureAt} from '../core/wash-layout.js'
import {walkPoint as groundPoint,onPorchPanel} from './porch-ground.js'
import {seatAt,seats} from '../core/furniture.js'
import {handPlacement} from './hand-placement.js'
import {canHoldPlant} from '../core/held-plant.js'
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
export function roomPointer(world,run,room,{props,life,orbit,visit,panels,walkTo,watch,save}){
  const actor=world.player
  const home=life&&homeActions(run,actor,life,props,visit,save)
  const field=life&&fieldIntent(run,room,actor,life,home,save)
  const hand=life&&handPlacement(run,room,actor,life,field,save)
  const first=room.eyes&&eyeActions(room,run,actor,{life,visit,walkTo,sitHere,field,home,props})
  function atHome(u,v){
    const item=home&&homeTarget(run.life,props.fixtures,room.frame(),u,v)
    if(item?.kind==='flower'&&!canHoldPlant(run,p))return
    return item
  }
  const {focus,orbiting}=visit
  const p=actor.person
  const pick=planPicker(world,room)
  const ready=()=>focus.view==='room'&&!focus.gesture&&!orbit.pending&&!visit.pending&&!panels.occupied&&
    !p.active&&!p.doorAction&&!p.transfer&&!p.holding&&life.free()&&!life.work.valid()&&!life.menu.showing()&&
    !life.gardening()&&!field.showing()&&!document.querySelector('#scrim:not([hidden]),#heatPanel:not([hidden]),#naturePanel:not([hidden])')
  const bubbles=actionBubbles(life&&!first,resolve,ready)
  function screened(u,v){
    const frame=room.frame()
    return onPorchPanel(run.life,p,frame,u,v)||onBathPanel(p,frame,u,v)
  }
  function visibleTarget(x,y){
    const item=target(x,y,!life)
    if(life&&(item?.[0]==='exit'||!first&&['primaryDoor','cups','pantry'].includes(item?.[0])))return null
    return item&&!life?.menu.hiddenByWall(item[0])?item:null
  }
  function precise(u,v,item){
    const knob=doorTarget(run.life,p,room.frame(),u,v)
    if(knob)return doorOffer(knob,life.farm)
    const pull=interiorHandle(p,room.frame(),u,v)
    if(pull)return passageOffer(pull,life)
    if(item?.part==='switch')return homeOffer(item,()=>handle(item))
    const loose=hand.pickup(u,v)
    if(loose)return loose
    const water=life.water?.offer?.(room.frame(),u,v,!life.menu.hiddenByWall('cups'))
    if(water)return water
    if(!life.menu.hiddenByWall('pantry')){
      const jar=jarTarget(run.life,room.frame(),u,v)
      if(jar)return spiceOffer(run,p,jar,life)
    }
  }
  function handle(item){
    endTalk(world,p)
    home.approach(item)
  }
  function furnishingAt(x,y){
    const id=bedroomHit(x,y)
    if(first||!['familyDoor','twinDoor','primaryDoor'].includes(id))return id
  }
  function placeAt(zone,x,y){
    let site=siteAt(zone,x,y)
    if(!first&&(site==='cups'||site==='pantry'))return null
    if(!first&&(site==='home'||site==='pen'||site==='barn'))return null
    if(site==='indoor')site=bathFixtureAt(x,y)
    // Keep the path through the ironwork clickable while a visitor waits.
    return site==='gate'&&x>1200&&yard.walkable([x,y])?null:site
  }
  function workTree(tree){
    visit.showActions(false)
    life.menu.close()
    props.cancel()
    life.cross('yard',()=>life.work.trees(tree))
  }
  function resolve(u,v,mark){
    const item=atHome(u,v)
    const direct=precise(u,v,item)
    if(direct)return direct
    if(mark)return screened(u,v)?undefined:pinOffer(mark,life,p)
    if(field.onSelf(u,v)&&!pick.foreground(u,v,field)?.npc)return selfOffer(field,run.life.gear?.flashlight)
    if(screened(u,v))return
    const {local:[x,y],zone}=groundPoint(room.frame(),u,v)
    if(field.leaves.aiming()&&zone==='yard'&&!screened(u,v))return field.leaves.offer(u,v)
    const outside=zone==='yard'
    const farm=outside&&life.farm.preview(x,y)
    if(farm)return {key:'farm:'+(farm.target??farm.id),rows:[farm]}
    if(item)return homeOffer(item,()=>handle(item))
    const tool=outside&&rackAt(x,y,p,run.life)
    if(tool)return single('rack:'+tool,'takeTool','fish',msg('place.rack'),()=>life.inspect('fishing',tool))
    const npc=pick(...room.point(u,v))
    const prop=zone==='hall'&&visibleTarget(x,y)?.[0]
    const site=placeAt(zone,x,y)
    const tree=outside&&treeAt(run,x,y,room.frame().scale,room.frame().angle)
    if(tree&&site!=='barn'&&(tree.fruit||tree.rack||!npc&&!site)){
      const leaf=tree.crown&&field.leaves.offer(u,v)
      if(leaf)return leaf
      const offer=treeOffer(run,p,tree,workTree)
      if(offer.rows.length)return offer
    }
    if(npc&&prop!=='ledger')return personOffer(npc,p,walkTo,id=>{
      visit.select(id,true)
      watch()
    })
    const furnishing=zone==='hall'&&furnishingAt(x,y)
    if(furnishing&&!site)return placeOffer(life,p,furnishing)
    const chair=zone==='hall'&&seatAt(x,y)
    if(chair){
      if(!actor.available(chair))return
      const up=p.seat===chair
      return single('seat:'+chair,up?'stand':'seat','chair',msg(up?'place.stand':'place.sit'),()=>sitHere(chair))
    }
    if(site||prop)return placeOffer(life,p,site||prop)
    const leaf=outside&&field.leaves.offer(u,v)
    if(leaf)return leaf
    const plant=outside&&field.plant(u,v)
    if(plant)return single('plant:'+plant.id,'pull','sprout',msg('field.pull')+' · '+plant.species,()=>handle(plant))
  }
  function hover(u,v){
    if(first)return 'default'
    if(focus.view!=='room')return 'grab'
    const {local:xy,zone}=groundPoint(room.frame(),u,v)
    const offer=bubbles?.hover(u,v)
    if(!offer&&life&&screened(u,v)){
      visit.overlay.highlight('')
      return 'default'
    }
    const pointed=offer?offer.person??'':pick(...room.point(u,v))?.id||''
    visit.overlay.highlight(pointed)
    if(offer)return 'pointer'
    if(life&&actor.person.zone!==zone)return 'pointer'
    return (pointed||life&&placeAt(zone,...xy)||zone==='hall'&&(seatAt(...xy)||visibleTarget(...xy)||life&&furnishingAt(...xy)))?'pointer':room.frame().scale>1?'grab':'default'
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
    bubbles?.close()
    field?.close()
    const p=actor?.person,previous=p?.goal
    pickPoint(u,v)
    if(focus.view!=='room'||!p?.walking||!p.goal||previous===p.goal)return
    return ()=>{
      if(focus.view!=='room'||p!==actor.person||!p.walking||p.seatGoal||p.holding||p.transfer)return
      if(life)life.pace.jog()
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
    }else if(!first&&life){
      const direct=precise(u,v,atHome(u,v))
      if(direct)return direct.tap()
      if(field.onSelf(u,v)&&!pick.foreground(u,v,field)?.npc)return field.self()
      if(screened(u,v))return
    }
    const {local:[x,y],zone}=outside??groundPoint(room.frame(),u,v)
    if(field?.leaves.aiming()){
      if(zone==='yard'&&!screened(u,v))return field.leaves.offer(u,v)?.tap()
      field.leaves.cancel()
    }
    const npc=!first&&pick(...room.point(u,v))
    if(!first&&!npc&&hand?.pin(u,v,zone,[x,y],true))return
    if(life?.farm.point(x,y,zone,()=>{
      // A loft descent resumes the same work site even though the
      // first-person camera has moved with the climber.
      if(outside)return pickPoint(u,v,outside)
      const f=room.frame()[zone]
      point(...planPoint(f,x,y))
    }))return
    const item=atHome(u,v)
    if(item&&(!first||item.zone==='yard'))return home.approach(item)
    const tool=life&&zone==='yard'&&rackAt(x,y,actor.person,run.life)
    if(tool)return life.inspect('fishing',tool)
    const furnishing=life&&zone==='hall'&&furnishingAt(x,y)
    const prop=zone==='hall'&&visibleTarget(x,y)
    const site=life&&placeAt(zone,x,y)
    if(life?.menu.showing()&&!site&&!life.menu.known(prop?.[0]))life.menu.close()
    const tree=life&&zone==='yard'&&treeAt(run,x,y,room.frame().scale,room.frame().angle)
    if(tree&&site!=='barn'&&(tree.fruit||tree.rack||!npc&&!site)){
      const leaf=tree.crown&&!first&&field?.leaves.offer(u,v)
      if(leaf)return leaf.tap()
      const {rows}=treeOffer(run,p,tree,workTree)
      if(rows.length>1)return field.pin({zone,x,y,height:0},rows)
      if(rows.length)return rows[0].run()
    }
    if(npc&&prop?.[0]!=='ledger'){walkTo(npc.id==='gu'?'visitor':npc.id);return}
    if(furnishing&&!site){life.inspect(furnishing);return}
    const chair=zone==='hall'&&seatAt(x,y)
    if(chair){sitHere(chair);return}
    if(site){life.inspect(site);return}
    if(life&&prop&&life.menu.known(prop[0])){
      life.inspect(prop[0])
      return
    }
    if(life&&zone!==actor.person.zone){
      if(zone==='yard'&&!yard.walkable([x,y]))return
      life.cross(zone,()=>prop?walkTo(prop[0]):actor.go([x,y]))
      return
    }
    if(field&&!first&&zone==='yard'){
      const leaf=field.leaves.offer(u,v)
      if(leaf)return leaf.tap()
    }
    if(prop){walkTo(prop[0]);return}
    visit.showActions(false)
    props.cancel()
    if(!first)hand?.pin(u,v,zone,[x,y])
    markDestination(room.frame(),actor.go([x,y]))
  }
  function refresh(frame,blocked){
    bubbles?.refresh(blocked)
    field?.refresh(frame,blocked)
  }
  function context(u,v){
    const {zone,local}=groundPoint(room.frame(),u,v)
    if(!screened(u,v)&&!field.onSelf(u,v)&&(hand.pin(u,v,zone,local,true)||hand.pin(u,v,zone,local)))return
    field.context(u,v)
  }
  return {point,hover,sitHere,useGear:home?.use,context:first?.context??(field&&context),refresh}
}
