import {climate} from './temperature.js'
import {preview} from './environment-preview.js'
import {forecast} from './weather.js'

// The garden's time scale is shared with the household budget. These are
// game response curves in °C and game minutes, not literal dates to harvest.
const profiles={
  tomato:{base:10,full:22,chill:5,freeze:0},
  greens:{base:4,full:14,chill:0,freeze:-4}
}
const bound=x=>Math.min(1,Math.max(0,x))
const minutesPerDay=1440,interval=15
function grow(b,index,minutes,air,speed){
  const {intensity:rain,yard}=air
  const wet=rain?minutes:Math.min(minutes,b.moisture*28)
  b.moisture=rain?Math.min(100,b.moisture+minutes*rain):Math.max(0,b.moisture-minutes/28)
  const crop=profiles[b.seed]
  if(!crop||!b.buried)return
  const warmth=bound((yard-crop.base)/(crop.full-crop.base))
  // Unsprouted seed waits in cold soil. Exposed leaves lose turgor over
  // hours. A warm, watered spell gradually clears remaining stress.
  const prior=b.growth
  const cold=b.cold||0
  if(yard<crop.chill&&prior>0){
    const frost=bound((crop.freeze-yard)/6)
    const exposure=(bound((crop.chill-yard)/(crop.chill-crop.freeze))+2*frost)/minutesPerDay
    b.cold=bound(cold+minutes*exposure)
    const exposed=Math.max(0,minutes-Math.max(0,.5-cold)/exposure)
    if(frost)b.growth=Math.max(0,prior-frost*exposed/60)
    return
  }
  if(!warmth||!wet)return
  const recovery=warmth/720
  b.cold=bound(cold-wet*recovery)
  if(prior>=100)return
  // Integrate only until recovery is complete. Weeds and pests also
  // start reducing growth at the crossing, even within a single long tick.
  const stressMinutes=.5*(cold+b.cold)*Math.min(wet,cold/recovery)
  const spacing=1/(1+.09*Math.max(0,b.grains.length-3))
  const gain=(wet-.75*stressMinutes)*warmth*speed*spacing/(b.seed==='tomato'?26:17)
  const weedRate=.63,pestRate=.75
  let next=prior+gain*(b.weed?weedRate:1)*(b.pest?pestRate:1)
  if(!b.weed&&prior<25&&next>=25&&index%3===0){
    next=25+(next-25)*weedRate
    b.weed=true
  }
  if(!b.pest&&prior<55&&next>=55&&index%3===1){
    next=55+(next-55)*pestRate
    b.pest=b.eggs=true
  }
  b.growth=Math.min(100,next)
}

// Dawn already replaced the forecast. Retain the previous hazard only, never
// save a preview pin or draw a new hazard for the running game.
function earlierDay(s,g,day){
  const prior={seed:s.seed,life:s.life,minute:s.minute,day}
  if(day===Math.floor(g.last/minutesPerDay)+1&&g.lastSky!==undefined){
    if(g.lastSky)prior.weather={id:g.lastSky}
  }else prior.weather=forecast(prior)
  return prior
}

// Sample intervals on the same clock grid when stepping and sleeping.
// A day crossing must not apply the temperature at wake-up to the entire night.
export function growBeds(s,g,to){
  // Climate pins are keyed by the player session. Pass just the real
  // weather and calendar to the same sampler, even across a night skip.
  const today=preview(s)?{seed:s.seed,life:s.life,minute:s.minute,day:s.day,weather:s.weather}:s
  let state=today
  for(let from=g.last;from<to;){
    const start=Math.floor(from/interval)*interval
    const end=Math.min(start+interval,to)
    const day=Math.floor(start/minutesPerDay)+1
    if(state.day!==day)state=day===s.day?today:earlierDay(s,g,day)
    const air=climate(state,start%minutesPerDay+interval/2)
    for(let i=0;i<g.beds.length;i++){
      const b=g.beds[i]
      // Sowing, picking and watering settled during a skipped night must
      // not retroactively change growth before the worker finished.
      const since=Math.max(from,b.tendedAt??from)
      if(b.tilled&&end>since)grow(b,i,end-since,air,g.speed)
      if(b.tendedAt<=end)delete b.tendedAt
    }
    from=end
  }
  g.last=to
  g.lastSky=s.weather?.id??null
}
