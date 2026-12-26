import {walkingHeight} from '../core/terrain.js'
import {depth} from '../core/country-space.js'
import {group,vertical} from './estate-craft.js'
import {axeModel} from './estate-woodlot.js'
import {splitPose} from './woodlot-motion.js'
import {harvestLift} from './harvest-motion.js'
import {barnOffset} from '../core/barn-ladder.js'

export function fieldAxe(a,yard){
  const tool=group(yard)
  tool.name='Felling axe'
  axeModel(a,tool)
  return (life,p)=>{
    const action=p?.active
    const hit=action?.tree&&action.started
    const belt=life?.timber?.axe&&p?.zone==='yard'&&!p.absent&&!p.private
    tool.visible=!!(hit||belt)
    if(!tool.visible)return
    const h=walkingHeight(p.x,p.y)
    if(!hit){
      const angle=p.heading,c=Math.cos(angle),s=Math.sin(angle)
      const hip=p.height*.13
      const lift=action?.treePick?harvestLift(p):0
      tool.position.set(p.x-17*c+hip*s,h+lift+p.height*.33,(p.y+h*vertical)/depth-17*s-hip*c)
      if(p.onLoft||action?.ladder){
        const [dx,rise,dz]=barnOffset(p)
        tool.position.x+=dx;tool.position.y+=rise;tool.position.z+=dz
      }
      tool.rotation.set(0,-angle,1.37,'YXZ')
      return
    }
    const {right,yaw,angle}=splitPose(p,p.phase/action.duration)
    tool.position.set(p.x+right[0],h+right[1],(p.y+h*vertical)/depth+right[2])
    tool.rotation.set(0,-yaw,angle,'YXZ')
  }
}
