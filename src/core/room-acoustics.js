import {roomWalls,interiorDoors,wallHit,passageStatus} from './room-sight.js'
import {bathInUse,doorAmount} from './doorways.js'
import {doorLocal,porchEntry} from './door-space.js'
import {passage} from './bedroom-passages.js'
import {primaryPassage} from './primary-bath.js'
import {bathroomPassage} from './wash-layout.js'
import {feet} from './walk-plane.js'
import {onEstate,yardOrigin} from './property-space.js'
import {inBarn,barnLocal} from './barn-space.js'
import {hayBarn} from './estate-layout.js'

// Mix targets at the same source distance. Apply distance and hearing once,
// at the listener. Cutoffs in Hz describe the low pass in the foley channel.
const clear=Object.freeze({gain:1,cutoff:15500})
const timber={gain:.72,cutoff:4100}
const plaster={gain:.6,cutoff:2700}
const tile={gain:.49,cutoff:1650}
const stone={gain:.46,cutoff:1400}
const exterior={gain:.54,cutoff:2100}
const panel={gain:.64,cutoff:3300}
const {hearth,pantry,scullery,washroom,wetEnd,reception}=roomWalls
// The narrow tiled return closes the gap between the vanity and the
// sliding door. Use the same endpoints as the rendered ceiling trim.
const wetReturn=passage('',washroom.x,washroom.y,bathroomPassage.x,bathroomPassage.y,0,0)
const partitions=[[hearth,stone],[pantry,plaster],[scullery,plaster],[washroom,tile],
  [wetEnd,tile],[wetReturn,tile],[reception,plaster]]

function cross(result,material,open=0){
  if(open>=1)return
  result.gain*=material.gain+(1-material.gain)*open
  // Accumulate high frequency loss independently of the order of the walls.
  const cutoff=material.cutoff+(clear.cutoff-material.cutoff)*open
  result.cutoff=1/(1/result.cutoff+1/cutoff-1/clear.cutoff)
}

function indoors(result,a,b,life,people){
  for(const [wall,material] of partitions){
    const x=wallHit(a,b,wall)
    if(x==null)continue
    // The serving hatch in the office wall is open above the sill.
    if(wall===reception&&x>23&&x<105)continue
    cross(result,material)
  }
  for(const door of interiorDoors){
    const x=wallHit(a,b,door)
    if(x==null)continue
    if(Math.abs(x)>door.width/2){
      cross(result,door===primaryPassage||door===bathroomPassage?tile:plaster)
      continue
    }
    if(!people.some(p=>passageStatus(door,p,bathInUse(p,door,life?.plan))))cross(result,timber)
  }
}

// An off-axis sound can still come around the jamb. Restrict the indirect
// contribution to the same facade and fade it away from the actual opening.
function outsideDoor(result,[u,v],[s,t],half,open){
  if(v*t>0||v===t){cross(result,exterior);return}
  const offset=Math.abs(u+(s-u)*v/(v-t))-half
  if(offset<=0)cross(result,panel,open)
  else cross(result,exterior,open*.45/(1+offset/(half*3)))
}

// People walk on the compressed map. Planted boots and fixture origins
// already carry the floor ordinate and must not be projected a second time.
const floor=p=>onEstate(p.zone,p.x,p.floorY??feet(p))
const barnPoint=([x,y])=>barnLocal(x-yardOrigin[0],y-yardOrigin[1])
const insideBarn=p=>p.zone==='yard'&&inBarn(p.x,p.y)

export function roomTransmission(listener,point,life,people=[listener]){
  const home=listener.zone==='hall',source=point.zone==='hall'
  const barn=insideBarn(listener)!==insideBarn(point)
  if(listener===point||!home&&!source&&!barn)return clear
  const a=floor(listener),b=floor(point),result={...clear}
  if(home||source)indoors(result,a,b,life,people)
  if(home!==source){
    outsideDoor(result,doorLocal('hall','front',...a),doorLocal('hall','front',...b),
      porchEntry.half,doorAmount(life,'front'))
  }
  if(barn)outsideDoor(result,barnPoint(a),barnPoint(b),hayBarn.opening/2,doorAmount(life,'barn'))
  return result
}
