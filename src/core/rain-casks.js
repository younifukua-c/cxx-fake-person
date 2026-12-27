import {atBarn} from './estate-layout.js'
import {depth} from './country-space.js'

// The rinse and drinking actions use the very same tap and reservoir.
const barrel=(id,[x,y],scale,turn)=>({id,x,y,scale,turn,zone:'yard',kind:'cask',
  stand:id==='porchWater'?[x-38,y+34]:[x-44,y+39],tap:[x,y+depth*37],
  height:scale*.54,rx:scale*.35,ry:scale*.46})
export const casks=[
  barrel('porchWater',[281,469],96,-.4),
  barrel('wellWater',[800,233],91,1.7),
  barrel('barnWater',atBarn(472,-74),96,.55)
]
