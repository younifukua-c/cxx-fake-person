import {profiles} from './catalog.js'
import {ageOnDay} from './aging.js'
import {applyNature} from './nature.js'

export function refreshAge(s,p){
  const stats=s.people[p.id]
  const age=ageOnDay(profiles[p.profileId].identity.age,s.day,stats.tuning)
  return applyNature(p,stats,age)
}

export function ageHousehold(s,world){
  for(const p of world.all){
    if(s.people[p.id].alive)refreshAge(s,p)
  }
}
