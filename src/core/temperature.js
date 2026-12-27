// Temperatures are simulated in °C and game minutes. Only thermal events
// are stored; reading a value or switching cameras never advances the clock.
import {rainfallAt} from './rain-cycle.js'
import {canPay,change} from './provisions.js'
import {localMinute,preview} from './environment-preview.js'
import {daylight} from './sunlight.js'
import {hoodState} from './range-hood.js'
import {canopyWeather,changeCanopySeason} from './canopy-weather.js'
import {followsCalendar,seasonOf,seasonalValue} from './estate-calendar.js'
const means={spring:12,summer:25,autumn:10,winter:-3}
const ranges={spring:6,summer:6,autumn:7,winter:5}
const moistureLevels={spring:.72,summer:.66,autumn:.77,winter:.83}
export const seasons=Object.keys(means)
const clamp=x=>Math.max(0,Math.min(1,x))
const at=s=>1440*(s.day-1)+s.minute
const outside=new Set(['garden','barn','pen','shed','gate','home','well','river','fishing','woodlot'])
// Thermal inertia in game minutes. Surfaces near the fire and on the
// outside wall use a blend of their local heat sources.
const lag={stove:55,store:100,tea:42,desk:75,drawer:68,sofa:34,table:46,
  garden:180,barn:90,pen:60,shed:80,gate:12,exit:45,home:70,river:245,fishing:245,woodlot:90}
export function climate(s,minute=s.minute){
  const edit=preview(s)
  const season=edit?.season??seasonOf(s)
  const natural=!edit?.season&&followsCalendar(s.life)
  const base=natural?seasonalValue(s.day,means):means[season]
  const range=natural?seasonalValue(s.day,ranges):ranges[season]
  const moisture=natural?seasonalValue(s.day,moistureLevels):moistureLevels[season]
  const sun=Math.cos((localMinute(s,minute)-870)*Math.PI/720)
  const frost=(edit?.weather??s.weather?.id)==='frost',intensity=rainfallAt(s,minute),rain=intensity>0
  const yard=edit?.yard??(base+range*sun-(frost?9:Math.min(3,intensity*10)))
  // Stockpiling wood for a cold night is not a lit daytime hearth.
  const fire=s.life?.fire
  const hall=edit?.hall??(18+.29*(yard-10)+(fire?4:0))
  const humidity=edit?.humidity??clamp(moisture+Math.min(.1,intensity*.33)-.055*sun)
  return {season,yard,hall,rain,intensity,humidity,sun}
}
// Called once on entry (including old saves) and once per dawn. A weather
// preview never enters this path or changes the saved growth cycle.
export function syncCalendar(s){
  settleFire(s)
  const life=s.life
  if(life.washedLeaves&&life.washedLeaves.season==null)life.washedLeaves.season='autumn'
  const next=seasonOf(s)
  if((life.season??'autumn')!==next)changeCanopySeason(s,next)
  life.followCalendar=followsCalendar(life)
  life.season=next
  return life
}
export function setSeason(s,id){
  if(!s.life||id!=='auto'&&!seasons.includes(id))return false
  const auto=id==='auto'
  if(auto===followsCalendar(s.life)&&(auto||s.life.season===id))return false
  settleFood(s)
  if(!auto&&seasonOf(s)!==id)changeCanopySeason(s,id)
  s.life.followCalendar=auto
  if(auto)syncCalendar(s)
  else s.life.season=id
  return true
}
const logMinutes=8*60
const firewood={wood:1}
const hotStone=(start,elapsed)=>148+(start-148)*Math.exp(-elapsed/6)

