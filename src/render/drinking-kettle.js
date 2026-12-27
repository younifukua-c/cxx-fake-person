import {group} from './estate-craft.js'
import {runningWater} from './plumbing.js'
import {kettleSpot,kettleTap} from '../core/cup-sources.js'
import {counterHeight,counterLift} from '../core/kitchen-layout.js'

// Stove-top urn on the front right grate. An extended tap clears the
// front rail so a cup can fit beneath it without moving the heavy urn.
export function waterKettle({turn,pipe,rod,oval},run){
  const [x,z]=kettleSpot,[,h,tap]=kettleTap
  const body=group(run,x,counterHeight-counterLift,z)
  body.name='Drinking kettle'
  const glaze=0x426061,steel=0xd1c0a8,grip=0x362820
  turn(body,'enamel',glaze,0,0,0,[[0,0],[7,0],[8,.4],[8.6,1.6],[8.7,14],[8.4,16],[6.6,18],[6.6,19],[0,19]])
  turn(body,'nickel',steel,0,0,0,[[7.5,.2],[8.4,.5],[8.55,1],[8.5,1.4],[8,1.5]])
  turn(body,'nickel',steel,0,19,0,[[0,0],[6.9,0],[7,.5],[6.7,.9],[4,1.8],[1,2.1],[0,2.1]])
  turn(body,'blackiron',grip,0,21,0,[[0,0],[1,0],[1,.8],[1.7,1.4],[1.5,2.1],[0,2.2]])
  for(const s of [-1,1]){
    pipe(body,'blackiron',grip,0,0,0,.92,[[8*s,15,0],[10*s,14,0],[10.6*s,11,0],[9*s,9,0]])
    oval(body,'brushed',steel,8.6*s,15,0,.77,1.1,1.1)
  }
  pipe(body,'brushed',steel,0,0,0,1.05,[[0,8,7],[0,9,12],[0,13,tap-2],[0,13,tap],[0,h,tap]])
  turn(body,'nickel',steel,0,h,tap,[[.8,0],[1.36,0],[1.35,1],[.8,1.25]])
  const valve=group(body,0,13,tap-1.6)
  rod(valve,'brushed',steel,[0,0,0],[0,2.4,0],1.25)
  rod(valve,'blackiron',grip,[0,2.4,-1],[0,2.4,3],1.5)
  const stream=runningWater(body,h,tap,-6)
  return people=>{
    const t=people.find(p=>p.active?.cupSource==='kitchen')?.cupProgress??0
    valve.rotation.x=-.52*Math.max(0,Math.min(1,(t-.32)/.05,(.9-t)/.05))
    stream.visible=t>.36&&t<.86
  }
}
