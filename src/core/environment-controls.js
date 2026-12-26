import {climate} from './temperature.js'
import {canopyWeather} from './canopy-weather.js'
import {daylight} from './sunlight.js'
import {preview,sceneClock} from './environment-preview.js'

export {environmentFields,environmentPinned,resetEnvironment,sceneClock,setEnvironment} from './environment-preview.js'

const percent=value=>Math.round(value*100)
const degree=value=>Math.round(value*10)/10

/** Read live values in the panel's units, including inherited preset values. */
export function environmentValues(s){
  const air=climate(s),sky=daylight(s,air),trees=canopyWeather(s)
  return {
    weather:preview(s)?.weather??'natural',minute:Math.floor(sceneClock(s)),season:air.season,
    rain:percent(air.intensity),wind:percent(trees.wind),
    bearing:(360+Math.round(Math.atan2(trees.dx,-trees.dz)*180/Math.PI))%360,
    yard:degree(air.yard),hall:degree(air.hall),humidity:percent(air.humidity),
    light:percent(sky.level),haze:percent(sky.haze),
    wetness:percent(trees.soil??s.life?.soilWater??air.intensity),
    yellow:percent(trees.yellow),loss:percent(trees.loss)
  }
}
