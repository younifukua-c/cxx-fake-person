import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {newHousehold} from '../src/core/household.js'
import {estate,advance,dawn,decision} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {checkpoint,restoreWorld} from '../src/core/checkpoint.js'
import {climate,lightFire,surface} from '../src/core/temperature.js'
import {prepare} from '../src/core/weather.js'
import {moveZone} from '../src/core/grounds.js'
import {stops} from '../src/core/room.js'
import {msg} from '../src/languages.js'

const props={box:{},soup:{},cancel(){}}
const snapshot=(s,w)=>JSON.parse(JSON.stringify(checkpoint(s,w,props,{coals:!s.life.fire})))
function home(){
  const w=newHousehold(53),s=estate(w)
  initLife(s,w)
  decision(s,'refuse')
  return {s,w}
}

test('the hearth burns one deposited log, preserves a banked log and never auto-refills',()=>{
  const {s}=home()
  s.stock.wood=2
  const cold=climate(s)
  assert.ok(lightFire(s,true))
  assert.equal(climate(s).hall,cold.hall+4)
  advance(s,60)
  assert.ok(lightFire(s,true))
  assert.equal(s.stock.wood,1)
  advance(s,60)
  assert.ok(lightFire(s,false))
  const banked=structuredClone(s.life.hearth)
  advance(s,90)
  assert.ok(lightFire(s,false))
  assert.deepEqual(s.life.hearth,banked)
  assert.ok(surface(s,'stove')<40)
  assert.ok(lightFire(s,true))
  advance(s,359)
  assert.equal(s.life.fire,true)
  advance(s,1)
  assert.equal(s.life.fire,false)
  assert.equal(s.stock.wood,1)
  assert.ok(surface(s,'stove')>140)
  advance(s,100)
  assert.ok(surface(s,'stove')<40)
  assert.ok(lightFire(s,true))
  assert.equal(s.stock.wood,0)
})

test('burnout across a time skip keeps the same masonry and meal temperatures as short steps',()=>{
  const {s}=home()
  lightFire(s,true)
  advance(s,465)
  s.life.plan.meals=[{began:s.minute,ready:s.minute,heat:{time:s.minute,value:87},minutes:30}]
  const step=structuredClone(s)
  advance(s,80)
  for(let n=0;n<80;n++)advance(step,1)
  assert.equal(s.life.fire,false)
  assert.deepEqual(s.life.hearth,step.life.hearth)
  assert.deepEqual(s.life.plan.meals,step.life.plan.meals)
  assert.equal(surface(s,'stove'),surface(step,'stove'))
  assert.ok(surface(s,'stove')<50)
})

test('dawn and loading a lit or banked hearth preserve elapsed minutes and do not re-charge',()=>{
  const {s,w}=home()
  advance(s,22*60-s.minute)
  assert.ok(lightFire(s,true))
  const wood=s.stock.wood
  const lit=snapshot(s,w)
  assert.equal(lit.flags.coals,true)
  restoreWorld(lit)
  const run=lit.estate
  dawn(run)
  assert.equal(run.life.fire,true)
  assert.equal(run.stock.wood,wood)
  advance(run,360-run.minute)
  assert.equal(run.life.fire,false)
  assert.ok(lightFire(run,true))
  advance(run,180)
  assert.ok(lightFire(run,false))
  const held=snapshot(run,w)
  assert.equal(held.flags.coals,false)
  restoreWorld(held)
  dawn(held.estate)
  assert.ok(lightFire(held.estate,true))
  assert.equal(held.estate.stock.wood,wood-1)
  advance(held.estate,300)
  assert.equal(held.estate.life.fire,false)
})

