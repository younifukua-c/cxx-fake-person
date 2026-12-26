import * as T from '/three/three.module.js'
import {seam} from './sculpt.js'
import {handlePoint,handleRadius} from './inspection-transfer.js'

// The canvas pack is attached below the bedroll. Route both ends around
// the roll, keeping knuckle space above it even as the luggage tilts.
export function packHandle(parent,harness){
  const {y,z}=handlePoint(new T.Vector3(),harness,0)
  const rise=harness?[[72,98,48],[84,143,53],[88,194,34],[86,222,-4],[74,y,z]]:
    [[56,45,7],[72,74,5],[77,96,1],[67,y,z]]
  const points=[...rise,[25,y,z],[0,y,z],[-25,y,z],...rise.map(([x,y,z])=>[-x,y,z]).reverse()]
  const radius=handleRadius(harness)
  const handle=seam(parent,0x412719,radius,points)
  handle.name='carryLoop'
  seam(parent,0x90633e,.95,points.map(([x,y,z])=>[x,y,z+radius-.1]))
}
