import {draw} from './random.js'
import {scheduledRain} from './rain-cycle.js'
import {preview} from './environment-preview.js'

const dayLength=1440
const clamp=x=>Math.min(1,Math.max(0,x))
const smooth=x=>x*x*(3-2*x)
const cache=new WeakMap()
const clockOf=s=>dayLength*(s.day-1)+s.minute

// A front lasts roughly 10–18 real seconds at normal speed. During the
// slow arrival scene a game minute takes 18 s. Later it takes 2/3 s.
function width(s){
  const variation=draw(s.seed,'wind rhythm',s.day)
  return dayLength/Math.floor(s.day===1?1260+variation*310:68+variation*28)
}

function front(s,index,span,out){
  const rain=scheduledRain(s,(index+.5)*span)
  // A low roll is windy even without rain, a high one stays calm in rain.
  const chance=.32+.57*Math.sqrt(rain)
  if(draw(s.seed,'wind',s.day,index)>=chance){
    out.peak=out.energy=0
    return
  }
  const lift=draw(s.seed,'gust',s.day,index)
  out.peak=clamp(.13+.66*lift*lift+rain*.34)
  out.energy=out.peak*out.peak*(1+.52*rain)
}

// The pulse 16 x²(1-x)² begins and ends at rest. Integrate its square
// exactly so lost leaves depend on wind exposure, never frame count.
function integral(x){
  return 256*x**5*(1/5+x*(-4/6+x*(6/7+x*(-4/8+x/9))))
}
const whole=integral(1)

function between(s,a,b,span,sum,out){
  for(let i=Math.floor(a);i<b;i++){
    front(s,i,span,out)
    const from=Math.max(0,a-i)
    sum+=out.energy*span*(whole-integral(from))
  }
  return sum
}

// Past weather is already in the nightly record. An old campaign with no
// record for a day uses the normal seeded shower schedule for that day.
function previousDays(s,start){
  const past={seed:s.seed},sample={}
  let sum=0
  for(let day=Math.floor(start/dayLength)+1;day<s.day;day++){
    const history=s.cases?.[s.day-day-1]
    past.day=day
    past.weather=history?.day===day?history.weather:undefined
    const span=width(past)
    const from=Math.max(0,start-dayLength*(day-1))/span
    sum=between(past,from,Math.round(dayLength/span),span,sum,sample)
  }
  return sum
}

// Only rebuild the current day's prefix on a load, date change, rewind
// or manual change of season. Settled crowns need no historical replay.
function sample(s,start,clock,out){
  let c=cache.get(s)
  if(!c||c.seed!==s.seed||c.day!==s.day||c.weather!==s.weather?.id||c.start!==start||s.minute<c.index*c.span){
    const sum=start!=null&&start<clock?previousDays(s,start):0
    const span=width(s)
    const first=Math.max(0,start-(s.day-1)*dayLength)/span
    c={seed:s.seed,day:s.day,weather:s.weather?.id,start,index:-1,sum,span,until:first}
    cache.set(s,c)
  }
  const {span}=c,i=Math.floor(s.minute/span)
  if(c.index!==i){
    if(start!=null&&i>c.until)c.sum=between(s,c.until,i,span,c.sum,c)
    c.index=i
    c.until=Math.max(c.until,i)
    front(s,i,span,c)
    const angle=2*Math.PI*draw(s.seed,'breeze',s.day,Math.floor(i/5))+
      .72*(draw(s.seed,'veer',s.day,i)-.5)
    c.dx=Math.cos(angle)
    c.dz=Math.sin(angle)
  }
  const x=s.minute/span-i,pulse=4*x*(1-x)
  out.dx=c.dx
  out.dz=c.dz
  out.wind=c.peak*pulse*pulse
  const force=pulse**4
  c.power=c.energy*force
  c.dose=c.sum+c.energy*span*Math.max(0,integral(x)-integral(clamp(c.until-i)))
  return c
}

// Only a season change writes anything to the save. A single threshold
// per blade then works for the entire growth cycle, including across dawn.
export function changeCanopySeason(s,id){
  const {clock,cycle,loss,yellow}=seasonalWeather(s,{})
  const state=s.life.canopy={season:id,start:clock,cycle,loss,yellow}
  delete s.life.washedLeaves
  delete s.life.sheetRain
  // Keep the old ordering until every bud is open. Otherwise a handful
  // of overwintering leaves would jump to new positions on the same frame.
  if(id==='spring'||id==='summer'&&loss>0){
    state.open=clock+dayLength*(id==='spring'?4:1)
    state.next=draw(s.seed,'bud',cycle,clock)
  }
}

