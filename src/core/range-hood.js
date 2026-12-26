import {counterLift,hoodLift,kitchenStations} from './kitchen-layout.js'
import {feet} from './walk-plane.js'
import {depth} from './country-space.js'

const controls=kitchenStations.hood.at
const distance=(p,[x,y])=>Math.hypot(p.x-x,(feet(p)-feet({x,y,zone:'hall'}))/depth)
const stands=[controls,[625,181],[751,174]]
const settings={off:0,low:1,high:2}

// Project the three buttons back onto the same floor plane as the arm solver.
export function hoodButton(life,key){
  const [,,x,y]=kitchenStations.hood.icon
  const right=key==='high'||key==='off'&&life.hood?.speed===2
  const shift=right?6:key==='low'||key==='off'?0:-6
  const h=179+counterLift+hoodLift
  return {x:x+shift,y:y+h*Math.sqrt(1-depth*depth)-.1*shift,h}
}

// The work light follows the burner until someone overrides its switch.
export function hoodState(life,cooking=false){
  const hood=life?.hood
  const speed=hood?.speed===1||hood?.speed===2?hood.speed:0
  return {speed,light:typeof hood?.light==='boolean'?hood.light:!!cooking}
}

// A cook at the centre burner leaves controls reachable from either side.
export function hoodStand(w){
  const others=w.all.filter(p=>p!==w.player.person&&p.zone==='hall'&&!p.absent&&!p.private&&!p.bed)
  return stands.find(point=>others.every(p=>distance(p,point)>=67))
}

export function hoodIssue(p){
  if(p.cupId||p.cupMotion||p.holding||p.serving||p.transfer||p.feedCarry||p.active||p.heatGear||p.fishing)return 'hands'
  if(p.zone!=='hall'||p.walking||p.bed||p.private||p.recovery||!stands.some(at=>distance(p,at)<20))return 'away'
}

export function setHood(life,p,key){
  const issue=hoodIssue(p)
  if(issue)return issue
  if(Object.hasOwn(settings,key))(life.hood??={}).speed=settings[key]
  else if(key==='light'||key==='dark')(life.hood??={}).light=key==='light'
  else if(key==='auto'&&life.hood)delete life.hood.light
  else return 'changed'
}
