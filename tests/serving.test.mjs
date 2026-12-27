import test from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate,advance} from '../src/core/estate.js'
import {advanceLife,initLife,takeMeal,tableSeat} from '../src/core/daily-life.js'
import {checkpoint,restoreWorld} from '../src/core/checkpoint.js'
import {kitchenHeat} from '../src/core/temperature.js'
import {availableGear} from '../src/core/hot-dishes.js'
import {feet} from '../src/core/walk-plane.js'
import {actorScale,depth} from '../src/core/gait.js'
import {furniture} from '../src/core/furniture.js'
import {servingPoint} from '../src/render/dining-layout.js'
import {registerHooks} from 'node:module'
import * as T from 'three'

const aliases={'/three/three.module.js':'three','/three/utils/BufferGeometryUtils.js':'three/addons/utils/BufferGeometryUtils.js'}
const hook=registerHooks({resolve:(key,ctx,next)=>next(aliases[key]??key,ctx)})
const {actorRig}=await import('../src/render/actor-rig.js')
const {sleeves}=await import('../src/render/miniature-costume.js')
const {kitchenTools}=await import('../src/render/miniature-kitchen.js')
const {form}=await import('../src/render/sculpt.js')
const v=(...xyz)=>new T.Vector3(...xyz)
const landing=v(...servingPoint(furniture.dining.origin))
const variant=new Map()
const loadTexture=T.TextureLoader.prototype.load

test.before(async()=>{
  // The scene uses real geometry, bone transforms and batching. Only the
  // image/texture uploads are replaced for a GPU-free Node run.
  const context={createImageData:(x,y)=>({data:new Uint8Array(x*y*4)}),putImageData(){}}
  globalThis.document={createElement:()=>({getContext:()=>context})}
  T.TextureLoader.prototype.load=()=>new T.Texture()
  const {kitchenTextiles}=await import('../src/render/kitchen-textiles.js')
  const {buildInterior}=await import('../src/render/interior-models.js')
  const {batchFurniture}=await import('../src/render/estate-batches.js')
  const table=buildInterior(furniture).find(p=>p.meal)
  batchFurniture([table])
  const [x,y]=furniture.dining.origin
  table.root.position.set(x,0,y/depth)
  assert.ok(table.meal.getWorldPosition(v()).distanceTo(landing)<.001)
  assert.ok(table.meal.children.some(group=>group.children.length>0))
  variant.set('mom',cook('mom',kitchenTextiles))
})
test.after(()=>{hook.deregister();T.TextureLoader.prototype.load=loadTexture;delete globalThis.document})

function cook(model,kitchenTextiles){
  const rig=actorRig(new T.Group(),model)
  const material=new T.MeshStandardMaterial()
  material.userData.dailyTailoring=true
  const outfit={cut:(parent,key,rows,sign,fold)=>form(parent,material,rows,fold)}
  const hands=rig.limbs.map(limb=>{
    const parts=sleeves(limb,rig.model,outfit)
    limb.thumb=parts.thumb
    return parts
  })
  const tools=kitchenTools(rig,hands)
  const wear=kitchenTextiles(rig,hands)
  return {rig,step(p,dt){
    tools.prepare()
    rig.update(p,dt)
    tools.fit()
    wear(p)
    rig.root.updateWorldMatrix(true,true)
  }}
}

function start(seed){
  const w=newHousehold(seed),s=estate(w)
  initLife(s,w)
  return {s,w}
}
function reload({s,w}){
  const snap=JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))
  return {s:snap.estate,w:restoreWorld(snap)}
}
function tick({s,w},dt){
  advance(s,dt/18)
  advanceLife(s,w,dt)
  w.tick(dt)
}
function checkGrip(p,dt){
  const actor=variant.get(p.id),{bowl,limbs}=actor.rig
  actor.step(p,dt)
  assert.equal(bowl.visible,true)
  assert.equal(bowl.getObjectByName('Bowl contents').visible,true)
  const scale=actorScale(p)
  const normal=v(0,1,0).transformDirection(bowl.matrixWorld)
  assert.ok(normal.y>.9999,'soup tilted')
  for(const {hand,sign} of limbs){
    const error=hand.getWorldPosition(v()).distanceTo(bowl.localToWorld(v(sign*87,-10,-43)))*scale
    assert.ok(error<1,'wrist drift '+error+' during '+p.serving+' '+p.serveProgress)
  }
  return bowl.getWorldPosition(v()).multiplyScalar(scale).add(v(p.x,0,feet(p)/depth))
}

