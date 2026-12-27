import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {W,H} from '../src/render/lens.js'
import {manorCamera} from '../src/render/manor-camera.js'
import {planPoint,planLocal} from '../src/core/plan-angle.js'
import {onEstate,groundPoint} from '../src/core/property-space.js'
import {depth} from '../src/core/country-space.js'
import {yardLevel} from '../src/render/estate-grade.js'
import {planPicker} from '../src/ui/plan-pick.js'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {projectPlan}=await import('../src/render/estate-plan.js')
const {detailOrbit}=await import('../src/render/inspection-orbit.js')
const vertical=Math.sqrt(1-depth**2)
function close([u,v],[x,y]){
  assert.ok(Math.hypot(u-x,v-y)<1e-6,JSON.stringify({u,v,x,y}))
}

test('八个机位及旋转途中，屋内外地面、人物和悬空目标与三维投影重合',()=>{
  const camera=new T.OrthographicCamera(0,W,0,-H,1,11000),room=manorCamera()
  const hero={zone:'hall',x:952,y:635}
  room.connect(hero)
  for(let step=0;step<8;step++){
    hero.zone=step%2?'yard':'hall'
    room.turnPlan(1)
    for(const dt of [.018,.04,1]){
      room.step(dt)
      const f=room.frame()
      projectPlan(f.hall,camera,{},new T.Vector3(),0,hero,(W/2-f.hall.x)/f.scale,(H/2-f.hall.y)/f.scale)
      for(const [zone,x,y] of [['hall',1084,649],['yard',1388,546]]){
        const [a,b]=onEstate(zone,x,y),base=zone==='yard'?yardLevel:0
        for(const height of [0,140,203]){
          const p=new T.Vector3(a,base+height,(b+vertical*base)/depth).project(camera)
          const uv=planPoint(f[zone],x,y,height*vertical)
          close(uv,[(p.x+1)*W/2,(1-p.y)*H/2])
          close(planLocal(f[zone],...uv,height*vertical),[x,y])
          if(!height)close(groundPoint(f,...uv).local,[x,y])
        }
      }
    }
  }
  assert.equal(room.frame().angle,undefined)
})

test('左右转后滚轮仍锚定鼠标，拖拽跟屏幕走，正北复位保留取景',()=>{
  const room=manorCamera()
  room.connect({zone:'yard',x:1540,y:546})
  for(const direction of [-1,1]){
    room.turnPlan(direction,true)
    const mark=room.point(420,560)
    room.zoom(1.4,420,560)
    close(room.point(420,560),mark)
    room.pan(60,-35)
    close(room.point(480,525),mark)
    const center=room.point(W/2,H/2),scale=room.frame().scale
    room.turnPlan(0)
    room.step(1)
    close(room.point(W/2,H/2),center)
    assert.equal(room.frame().scale,scale)
    assert.equal(room.frame().angle,undefined)
  }
})

test('跟随时围绕角色转动，转到背面不会把人移出画面',()=>{
  for(const zone of ['hall','yard']){
    const hero={zone,x:1020,y:674},room=manorCamera()
    room.connect(hero)
    const spot=()=>planPoint(room.frame(),hero.x,hero.y)
    const before=spot()
    for(let i=0;i<8;i++){
      room.turnPlan(1)
      for(const dt of [.025,.06,1]){
        room.step(dt)
        close(spot(),before)
      }
    }
  }
})

test('侧面两人重叠时点到前景人物，换到另一侧再点到自己',()=>{
  const hero={zone:'hall',x:800,y:582,height:220}
  const dad={zone:'hall',x:895,y:582,height:213,visibility:1}
  const room=manorCamera(),field={onSelf:()=>true}
  room.connect(hero)
  const pick=planPicker({player:{person:hero},all:[hero,dad]},room)
  for(const turn of [1,1])room.turnPlan(turn,true)
  const point=()=>planPoint(room.frame(),dad.x,dad.y,dad.height*vertical*.55)
  assert.equal(pick.foreground(...point(),field).npc,dad)
  for(let i=0;i<4;i++)room.turnPlan(1,true)
  assert.equal(pick.foreground(...point(),field).self,true)
})

test('指腹特写跟随手的位移，放大到上限后可以退回全身',()=>{
  const camera=new T.PerspectiveCamera(28,W/H,2,8000)
  const lens=detailOrbit(camera,()=>null),hips=new T.Group()
  lens.track({yaw:0,min:-Math.PI,max:Math.PI})
  lens.cut()
  const mark=new T.Vector3(220,786,100)
  assert.ok(lens.seek('rightHand',v=>v.copy(mark),22,0))
  for(let i=0;i<12;i++){
    mark.x-=.6;mark.y+=1.3
    lens.apply()
    lens.followPose(hips)
    const p=mark.clone().project(camera)
    close([p.x,p.y],[0,0])
  }
  lens.zoom(100,W/2,H/2)
  assert.ok(lens.frame().ratio>80&&lens.frame().ratio<90)
  lens.zoom(.001,W/2,H/2)
  assert.equal(lens.frame().ratio,1)
  assert.equal(lens.frame().region,'full')
})
