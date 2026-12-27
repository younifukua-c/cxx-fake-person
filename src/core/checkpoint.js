import {household} from './household.js'
import {condition} from './provisions.js'
import {feet,level,standingPoint} from './room.js'
import {areas,moveZone,entryLane} from './grounds.js'
import {initLife,tableSeat} from './daily-life.js'
import {makeGait} from './gait.js'
import {seats} from './furniture.js'
import {sit} from './seat-actions.js'
import {restoreBeds} from './bedroom-life.js'
import {restoreLoft} from './barn-ladder.js'
import {restoreHouseItems} from './house-items.js'
import {restoreCleaner} from './floor-care.js'

export function syncPeople(s,world){
  for(const p of world.all){
    const stats=s.people[p.id]
    p.absent=!stats.alive||stats.job==='isolate'||(!stats.home&&s.guest!=='waiting')
    p.condition=condition(stats)
  }
}

// Snapshot settled costs and testimony, never resume an animation callback.
export function checkpoint(s,world,props,flags){
  if(s.life)flags={...flags,coals:!!s.life.fire}
  const {x,y,heading}=world.player.person
  const {zone,onLoft}=world.player.person
  return {version:1,energyReserve:1,woodland:1,estate:s,hero:{x,y,heading,zone,onLoft},flags,
    activities:Object.fromEntries(world.all.filter(p=>p!==world.player.person).map(p=>[p.id,world.people[p.id].activity()])),
    people:Object.fromEntries(world.all.map(p=>[p.id,p.memory.snapshot()])),
    events:world.events.snapshot(),box:props.box.taken,soup:props.soup.delivered||props.soup.owner==='gu'}
}
// A resting diner is already on the cushion. Snapping to the nearest aisle
// makes neighbours get up together and block each other on the way back.
function resumeSeatedBreak(s,h,seat){
  const p=h.person,intent=s.people[p.id]?.restIntent
  if(!seat||intent!=='doze'&&intent!=='rest-legs')return false
  if(seat!==tableSeat(s,p)||!h.available(seat))return false
  const chair=seats[seat]
  moveZone(h,'hall',chair.at,chair.face)
  sit(p,{seat,action:'rest'})
  p.task='rest'
  p.dailyTarget=intent
  p.gait=makeGait(p,feet(p))
  return true
}

export function restoreWorld(saved){
  const s=saved.estate
  if(s.life&&s.life.fire==null&&saved.flags?.coals)s.life.fire=true
  // Older saves allowed a living runner to spend the final point on a click.
  if(!saved.energyReserve)for(const stats of Object.values(s.people)){
    if(stats.alive&&stats.energy<1)stats.energy=1
  }
  const roles=Object.fromEntries(Object.entries(s.people).map(([id,p])=>[id,{profile:p.profile,traits:p.traits}]))
  const world=household(s.seed,roles)
  for(const p of world.all)p.memory.restore(saved.people[p.id])
  const gu=world.people.gu
  if(s.guest==='admit'&&!saved.activities?.gu?.arriving)gu.changeRoutine(gu.person.profile.afterAdmission,level)
  if(s.life)initLife(s,world)
  restoreHouseItems(s.life,world.all)
  restoreCleaner(s.life,world.player.person)
  for(const [id,data] of Object.entries(saved.activities||{})){
    const h=world.people[id]
    if(!h)continue
    if(s.life&&data.arriving){
      h.relocate(data.arriving==='gate'?entryLane:areas.yard,'yard',[data.x,data.y],data.heading)
      h.person.daily=true
      h.person.arriving=data.arriving
      continue
    }
    if(s.life&&(data.daily||data.zone&&data.zone!=='hall')){
      h.person.daily=true
      if(data.tidying)h.person.tidying=true
      const zone=areas[data.zone]?data.zone:'hall'
      if(zone==='hall'&&resumeSeatedBreak(s,h,data.seat))continue
      const point=zone==='yard'?areas.yard.restoredPoint([data.x,data.y],!saved.woodland):[data.x,data.y]
      moveZone(h,zone,zone==='hall'?standingPoint(point):point,data.heading)
    }else h.restoreActivity(data)
  }
  const {x,y,heading}=saved.hero
  if(saved.hero.zone==='yard'&&saved.hero.onLoft)restoreLoft(world.player,[x,y],heading)
  else if(saved.hero.zone==='yard')moveZone(world.player,'yard',areas.yard.restoredPoint([x,y],!saved.woodland),heading)
  else{
    const [u,v]=standingPoint([x,y])
    Object.assign(world.player.person,{x:u,y:v,heading,target:heading})
  }
  for(const slot of ['using','indoor','primary']){
    const using=s.life?.plan?.[slot]?.id
    if(using&&world.people[using])world.people[using].person.private=true
  }
  world.events.restore(saved.events)
  syncPeople(s,world)
  restoreBeds(s,world)
  return world
}