test('a player in the serving spot gets one request, then the same bowl lands once the way clears',()=>{
  const game=start(0),{s,w}=game
  w.player.go([972,316])
  for(let i=0;i<600;i++)tick(game,.1)
  const m=s.life.supper
  assert.equal(m.ready,undefined)
  checkGrip(w.people.mom.person,.1)
  assert.equal(s.life.cues.filter(e=>e.text.includes('借过一下')).length,1)
  const copy=reload(game)
  copy.w.player.go([815,230])
  for(let i=0;i<350;i++)tick(copy,.1)
  assert.ok(kitchenHeat(copy.s,copy.w.all).served)
  assert.equal(copy.s.life.cues.filter(e=>e.text.includes('借过一下')).length,1)
})

for(const [seed,dt] of [[0,1/30],[7,1/24],[23,.1]]){
  test('opening kitchen '+seed+' carries one full dish through braking, reload and collection',()=>{
    let game=start(seed),previous='',onTable=0,carry=0,turn=0,last,wasLoaded=false,clearing=false
    const before=game.s.stock.food,phases=[]
    for(let i=0;i<130/dt;i++){
      tick(game,dt)
      const {s,w}=game,p=w.people.mom.person,m=s.life.supper
      const heat=kitchenHeat(s,w.all)
      if(p.serving&&p.serving!==previous)phases.push(p.serving)
      previous=p.serving
      if(m?.lift&&m.ready==null){
        assert.equal(heat.served,false)
        assert.ok(heat.portions[p.id]>0&&p.heatGear)
        last=checkGrip(p,dt)
        if(p.walking)carry++
        else if(!p.serveProgress)turn++
        if(!wasLoaded&&carry>5){
          game=reload(game)
          wasLoaded=true
        }
      }
      if(m?.ready!=null&&m.collected==null){
        if(!onTable)assert.ok(last.distanceTo(landing)<.8,'table discontinuity '+last.distanceTo(landing))
        assert.ok(heat.served&&heat.table>0)
        const actor=variant.get(p.id)
        actor.step(p,dt)
        assert.equal(actor.rig.bowl.visible,false,'second dish')
        onTable++
        if(onTable===Math.ceil(7/dt))game=reload(game)
        if(onTable===Math.ceil(40/dt)){
          assert.equal(s.stock.food,before)
          assert.equal(availableGear(w).length,3)
          const hero=w.player.person
          assert.ok(w.player.takeSeat(tableSeat(s,hero),()=>{
            assert.ok(takeMeal(s,w,hero,m))
            assert.equal(takeMeal(s,w,hero,m),false)
            w.player.perform('eat',14,null,hero.seat)
          }))
        }
      }
      if(m?.collected!=null){
        assert.equal(heat.served,false)
        if(p.serving==='collect'||p.serving==='sink'){
          const actor=variant.get(p.id)
          actor.step(p,dt)
          assert.ok(actor.rig.bowl.visible)
          assert.equal(actor.rig.bowl.getObjectByName('Bowl contents').visible,false)
          if(p.serving==='sink'&&!clearing){game=reload(game);clearing=true}
        }
      }
      if(m?.done)break
    }
    assert.ok(carry&&turn&&wasLoaded&&clearing)
    assert.deepEqual(phases,['rack','pot','table','return','collect','sink'])
    const {s,w}=game
    assert.deepEqual(s.life.supper.ate,['zhou'])
    assert.equal(s.stock.food,before-1)
    assert.ok(s.life.supper.cleaned&&s.life.supper.done)
    assert.equal(availableGear(w).length,3)
    assert.ok(!w.people.mom.person.reserved)
  })
}
