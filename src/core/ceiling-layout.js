import {furniture} from './furniture.js'
import {centimeters} from './home-scale.js'

// Floor coordinates, centre of shade and physical scale. The headroom
// and the light mesh must follow the same fixture when a room is moved.
export const ceilingHeight=centimeters(304.8)
export const pendants=[
  ['dining',furniture.dining.origin,261,1.17],
  ['lounge',[495,646],302,1.21],
  ['kitchen',[771,253],307,.98],
  ['entry',[1448,729],310,.94],
  ['family',[311,390],317,.91],
  ['twin',[1231,238],317,.91]
]
