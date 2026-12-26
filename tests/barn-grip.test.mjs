import assert from 'node:assert/strict'
import test from 'node:test'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {makeGait,actorScale,depth} from '../src/core/gait.js'
import {newHousehold} from '../src/core/household.js'
import {atBarn} from '../src/core/estate-layout.js'
import {barnStops,hayRacks,bundleHeight} from '../src/core/barn-space.js'
import {feedLimit,feedPickupPhase} from '../src/core/livestock.js'
import {chores,hayGripHeight} from '../src/core/yard-work.js'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {actorRig}=await import('../src/render/actor-rig.js')
const {socket}=await import('../src/render/arm-reach.js')
const {bundleScale}=await import('../src/render/feed-portions.js')

for(const onLoft of [false,true])test((onLoft?'阁楼':'底层')+'每一捆取放时双掌接触草捆，草捆保持架上大小、位置和朝向',()=>{
  const p=newHousehold(0,true).player.person
  const rig=actorRig(new T.Group(),'zhou')
  const station=onLoft?barnStops.loft:barnStops.straw
  const rack=onLoft?hayRacks.loft:hayRacks.floor
  const [wx,wy]=atBarn(rack.x,rack.z)
  const normal=p.height
  Object.assign(p,{onLoft,x:station.at[0],y:station.at[1],zone:'yard',heading:station.face,
    gaze:station.face,target:station.face,task:'handleItem',speed:0,walking:false})
  p.gait=makeGait(p,p.y)
  for(const [height,width] of [[1,1],[.92,1.09],[1.08,.91]])for(let i=0;i<feedLimit;i++){
    p.height=normal*height
    p.frameWidth=width
    const scale=actorScale(p)
    const centre=new T.Vector3(wx-p.x,bundleHeight(i),(wy-p.y)/depth)
    for(const chore of ['straw','returnHay']){
      const taking=chore==='straw'
      const hay=taking?i+1:i
      p.feedCarry=taking?null:'hay'
      const livestock={day:1,held:p.feedCarry,stock:{hay,grain:0},loftHay:onLoft?hay:0}
      const rackHeight=hayGripHeight({life:{livestock},day:1},p,chore)
      const duration=chores[chore].seconds
      p.active={started:true,duration,chore,rackHeight}
      if(taking){
        p.phase=duration*feedPickupPhase
        rig.update(p,1/60)
        assert.ok(!rig.farmLoads?.hay?.visible)
      }
      p.phase=duration*(taking?feedPickupPhase+.001:.99)
      rig.update(p,1/60)
      const item=rig.farmLoads.hay
      const world=(x,y,z)=>item.localToWorld(new T.Vector3(x,y,z)).multiplyScalar(scale)
      assert.ok(item.visible)
      assert.ok(world(0,0,0).distanceTo(centre)<.01,'交接时草捆离开草架')
      const [ax,ay]=atBarn(rack.x,rack.z+100*bundleScale)
      assert.ok(world(100,0,0).distanceTo(new T.Vector3(ax-p.x,centre.y,(ay-p.y)/depth))<.01)
      for(const limb of rig.limbs){
        const pad=world(limb.sign*50,-22,-11/item.scale.y)
        const gap=socket(limb.hand).multiplyScalar(scale).distanceTo(pad)
        assert.ok(gap<2.5,`${chore} 第 ${i+1} 捆 身高 ${p.height} 掌心偏离 ${gap/1.25} cm`)
      }
    }
  }
})
