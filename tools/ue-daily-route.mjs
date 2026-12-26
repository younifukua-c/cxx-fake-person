// Screen-reachable stops under the normal follow camera. Points on the
// approach to the well and gate are the campaign's own interaction anchors.
import {onEstate,sites} from '../src/core/grounds.js'
import {stops} from '../src/core/room.js'

export const dailyRoute=[
  ['chairs','hall',[1010,604]],
  ['door','hall',[1300,715]],
  ['steps','yard',[1470,887]],
  ['well','yard',onEstate('yard',...sites.well.at)],
  ['gate','yard',onEstate('yard',...sites.gate.at)],
  ['path','yard',[1940,945]],
  ['yard','yard',[1624,988]],
  ['entry','hall',stops.exit],
  ['hall','hall',[1020,674]]
]