function autumnLimit(cycle,air,days,out){
  // The weakest fraction of normally persistent leaves can still be
  // stripped by a series of hard gusts. Extended autumn dries them too.
  const force=clamp(air.dose/1600)
  const late=clamp((days-16)/8)
  const exposed=force+(1-force)*late
  const limit=1-.0018*Math.max(0,cycle-.07-.17*exposed)
  if(limit<1){
    const drying=days>=16&&days<24?(1-force)/(8*dayLength):0
    const wind=force<1?(1-late)*air.power/1600:0
    out.lossRate=.0018*.17*(wind+drying)
  }
  return limit
}

// The caller may supply a reusable output object. clock is in game minutes
// and lossRate is the fraction of the crown detaching per game minute.
export function canopyWeather(s,out={}){
  const edit=preview(s)
  seasonalWeather(s,out,edit?.season)
  const washed=s?.life?.washedLeaves
  if(washed&&washed.season===(edit?.season??s.life.season))out.loss+=washed.loss*(1-out.loss)
  if(edit?.wetness!=null)out.soil=edit.wetness
  else if(Object.hasOwn(out,'soil'))delete out.soil
  if(!edit)return out
  if(edit.bearing!=null){
    const rad=edit.bearing*Math.PI/180
    out.dx=Math.sin(rad)
    out.dz=-Math.cos(rad)
  }
  if(edit.wind!=null)out.wind=edit.wind
  if(edit.yellow!=null)out.yellow=edit.yellow
  if(edit.loss!=null){
    out.loss=edit.loss
    out.lossRate=0
  }
  return out
}

export function seasonalWeather(s,out,seasonOverride){
  if(!Number.isFinite(s?.day)||!Number.isFinite(s.minute)){
    s={...s,day:Number.isFinite(s?.day)?s.day:1,minute:Number.isFinite(s?.minute)?s.minute:1247}
  }
  const season=seasonOverride??s.life?.season??'autumn'
  const prior=s.life?.canopy?.season===season?s.life.canopy:undefined
  const clock=out.clock=clockOf(s)
  const begin=prior?.start??1240
  const open=prior?.open??(season==='spring'?begin+4*dayLength:begin)
  const growing=clock<open&&open>begin
  const days=Math.max(0,clock-open)/dayLength
  out.lossRate=0
  // Even with zero wind all seasonal thresholds settle within 24 days.
  const settled=growing||season==='spring'||days>=24
  const air=sample(s,settled?null:open,clock,out)
  const cycle=out.cycle=(!growing&&prior?.next!=null?prior.next:prior?.cycle)??(air.initialCycle??=draw(s.seed,'bud'))
  if(growing||season==='spring'){
    out.yellow=0
    out.loss=growing?(prior?.loss??1)*(1-smooth(clamp((clock-begin)/(open-begin)))):0
    return out
  }
  const winter=season==='winter',summer=season==='summer'
  const colorDays=winter?1:7
  const age=clamp(days/colorDays)
  const hue=prior?.yellow??(winter?1:.28)
  out.yellow=summer?0:hue+(1-hue)*smooth(age)
  // In some winters the hardest-to-detach few blades persist. In others
  // the threshold reaches exactly 1, allowing a completely bare crown.
  const limit=winter?1-Math.max(0,cycle-.57)*.0016:summer?.025:autumnLimit(cycle,air,days,out)
  const base=summer?0:prior?.loss??(winter?.975:0)
  const frailty=summer?.025:.17+.83*out.yellow
  const rate=winter?.54:summer?.058:.064
  const load=days*rate+air.dose*.00125
  out.loss=Math.max(base,Math.min(limit,base+frailty*load))
  if(clock<open||base>=limit)out.lossRate=0
  else if(out.loss<limit){
    const aging=summer?0:.83*(1-hue)*6*age*(1-age)/(colorDays*dayLength)
    out.lossRate=frailty*(rate/dayLength+air.power*.00125)+aging*load
  }
  return out
}
