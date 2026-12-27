import {onEstate} from '../core/property-space.js'
import {counterHeight} from '../core/kitchen-layout.js'
import {enamelCup,fraction} from './enamel-cup.js'
import {diningTableHeight,tableFoot} from './cup-positions.js'
import {movingCups,cupFoot} from './water-models.js'
import {grade} from './estate-grade.js'
import {locate} from './estate-craft.js'
import {animateLanding} from './toss-motion.js'

export function stationaryCups(scene){
  const mugs=[],placing=new WeakMap()
  function update(life,people){
    const table=tableFoot()
    const cups=movingCups(life.drinking?.cups,people,placing,table)
    for(const mug of mugs)mug.root.visible=false
    cups?.forEach((cup,i)=>{
      if(cup.place==='hand')return
      const [x,y]=cupFoot(cup,cups,table)
      if(!Number.isFinite(x+y))return
      const mug=mugs[i]??=enamelCup(scene)
      mug.root.visible=true
      mug.root.name='Mug_'+i
      const floor=cup.place==='floor'
      const [u,w]=floor?onEstate(cup.zone,x,y):[x,y]
      const height=floor?(cup.height||grade(u,w,cup.zone)):cup.place==='table'?diningTableHeight:counterHeight
      locate(mug.root,u,w,height)
      mug.root.scale.setScalar(.208)
      mug.root.rotation.y=.47
      animateLanding(scene,mug.root,cup)
      mug.fill(fraction(cup),cup.dirty)
    })
    return cups
  }
  return {mugs,update}
}