// A lit log burns against the estate clock. Banked wood keeps its unused
// minutes. Legacy lit saves keep their existing log without a new charge.
export function settleFire(s){
  const life=s.life
  if(!life?.fire)return
  const f=life.hearth??={at:at(s),start:148}
  f.minutes??=logMinutes
  const end=f.at+f.minutes
  if(at(s)<end)return
  // End the hot interval at the real cutoff, even on a single long skip.
  const minute=end-1440*(s.day-1)
  if(currentMeal(s)?.heat?.time<=minute)settleFood({...s,minute})
  life.hearth={at:end,start:hotStone(f.start,f.minutes),minutes:0}
  life.fire=false
}
export function lightFire(s,on){
  if(!s?.life||s.ending||typeof on!=='boolean')return false
  settleFire(s)
  const life=s.life
  if(!!life.fire===on)return true
  const f=life.hearth
  let minutes=f?.minutes??0
  if(!on)minutes-=at(s)-f.at
  else if(!minutes){
    if(!canPay(s,firewood))return false
    change(s,firewood,-1)
    minutes=logMinutes
  }
  settleFood(s)
  life.hearth={start:surface(s,'stove'),at:at(s),minutes}
  life.fire=on
  return true
}
export function switchOn(s,id){
  if(!s?.life||!['radio','tv'].includes(id))return
  const devices=s.life.devices??={}
  devices[id]??=at(s)
}
export const currentMeal=s=>s.life?.plan?.meals?.find(m=>m.began!=null&&!m.done&&!m.cleaned)
export function temperature(s,id,air=climate(s)){
  const region=outside.has(id)?'yard':'hall'
  const room=lag[id]?climate(s,s.minute-lag[id])[region]:air[region]
  if(id==='stove'){
    const f=s.life?.hearth
    if(!f)return s.life?.fire?148:room+4
    const elapsed=Math.max(0,at(s)-f.at)
    if(s.life.fire)return hotStone(f.start,elapsed)
    const target=room+4
    return target+(f.start-target)*Math.exp(-elapsed/34)
  }
  if(id==='kitchen'||id==='pot'){
    const m=currentMeal(s)
    if(m?.lift)return cooling(s,m.lift.contact,m.lift.at,s.minute,23)
    if(m)return foodTemperature(s,m)
    return s.day===1&&s.life?.simmer!=null?cooling(s,91,s.life.simmer,s.minute,26):room
  }
  if(id==='exit')return (air.yard+room)/2
  if(id==='hood'){
    const rise=Math.max(0,temperature(s,'pot',air)-room)
    const {speed,light}=hoodState(s.life,rise>0)
    return room+rise*(.12-.025*speed)+(light?1.5:0)
  }
  if(id==='fire')return room+(temperature(s,'stove',air)-room)*.05
  if(id==='table'&&currentMeal(s)?.ready!=null)return room+.08*(foodTemperature(s,currentMeal(s))-room)
  if(id==='garden'||id==='barn'||id==='shed')return air.yard+2*Math.max(0,air.sun)
  if(id==='gate')return air.yard+8*Math.max(0,air.sun)
  const since=s.life?.devices?.[id]
  if(since!=null)return room+(id==='tv'?13:6)*(1-Math.exp(-Math.max(0,at(s)-since)/8))
  return room
}
export function surface(s,id,air=climate(s)){
  const value=temperature(s,id,air)
  if((id==='pot'||id==='kitchen')&&!currentMeal(s)?.lift)return Math.min(value,air.hall+.81*(value-air.hall))
  return value
}

// A deep pot retains heat longer than a shallow serving dish or individual bowl.
// Sample the ambient curve on a fixed grid independent of frame rate.
export function cooling(s,start,from,to,tau,zone='hall'){
  let value=start
  for(let t=from;t<to;){
    const bucket=Math.floor(t/10)*10
    const end=Math.min(to,bucket+10)
    const air=climate(s,bucket+5)[zone]
    value=air+(value-air)*Math.exp(-(end-t)/tau)
    t=end
  }
  return value
}
export function foodTemperature(s,m,now=s.minute){
  if(m.heat)return cooling(s,m.heat.value,m.heat.time,now,m.ready!=null?32:58)
  if(m.ready!=null)return cooling(s,84,m.ready,now,32)
  const air=climate(s,now).hall
  const progress=(now-m.began)/m.minutes
  return air+(94-air)*clamp((progress-.3)/.51)
}
export function portionTemperature(s,m,id){
  const served=m.portions?.[id]
  return served?cooling(s,served.value,served.time,s.minute,13):foodTemperature(s,m)
}
export function settleFood(s){
  const m=currentMeal(s)
  if(!m?.heat)return
  m.heat={time:s.minute,value:foodTemperature(s,m)}
  for(const id of Object.keys(m.portions??{})){
    m.portions[id]={time:s.minute,value:portionTemperature(s,m,id)}
  }
}
export function steamLevel(celsius,air,outdoors=false){
  const ambient=outdoors?air.yard:air.hall
  const excess=celsius-ambient
  const wet=clamp((air.humidity-.42)*1.7)
  return clamp((excess-17+wet*7)/56)*clamp((celsius-29)/36)*
    clamp(.68+wet*.29+(19-ambient)*.014)
}

export function kitchenHeat(s,people){
  const air=climate(s),m=currentMeal(s)
  const result={air,sun:daylight(s,air),canopy:canopyWeather(s),pot:0,table:0,portions:{},served:m?.ready!=null,
    extraction:hoodState(s.life).speed,
    cooking:m&&m.ready==null&&m.service?.phase!=='table'&&s.minute>=m.began+m.minutes*.3}
  if(!m){
    if(s.day===1&&s.life?.simmer!=null){
      result.pot=steamLevel(temperature(s,'pot',air),air)
      result.cooking=result.pot>0
      const soup=s.life.supper
      if(soup?.heat&&soup.collected==null){
        const steam=steamLevel(foodTemperature(s,soup),air)
        if(soup.service?.phase==='table')result.portions[soup.service.who]=steam
        if(soup.ready!=null){
          result.served=true
          result.table=steam
          for(const p of people)if(p.task==='eat'&&soup.ate.includes(p.id)){
            result.portions[p.id]=steamLevel(portionTemperature(s,soup,p.id),air)
          }
        }
      }
    }
    return result
  }
  const food=foodTemperature(s,m),mist=steamLevel(food,air)*(m.moisture??1)
  if(m.collected!=null)result.served=false
  else if(m.ready!=null){
    result.table=mist
    for(const p of people){
      if(p.task==='eat'&&m.ate.includes(p.id))result.portions[p.id]=steamLevel(portionTemperature(s,m,p.id),air)*(m.moisture??1)
    }
  }else if(m.service?.phase==='table')result.portions[m.service.who]=mist
  else result.pot=mist
  return result
}
