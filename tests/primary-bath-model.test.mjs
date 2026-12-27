import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {primaryFixtures,primaryLanding} from '../src/core/wash-layout.js'
import {primaryPassage,inPrimaryBath} from '../src/core/primary-bath.js'
import {depth} from '../src/core/country-space.js'
import {feet} from '../src/core/walk-plane.js'
import {target} from '../src/core/room.js'
import {takeHomeItem} from '../src/core/home-gear.js'
import {areas} from '../src/core/grounds.js'
import {W,H} from '../src/render/lens.js'

const aliases={
  '/three/three.module.js':'three',
  '/three/utils/BufferGeometryUtils.js':'three/addons/utils/BufferGeometryUtils.js'
}
async function room(t){
  const hook=registerHooks({resolve:(key,context,next)=>next(aliases[key]??key,context)})
  t.after(()=>hook.deregister())
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const old=globalThis.document
  const context={createRadialGradient:()=>({addColorStop(){}}),fillRect(){}}
  globalThis.document={createElement:()=>({getContext:()=>context})}
  t.after(()=>{if(!old)delete globalThis.document;else globalThis.document=old})
  const {estateCraft}=await import('../src/render/estate-craft.js')
  const {kitchenAndBath}=await import('../src/render/estate-kitchen.js')
  const {primaryBathroomShell}=await import('../src/render/estate-rooms.js')
  const {batchFittings}=await import('../src/render/estate-batches.js')
  const scene=new T.Scene(),a=estateCraft(scene),update=kitchenAndBath(a)
  a.surfaces.plaster=a.surfaces.matte
  const doors=primaryBathroomShell(a)
  a.flush()
  batchFittings(scene)
  scene.updateMatrixWorld(true)
  return {get:name=>scene.getObjectByName(name),update,doors,a}
}

test('主卫洗手台上方有独立镜灯，走到主卫内侧拨动墙面开关，不影响公卫',async t=>{
  const {a,get}=await room(t)
  const {estateLamps}=await import('../src/render/estate-weather.js')
  const lamps=estateLamps(a),s={life:{plan:{},switches:{}}}
  const id='mirror:family'
  lamps.prepare(s,[],.9)
  const mirror=get('Family mirror'),base=get('Family mirror light')
  assert.equal(mirror.parent,get('Family washstand'))
  assert.equal(base.parent,mirror)
  const tube=base.children.find(o=>o.geometry?.type==='CapsuleGeometry')
  const plate=get('Switch '+id),lamp=s.fixtures.find(f=>f.id===id)
  assert.ok(plate&&lamp&&areas.hall.walkable(lamp.stand))
  const [x,y]=lamp.stand,p={zone:'hall',x,y}
  assert.ok(inPrimaryBath(x,feet(p)))
  const {eyeTarget}=await import('../src/render/eye-target.js')
  const camera=new T.PerspectiveCamera(65,W/H,1,7200),eyes=eyeTarget(camera)
  a.scene.updateMatrixWorld(true)
  const opaque=[]
  a.scene.traverseVisible(object=>{
    if(object.isMesh)opaque.push({object,material:object.material})
  })
  eyes.attach(a.scene,{renderLists:{get:()=>({opaque})}},[])
  function aim([u,v],item,z){
    camera.position.set(u,209,feet({x:u,y:v,zone:'hall'})/depth)
    camera.lookAt(item.localToWorld(new T.Vector3(0,0,z)))
    camera.updateMatrixWorld(true)
    return eyes.hit(W/2,H/2)
  }
  const basin=primaryFixtures.familyBasin.at
  assert.equal(aim(lamp.stand,plate,5).lightId,id)
  assert.ok(aim(basin,mirror,12).names.includes('Family mirror'))
  assert.equal(aim(basin,tube,0).lightId,id)
  assert.equal(tube.material.emissiveIntensity,0)
  for(const on of [true,false]){
    assert.ok(takeHomeItem(s,p,lamp))
    lamps.prepare(s,[],.9)
    assert.equal(lamp.on,on)
    assert.equal(tube.material.emissiveIntensity>0,on)
    assert.equal(s.fixtures.find(f=>f.washroom).on,false)
  }
})

function bounds(o){
  o.updateWorldMatrix(true,true)
  const box=new T.Box3()
  o.traverseVisible(c=>{if(c.isMesh&&!c.material.transparent)box.expandByObject(c,true)})
  return box
}

test('主卫墙地及独立洁具实体，瓶身与点击投影重合，两间浴缸水流独立',async t=>{
  const {get,update}=await room(t)
  const tub=get('En suite bathtub'),wc=get('En suite toilet'),basin=get('Family washstand')
  for(const name of ['En suite tile','En suite basin wall','En suite tub wall','En suite front'])
    assert.ok(!bounds(get(name)).isEmpty(),name)
  assert.ok(bounds(wc).max.x<bounds(basin).min.x)
  assert.ok(bounds(wc).max.z<bounds(tub).min.z)
  assert.ok(bounds(tub).max.x<bounds(basin).min.x)
  for(const [name,id] of [['Shampoo','primaryShampoo'],['Body wash','primaryGel']]){
    const {x,y,z}=tub.getObjectByName(name).localToWorld(new T.Vector3(0,11,0))
    const v=z*depth-y*Math.sqrt(1-depth*depth)
    assert.equal(target(x,v)[0],id)
    const [,,u,w]=primaryFixtures[id].icon
    assert.ok(Math.hypot(x-u,v-w)<.01)
  }
  const bath={plan:{primary:{mode:'full',started:100,until:200}},bodyMinute:119}
  update(false,null,[],null,bath)
  const water=tub.getObjectByName('Bath water')
  assert.ok(water.visible&&tub.getObjectByName('Water stream').visible)
  assert.ok(!get('Bathtub').getObjectByName('Bath water').visible)
  const before=water.position.y
  bath.bodyMinute=134
  update(false,null,[],null,bath)
  assert.ok(water.position.y>before)
  update(false,null,[{zone:'hall',active:{washing:'familyBasin',started:true}}],null,{plan:{}})
  assert.ok(!water.visible&&basin.getObjectByName('Water stream').visible)
  assert.ok(!get('Washstand').getObjectByName('Water stream').visible)
})

test('主卫双向推拉门逐帧让行，等候不打开，离开后关门，室外保留外墙',async t=>{
  const {get,doors}=await room(t)
  const d=primaryPassage,base=get(d.name)
  const left=base.getObjectByName('Left pocket door'),right=base.getObjectByName('Right pocket door')
  const gap=()=>right.position.x-left.position.x-d.width/2
  const p={zone:'hall',id:'zhou',walking:true,goal:primaryLanding(true)}
  let time=0
  const frame=occupied=>doors(time+=1/60,[p],occupied)
  ;[p.x,p.y]=primaryLanding(false)
  for(let i=0;i<60;i++)frame({id:'mom'})
  assert.equal(gap(),0)
  assert.ok(!get('En suite front').visible)
  for(const into of [true,false]){
    const start=primaryLanding(!into)
    p.walking=true
    p.goal=primaryLanding(into)
    for(let i=0;i<=72;i++){
      ;[p.x,p.y]=start.map((v,j)=>v+(p.goal[j]-v)*i/72)
      frame()
      const [,out]=d.local(p.x,feet(p))
      if(Math.abs(out)<46)assert.ok(gap()>=d.width)
    }
    p.walking=false
    for(let i=0;i<70;i++)frame()
    assert.equal(gap(),0)
  }
  p.zone='yard'
  frame()
  assert.ok(get('En suite front').visible)
})
