import test from 'node:test'
import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
import {manorCamera,maxEstateScale} from '../src/render/manor-camera.js'
import {W,H} from '../src/render/lens.js'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'

const points=[[.5,.5],[.08,.12],[.92,.12],[.08,.88],[.92,.88]]
const locations=[['hall',1020,674],['yard',1590,1030],['yard',-640,980]]

test('有留黑的画布中滚轮放大，原位点击仍走到指向的地面',async t=>{
  const mark={style:{},animate(){}}
  globalThis.document={querySelector:()=>mark,addEventListener(){}}
  globalThis.window={addEventListener(){}}
  t.after(()=>{delete globalThis.document;delete globalThis.window})
  const aliases={'/three/three.module.js':'three','/three/utils/BufferGeometryUtils.js':'three/addons/utils/BufferGeometryUtils.js'}
  const hooks=registerHooks({resolve:(id,ctx,next)=>next(aliases[id]??id,ctx)})
  t.after(()=>hooks.deregister())
  const {bindInput}=await import('../src/ui/input.js')
  const {roomPointer}=await import('../src/ui/room-pointer.js')
  const world=newHousehold(0),run=estate(world),player=world.player.person
  initLife(run,world)
  const lens=manorCamera()
  lens.connect(player)
  const pointer=roomPointer(world,run,lens,{
    visit:{focus:{view:'room'},orbiting:()=>false,showActions(){}},
    orbit:{},panels:{},props:{cancel(){}}
  })
  const box={left:83,top:26,width:1200,height:675}
  const stage={style:{},getBoundingClientRect:()=>box,setPointerCapture(){}}
  bindInput(stage,{active:()=>lens,paused:()=>false,moveCamera(){},hover:()=>'',point:pointer.point})
  const {x,y,scale}=lens.frame()
  const cursor={clientX:box.left+(x+910*scale)*box.width/W,
    clientY:box.top+(y+680*scale)*box.height/H,button:0,pointerId:1}
  stage.onwheel({...cursor,deltaY:-250,deltaMode:0,preventDefault(){}})
  assert.ok(lens.frame().scale>scale)
  for(let step=0;step<5;step++)
    stage.onwheel({...cursor,deltaY:-250,deltaMode:0,preventDefault(){}})
  assert.equal(lens.frame().scale,maxEstateScale)
  stage.onpointerdown(cursor)
  stage.onpointerup(cursor)
  assert.ok(player.walking)
  for(let i=0;i<360&&player.walking;i++){
    world.tick(1/60)
    lens.step(1/60)
  }
  assert.ok(!player.walking&&Math.hypot(player.x-910,player.y-680)<1)
})

for(const [zone,x,y] of locations){
  test(`斜俯视 ${zone} (${x},${y}) 的原机位、画面四角和中心滚轮锚点`,()=>{
    const lens=manorCamera()
    const hero={zone,x,y,height:225,walking:false}
    lens.connect(hero)
    const daily=lens.frame()
    assert.equal(daily.scale,1.56)
    assert.ok(Math.abs(daily.x+x*daily.scale-W*(zone==='hall'?.52:.5))<1e-7)
    assert.ok(Math.abs(daily.y+(y-72)*daily.scale-H*(zone==='hall'?.59:.54))<1e-7)
    for(const [px,py] of points){
      const u=px*W,v=py*H
      lens.pan(-92,47)
      const [a,b]=lens.point(u,v)
      for(const [factor,k] of [[1.5,2.34],[5/2.34,5],[8,maxEstateScale],[2,maxEstateScale],[.68,10.88],[.01,1.56]]){
        lens.zoom(factor,u,v)
        lens.step(1/30)
        const frame=lens.frame()
        assert.ok(Math.abs(frame.scale-k)<1e-7)
        assert.ok(Math.hypot(frame.x+a*k-u,frame.y+b*k-v)<1e-7)
        const [s,t]=lens.point(u,v)
        assert.ok(Math.hypot(a-s,b-t)<1e-7)
      }
      lens.homestead()
      assert.deepEqual(lens.frame(),daily)
    }
  })
}
