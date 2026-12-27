import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {W,H} from '../src/render/lens.js'
import {manorCamera,maxEstateScale} from '../src/render/manor-camera.js'
import {planBodyHit,publishPlanPick} from '../src/render/plan-body-hit.js'
import {planPoint} from '../src/core/plan-angle.js'
import {depth} from '../src/core/country-space.js'
import {yardLevel} from '../src/render/estate-grade.js'
import {planPicker} from '../src/ui/plan-pick.js'
import {onEstate} from '../src/core/property-space.js'

const vertical=Math.sqrt(1-depth*depth)
const close=([x,y],[a,b])=>assert.ok(Math.hypot(a-x,b-y)<1e-6,JSON.stringify({x,y,a,b}))
const resident=zone=>({zone,x:914,y:685,height:224,visibility:1})
function useThree(t){
  const hooks=registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
  t.after(()=>hooks.deregister())
}
function scene(t,zone='hall'){
  const viewer=resident(zone),room=manorCamera()
  room.connect(viewer)
  t.after(()=>publishPlanPick())
  return {viewer,room}
}

for(const zone of ['hall','yard']){
  test(zone+' 日常手部滚近后转向、半途与回正都保持指尖，回家恢复默认',t=>{
    const {viewer,room}=scene(t,zone)
    const initial=room.frame(),finger=[viewer.x-43,viewer.y+8,112*vertical]
    const uv=planPoint(initial,...finger)
    room.zoom(100,...uv)
    assert.equal(room.frame().scale,16)
    close(planPoint(room.frame(),...finger),uv)
    let queries=0
    publishPlanPick((u,v)=>{
      close([u,v],uv)
      queries++
      return {person:viewer,height:112+(zone==='yard'?yardLevel:0)}
    })
    for(const direction of [1,1,1,1,1,1,1,1,-1,0]){
      room.turnPlan(direction)
      for(const dt of [.016,.05,.25,1]){
        room.step(dt)
        close(planPoint(room.frame(),...finger),uv)
      }
    }
    assert.equal(queries,1)
    assert.equal(room.frame().angle,undefined)
    room.zoom(.001,...uv)
    close(planPoint(room.frame(),...finger),uv)
    room.homestead()
    assert.deepEqual(room.frame(),initial)
  })
}

test('近看后走动留住头部或手部，拖动时释放跟随',t=>{
  const {viewer,room}=scene(t)
  for(const lift of [198,95]){
    room.homestead()
    const spot=()=>planPoint(room.frame(),viewer.x,viewer.y,lift*vertical)
    const mark=spot()
    room.zoom(maxEstateScale,...mark)
    viewer.walking=true
    room.step(1/60)
    close(spot(),mark)
    for(let n=0;n<80;n++){
      viewer.y+=1.5
      room.step(1/60)
      assert.ok(spot()[1]>H*.12&&spot()[1]<H*.89)
    }
    room.pan(110,45)
    const still=room.frame()
    viewer.x+=100
    room.step(.2)
    assert.deepEqual(room.frame(),still)
    viewer.walking=false
    room.step(1/60)
  }
})

test('正向和侧向按真实表面选人，指缝透出背景，隔墙和离场不可选',t=>{
  const {viewer,room}=scene(t),other={...viewer,x:viewer.x+50}
  const pick=planPicker({player:{person:viewer},all:[viewer,other],pick:()=>other},room)
  let hit
  publishPlanPick(()=>hit)
  for(let n=0;n<8;n++){
    room.homestead()
    for(let turn=0;turn<n;turn++)room.turnPlan(1,true)
    const hand=planPoint(room.frame(),other.x+71,other.y,96*vertical)
    room.zoom(100,...hand)
    const under=()=>pick(...room.point(...hand))
    hit={person:other,height:96}
    assert.equal(under(),other)
    if(n)assert.equal(pick.foreground(...hand).npc,other)
    other.visibility=.2
    assert.equal(under(),undefined)
    other.visibility=1
    other.absent=true
    assert.equal(under(),undefined)
    other.absent=false
    hit={person:{...other},height:96}
    assert.equal(under(),undefined)
    hit=null
    assert.equal(pick(other.x,other.y-96),undefined)
    hit=undefined
    assert.equal(pick(other.x,other.y),other)
  }
})

