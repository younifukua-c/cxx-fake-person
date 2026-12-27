import {onEstate} from '../core/property-space.js'
import {counterHeight} from '../core/kitchen-layout.js'
import {enamelCup,fraction} from './enamel-cup.js'
import {diningTableHeight,tableFoot} from './cup-positions.js'
import {movingCups,cupFoot} from './water-models.js'
import {locate} from './estate-craft.js'
import {cupSurface,fallenCup,wetFloor} from './cup-spill.js'

export function stationaryCups(scene){
  const mugs=[],placing=new WeakMap()
  let spills
  function update(life,people){
    const table=tableFoot()
    const cups=movingCups(life.drinking?.cups,people,placing,table)
    for(const mug of mugs)if(mug)mug.root.visible=false
    cups?.forEach((cup,i)=>{
      if(cup.place==='hand')return
      const [x,y]=cupFoot(cup,cups,table)
      if(!Number.isFinite(x+y))return
      const mug=mugs[i]??=enamelCup(scene)
      mug.root.visible=true
      mug.root.name='Mug_'+i
      const floor=cup.place==='floor'
      const surface=floor&&!cup.height?cupSurface(scene,life.drinking.cups[i]):null
      mug.contact=surface?.point
      if(surface)mug.root.position.copy(surface.point)
      else{
        const [u,w]=floor?onEstate(cup.zone,x,y):[x,y]
        const height=floor?cup.height:cup.place==='table'?diningTableHeight:counterHeight
        locate(mug.root,u,w,height)
      }
      mug.root.scale.setScalar(.208)
      if(surface&&cup.fallenYaw!=null)fallenCup(scene,mug,cup,people,surface.spring)
      else{
        mug.airborne=false
        mug.root.rotation.set(0,.47,0)
        mug.fill(fraction(cup),cup.dirty)
      }
    })
    if(life.drinking?.spills?.length)spills??=wetFloor(scene)
    if(spills&&!spills(life))spills=null
    return cups
  }
  return {mugs,update}
}