test('legacy coals migrate once, a stale flag cannot override an explicit switch or a spent log',()=>{
  const {s,w}=home()
  const old=snapshot(s,w)
  old.flags.coals=true
  delete old.estate.life.fire
  restoreWorld(old)
  assert.ok(old.estate.life.fire)
  assert.equal(old.estate.stock.wood,s.stock.wood)
  lightFire(old.estate,false)
  restoreWorld(old)
  assert.equal(old.estate.life.fire,false)
  const prior=snapshot(s,w)
  prior.estate.life.fire=true
  prior.estate.life.hearth={start:20,at:s.minute}
  advance(prior.estate,600)
  restoreWorld(prior)
  assert.equal(prior.estate.life.fire,false)
  assert.equal(prior.estate.stock.wood,s.stock.wood)
  assert.ok(surface(prior.estate,'stove')<30)
  lightFire(s,true)
  dawn(s)
  assert.equal(s.life.fire,false)
  assert.ok(surface(s,'stove')<30)
})

test('frost preparation pays for the night, not a phantom fire or permanent daytime heat',()=>{
  const {s}=home()
  s.weather={id:'frost',prepared:false}
  const cold=climate(s).hall
  assert.ok(prepare(s))
  assert.equal(climate(s).hall,cold)
  assert.ok(lightFire(s,true))
  assert.equal(climate(s).hall,cold+4)
  assert.ok(lightFire(s,false))
  assert.equal(climate(s).hall,cold)
  assert.equal(dawn(s).weather.prepared,true)
})

test('room arrival follows the real switch, shows missing wood and cannot re-ignite a log that expired en route',async t=>{
  const prior=globalThis.document
  globalThis.document=new EventTarget()
  t.after(()=>{if(prior===undefined)delete globalThis.document;else globalThis.document=prior})
  const {roomObjects}=await import('../src/ui/room-objects.js')
  const {s,w}=home()
  moveZone(w.player,'hall',stops.stove,0)
  let hint='',changes=0
  const life={free:()=>true,gatePending:()=>false}
  const visit={focus:{view:'room'},showActions(){},dialogue:{}}
  const panels={hidePanel(){},note:(title,body)=>{hint=body}}
  const camp={changed(){changes++}}
  const items=roomObjects(w,s,props,{coals:true},{life,visit,panels,camp})
  function use(minutes=0){
    items.walkTo('stove')
    advance(s,minutes)
    for(let n=0;n<80;n++)w.tick(.05)
  }
  s.stock.wood=0
  use()
  assert.equal(hint,msg('yard.noWood'))
  assert.ok(!s.life.fire)
  assert.equal(changes,0)
  s.stock.wood=2
  use()
  assert.equal(s.stock.wood,1)
  assert.ok(s.life.fire)
  use(480)
  assert.equal(s.stock.wood,1)
  assert.equal(s.life.fire,false)
})

test('burn animation hides the flame fronts, sparks and hot coals without hiding the ironwork',async t=>{
  const hook=registerHooks({resolve:(key,context,next)=>next(key==='/three/three.module.js'?'three':key,context)})
  t.after(()=>hook.deregister())
  const prior=globalThis.document
  const pixels=n=>({data:new Uint8ClampedArray(4*n*n)})
  const ctx=new Proxy({createImageData:pixels,getImageData:(x,y,n)=>pixels(n)},{get:(o,k)=>o[k]??(()=>{})})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  t.after(()=>{if(prior===undefined)delete globalThis.document;else globalThis.document=prior})
  const {hearthFire}=await import('../src/render/hearth-fire.js')
  const root=new T.Group()
  function part(parent,kind){
    const mesh=new T.Group()
    mesh.name=kind
    parent.add(mesh)
  }
  const tick=hearthFire({surfaces:{bark:new T.MeshStandardMaterial()},shade(){},
    piece:(parent,g,kind)=>part(parent,kind),beam:part,rod:part,oval:part},root)
  for(const lit of [false,true,false]){
    tick(1,lit)
    const visible=[]
    root.traverseVisible(o=>visible.push(o.name))
    assert.equal(visible.filter(x=>x==='birchFlame').length,lit?3:0)
    assert.equal(visible.includes('bulb'),lit)
    assert.ok(visible.includes('iron')&&visible.includes('bark'))
  }
})
