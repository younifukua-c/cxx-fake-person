import {depth} from './country-space.js'

export const pegYaw=-.715
export const pegSpacing=54
function hook(i){
  return [1407+i*pegSpacing*Math.cos(pegYaw),587-i*pegSpacing*Math.sin(pegYaw)*depth]
}
export const hooks={flashlight:hook(-1),raincoat:hook(0),umbrella:hook(1)}
const hangingHeight={flashlight:137,raincoat:129,umbrella:120}
const floorHeight={flashlight:6,raincoat:10,umbrella:9}

export function gearHeight(id,hanging){
  return (hanging?hangingHeight:floorHeight)[id]
}
