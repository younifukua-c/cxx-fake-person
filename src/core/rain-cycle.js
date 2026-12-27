import {draw} from './random.js'
import {localMinute,preview} from './environment-preview.js'

// Minutes are the estate clock, including time jumps. Independent rain bands
// keep a reload, a camera cut and a change of simulation rate in agreement.
function shower(t,begin,end,ramp){
  const f=Math.max(0,Math.min(1,(t-begin)/ramp,(end-t)/ramp))
  return f*f*(3-2*f)
}
export function rainfallAt(s,t=s.minute){
  return preview(s)?.rain??scheduledRain(s,localMinute(s,t))
}

// The seasonal leaf ledger must not apply today's slider retroactively
// to every storm since the beginning of autumn.
export function scheduledRain(s,t){
  const hazard=s.weather?.id
  if(hazard==='frost'||hazard==='clear')return 0
  if(hazard==='flood'||hazard==='leak'){
    const band=shower(t,510,795,50)+shower(t,1060,1335,68)
    return Math.min(1,(hazard==='flood'?.34:.12)+band*(.58+.10*Math.cos(t/9)))
  }
  // The first evening has a fixed shower on the same clock as later days.
  if(s.day===1)return shower(t,1241,1253,4)*(.30+.06*Math.sin((t-1240)/5))
  if(draw(s.seed,'showers',s.day)>.44)return 0
  const start=345+draw(s.seed,'front',s.day)*884
  return shower(t,start,start+142,39)*(.32+.12*Math.sin(t/11))
}
