import {advanceLife} from './daily-life.js'
import {advance} from './estate.js'
import {minutesPerSecond} from './household-plan.js'

// Naps pass quickly. At bedtime keep the ordinary daytime pace so that
// other residents have time to finish work and walk between rooms.
export const sleepClock=s=>s.minute>=1200?minutesPerSecond:4

export function advanceClock(s,player,dt){
  advance(s,dt*(player.bed?sleepClock(s):minutesPerSecond))
}

// Use the live sleep clock through the last evening minute. The calling
// campaign still owns dawn, night jobs, incidents and the next-day save.
export function sleepToNight(s,world){
  const p=world.player.person
  if(!p.bed||s.minute<1200||s.ending)return false
  s.people[p.id].job='rest'
  while(s.minute<1439&&p.bed&&!s.ending){
    const rate=sleepClock(s)
    const minutes=Math.min(rate*.2,1439-s.minute)
    advance(s,minutes)
    advanceLife(s,world,minutes/rate)
    world.tick(minutes/rate)
  }
  return !!p.bed&&!s.ending
}
