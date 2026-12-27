import {rainfallAt} from './rain-cycle.js'
import {seasonalValue} from './estate-calendar.js'
import {preview,sceneClock} from './environment-preview.js'

const clamp=x=>Math.min(1,Math.max(0,x))
const hours={winter:9,spring:12,summer:15,autumn:11}
const peak={winter:.56,spring:.94,summer:1.13,autumn:.83}

// The back of the house looks toward the equator. East is the right
// side of the plan. All light directions point from ground to source.
export function daylight(s,air){
  const edit=preview(s)
  const natural=s.life?.followCalendar&&!edit?.season
  const span=60*(natural?seasonalValue(s.day,hours):hours[air.season]??12)
  const altitude=natural?seasonalValue(s.day,peak):peak[air.season]??.92
  const hour=(sceneClock(s)-720)/span
  const phase=hour*Math.PI
  const elevation=Math.max(0,Math.cos(phase))*altitude
  const level=edit?.light??clamp((.525-Math.abs(hour))*12)
  const y=Math.sin(elevation)
  const across=Math.cos(elevation)
  const x=-Math.sin(phase)*across,z=-Math.cos(phase)*across
  const haze=edit?.haze??clamp(air.intensity*6)
  const direct=air.rain?0:clamp(y*6)*(1-haze)*(edit?.light??1)
  const recent=direct&&y<.68&&!air.rain?Math.max(rainfallAt(s,s.minute-8),rainfallAt(s,s.minute-20)):0
  return {x,y,z,level,direct,haze,amber:clamp((.63-y)*1.95),afterglow:direct*clamp(5*recent)}
}