test('放大到只能看见自己的手时，点自己和右键菜单仍在指向处',async t=>{
  const {viewer,room}=scene(t)
  let menu
  useThree(t)
  globalThis.document={
    getElementById:id=>id==='game'?{append:node=>{menu=node}}:null,
    createElement:()=>({style:{},dataset:{},append(){},remove(){}})
  }
  t.after(()=>{delete globalThis.document})
  const {fieldIntent}=await import('../src/ui/field-intent.js')
  const life={free:()=>true,work:{valid:()=>false},menu:{showing:()=>false,close(){}}}
  const field=fieldIntent({life:{}},room,{person:viewer},life)
  const hand=[viewer.x+72,viewer.y-7,100*vertical]
  const uv=planPoint(room.frame(),...hand)
  room.zoom(100,...uv)
  publishPlanPick(()=>null)
  assert.equal(field.onSelf(...uv),false)
  publishPlanPick(()=>({person:viewer,height:100}))
  assert.equal(field.onSelf(...uv),true)
  field.context(...uv)
  assert.ok(field.showing())
  const anchor=()=>[parseFloat(menu.style.left)*W/100,parseFloat(menu.style.top)*H/100]
  close(anchor(),uv)
  room.turnPlan(1,true)
  field.refresh(room.frame())
  close(anchor(),uv)
  viewer.active={}
  assert.equal(field.onSelf(...uv),false)
})

test('铁门前滚轮放到 4.91 后转向不丢人，悬停仍用轻量拾取',t=>verifyTurn(t,Math.exp(.00196*585),false))
test('院内正交相机按手面高度绕转，三维射线命中与遮挡同步',t=>verifyTurn(t,100,true))

async function verifyTurn(t,factor,closeRange){
  useThree(t)
  const {projectPlan}=await import('../src/render/estate-plan.js')
  const {planSurface}=await import('../src/render/plan-surface.js')
  const {viewer,room}=scene(t,'yard'),other={...viewer,x:viewer.x+85}
  const pick=planPicker({player:{person:viewer},all:[viewer,other]},room)
  const camera=new T.OrthographicCamera(0,W,0,-H,1,11000)
  const surface=planSurface(),mesh=new T.Mesh(new T.BoxGeometry(3,5,4),new T.MeshStandardMaterial())
  const [x,y]=onEstate('yard',other.x-65,other.y+15)
  mesh.position.set(x,yardLevel+104,(y+vertical*yardLevel)/depth)
  mesh.updateMatrixWorld()
  const draw={opaque:[{object:mesh,material:mesh.material}]}
  const drawFrame=()=>{
    const f=room.frame().hall
    projectPlan(f,camera,{},new T.Vector3(),0,viewer,(W/2-f.x)/f.scale,(H/2-f.y)/f.scale)
    surface({renderLists:{get:()=>draw}},null,camera,f.scale,new Map([[mesh,other]]))
  }
  const uv=planPoint(room.frame(),other.x-65,other.y+15,104*vertical)
  const project=position=>{
    const p=position.clone().project(camera)
    return [(p.x+1)*W/2,(1-p.y)*H/2]
  }
  const under=()=>pick(...room.point(...project(mesh.position)))
  room.zoom(factor,...uv)
  drawFrame()
  const ray=new T.Raycaster()
  ray.setFromCamera({x:2*uv[0]/W-1,y:1-2*uv[1]/H},camera)
  const target=ray.intersectObject(mesh)[0].point
  assert.equal(room.frame().scale===maxEstateScale,closeRange)
  if(closeRange)assert.equal(under(),other)
  else assert.equal(planBodyHit(...uv),undefined,'日常悬停仍用轻量拾取')
  for(let i=0;i<8;i++){
    room.turnPlan(1)
    for(const dt of [.025,.06,1]){
      room.step(dt)
      drawFrame()
      close(project(target),uv)
      if(closeRange)assert.equal(under(),other)
    }
  }
  const cover=mesh.clone()
  cover.position.addScaledVector(camera.getWorldDirection(new T.Vector3()),-10)
  cover.updateMatrixWorld()
  draw.opaque.push({object:cover,material:cover.material})
  drawFrame()
  if(closeRange)assert.equal(under(),undefined)
}
