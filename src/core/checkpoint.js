import {household} from './household.js'
import {condition} from './provisions.js'
import {level,standingPoint} from './room.js'
import {areas,moveZone,entryLane} from './grounds.js'
import {initLife} from './daily-life.js'

export function syncPeople(s,world){
  for(const p of world.all){
    const stats=s.people[p.id]
    p.absent=!stats.alive||stats.job==='isolate'||(!stats.home&&s.guest!=='waiting')
    p.condition=condition(stats)
  }
}

// Snapshot settled costs and testimony, never resume an animation callback.
export function checkpoint(s,world,props,flags){
  const {x,y,heading}=world.player.person
  return {version:1,energyReserve:1,estate:s,hero:{x,y,heading,zone:world.player.person.zone},flags,
    activities:Object.fromEntries(world.all.filter(p=>p!==world.player.person).map(p=>[p.id,world.people[p.id].activity()])),
    people:Object.fromEntries(world.all.map(p=>[p.id,p.memory.snapshot()])),
    events:world.events.snapshot(),box:props.box.taken,soup:props.soup.delivered||props.soup.owner==='gu'}
}
export function restoreWorld(saved){
  const s=saved.estate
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
      const point=[data.x,data.y]
      moveZone(h,zone,zone==='hall'?standingPoint(point):point,data.heading)
    }else h.restoreActivity(data)
  }
  const {x,y,heading}=saved.hero
  if(saved.hero.zone==='yard')moveZone(world.player,'yard',[x,y],heading)
  else{
    const [u,v]=standingPoint([x,y])
    Object.assign(world.player.person,{x:u,y:v,heading,target:heading})
  }
  for(const slot of ['using','indoor']){
    const using=s.life?.plan?.[slot]?.id
    if(using&&world.people[using])world.people[using].person.private=true
  }
  world.events.restore(saved.events)
  syncPeople(s,world)
  return world
}
