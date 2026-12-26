import {hearth} from '../src/core/hearth.js'
import {depth} from '../src/core/gait.js'

// Reconstruct distances from the actual stone dimensions and wall vector,
// independently of the clearance polygon used for navigation.
const [x,y,X,Y]=hearth.wall
const length=Math.hypot(X-x,(Y-y)/depth)
const dx=(X-x)/length,dz=(Y-y)/depth/length
export function fromStone(u,v){
  const a=u-x,b=(v-y)/depth
  const side=Math.abs(a*dx+b*dz-hearth.center)-hearth.slab.width/2
  const front=b*dx-a*dz-hearth.slab.offset-hearth.slab.depth/2
  return Math.hypot(Math.max(0,side),Math.max(0,front))
}
