import {depth} from './country-space.js'

export const wellFoot=[681,225]
export const wellTurn=-1.07,wellScale=.83
// Keep the pail on the near stone coping, clear of the windlass support.
export const wellPail=[44,67,-32]
export const paving={inner:40,outer:136,east:16,front:29}

// The outside course is offset toward the person turning the handle.
// Root coordinates are screen ground positions, unlike the mesh vertices.
export function onPaving(x,y,clearance=0){
  const dx=x-wellFoot[0]-paving.east
  const dz=(y-wellFoot[1])/depth-paving.front
  return dx*dx+dz*dz<(paving.outer+clearance)**2
}
