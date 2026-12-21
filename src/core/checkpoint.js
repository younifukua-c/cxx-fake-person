import {household} from './household.js'
import {condition} from './provisions.js'
import {level} from './room.js'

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
  return {version:1,estate:s,hero:{x,y,heading},flags,
    activities:Object.fromEntries(world.all.filter(p=>p!==world.player.person).map(p=>[p.id,world.people[p.id].activity()])),
    people:Object.fromEntries(world.all.map(p=>[p.id,p.memory.snapshot()])),
    events:world.events.snapshot(),box:props.box.taken,soup:props.soup.delivered||props.soup.owner==='gu'}
}
export function restoreWorld(saved){
  const s=saved.estate
  const roles=Object.fromEntries(Object.entries(s.people).map(([id,p])=>[id,{profile:p.profile,traits:p.traits}]))
  const world=household(s.seed,roles)
  for(const p of world.all)p.memory.restore(saved.people[p.id])
  const gu=world.people.gu
  if(s.guest==='admit')gu.changeRoutine(gu.person.profile.afterAdmission,level)
  for(const [id,data] of Object.entries(saved.activities||{}))world.people[id]?.restoreActivity(data)
  const {x,y,heading}=saved.hero
  Object.assign(world.player.person,{x,y,heading,target:heading})
  world.events.restore(saved.events)
  syncPeople(s,world)
  return world
}
