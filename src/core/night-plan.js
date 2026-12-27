import {bedroomItems} from './bedroom-layout.js'
import {feet} from './walk-plane.js'
import {depth} from './country-space.js'

// A bedside choice applies to one interval only. Never infer that somebody
// went to sleep or ate from a job name or a kitchen inventory entry.
export function nightPlan(s,player,choice={}){
  const stats=s.people[player.id]
  const [x,y]=bedroomItems.ownBed.at
  const near=player.zone==='hall'&&Math.hypot(player.x-x,(feet(player)-feet({x,y,zone:'hall'}))/depth)<42
  const asleep=!!player.bed
  const bedside=near&&!player.walking&&!player.private&&!player.seat&&!player.active&&!player.holding
    &&!player.cupId&&!player.transfer&&!player.serving&&!player.recovery
  const available=bedside&&!asleep&&stats.rations
  const canSleep=bedside&&stats.job!=='watch'
  return {day:s.day,from:s.minute,canSleep,available,asleep,
    sleep:asleep||canSleep&&choice.sleep!==false,
    food:available&&choice.food!==false,water:available&&choice.water!==false}
}
