import {ageYears} from '../core/aging.js'
import {setHairYears} from './hair-age.js'
import {setSkinYears} from './skin-years.js'

export function ageAppearance(root,p){
  // The studio preview keeps its own manually chosen strand and skin settings.
  if(globalThis.location?.pathname==='/play')return
  const years=ageYears(p)
  setHairYears(root,years)
  setSkinYears(root,years)
}
