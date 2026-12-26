import {centimeters} from '../core/home-scale.js'
import {depth} from '../core/country-space.js'

// Local to the dining group. Leave both short corners clear of swinging
// knees as diners turn from their entry marks towards the chair.
export const diningTable=Object.freeze({
  x:26,z:11,yaw:.06,
  width:centimeters(160),depth:centimeters(78.4),height:centimeters(77),
  apron:5,inset:18
})

// Keep the mug off the runner and in front of the fruit dish. There is
// room around its handle even when the serving platter is on the table.
export function tableMug([x,y]){
  const {yaw,height}=diningTable,c=Math.cos(yaw),s=Math.sin(yaw)
  const u=-51,v=30
  return [x+diningTable.x+u*c+v*s,
    y+(diningTable.z-u*s+v*c)*depth-height*Math.sqrt(1-depth*depth)]
}
