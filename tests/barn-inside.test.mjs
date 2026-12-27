import assert from 'node:assert/strict'
import {test} from 'node:test'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {atBarn,hayBarn} from '../src/core/estate-layout.js'
import {barnStops,barnHit,barnLocal,barnCut,barnPoint,hayloft,inBarn} from '../src/core/barn-space.js'
import {sites,yard} from '../src/core/grounds.js'

test('所有地面站位由原院内入口可达，侧墙、货物和阁层挡住平地直走',()=>{
  const outside=sites.barn.at
  assert.deepEqual(outside,atBarn(0,114))
  assert.ok(!inBarn(...outside)&&!barnCut(...outside))
  assert.ok(barnCut(...atBarn(0,23))&&!inBarn(...atBarn(0,23)))
  for(const [key,stop] of Object.entries(barnStops)){
    const [u,z]=barnLocal(...stop.at)
    assert.ok(Math.abs(u-Math.round(u))<1e-6&&Math.abs(z-Math.round(z))<1e-6,key)
    assert.ok(inBarn(...stop.at))
    if(key!=='entry')assert.equal(barnHit(...stop.iconAt),key)
    if(key==='loft'){
      assert.equal(stop.height,hayloft.height)
      assert.ok(!yard.walkable(stop.at))
      continue
    }
    assert.ok(yard.walkable(stop.at),key)
    const route=yard.route(outside,stop.at)
    assert.deepEqual(route.at(-1),stop.at,key)
    let previous=outside
    for(const target of route){
      assert.ok(yard.clear(previous,target),key)
      previous=target
    }
  }
  for(const [u,z] of [[-292,-392],[292,-354],[0,-646],[415,-324],[-415,-404],[312,-556]])
    assert.ok(!yard.walkable(atBarn(u,z)))
  assert.ok(!yard.clear(atBarn(526,-152),barnStops.entry.at))
  const detour=yard.route(atBarn(526,-152),barnStops.entry.at)
  assert.ok(detour.some(p=>barnLocal(...p)[1]>45))
  assert.deepEqual(detour.at(-1),barnStops.entry.at)
  assert.equal(barnHit(...barnPoint(0,hayloft.edge,hayloft.height)),'ladder')
  assert.equal(barnHit(...barnPoint(0,hayloft.ladder,0)),'ladder')
  assert.equal(barnHit(...sites.barn.at),null)
})

test('同一谷仓批处理后保留屋面、开合双门和库存物件，穿过门槛前后剖开再还原',async t=>{
  const modules={'/three/three.module.js':'three','/three/utils/BufferGeometryUtils.js':'three/addons/utils/BufferGeometryUtils.js'}
  const hook=registerHooks({resolve:(id,ctx,next)=>next(modules[id]??id,ctx)})
  t.after(()=>hook.deregister())
  const {buildBarn}=await import('../src/render/estate-barn.js')
  const {estateCraft}=await import('../src/render/estate-craft.js')
  const {axeModel}=await import('../src/render/estate-woodlot.js')
  const {batchFittings}=await import('../src/render/estate-batches.js')
  const world=new T.Group()
  // Only texture reads and the contact decal need browser APIs. Keep the
  // real construction, material registration, instancing and batch pass.
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const context={createRadialGradient:()=>({addColorStop(){}}),fillRect(){}}
  globalThis.document={createElement:()=>({getContext:()=>context})}
  t.after(()=>{delete globalThis.document})
  const a=estateCraft(world)
  a.surfaces.paintedSiding=a.surfaces.wood.clone()
  a.surfaces.straw=a.surfaces.earth.clone()
  const beams=[]
  const beam=a.beam
  a.beam=(...args)=>{beams.push(args);return beam(...args)}
  const apply=buildBarn(a,world)
  const steel=a.surfaces.axeSteel
  assert.equal(steel.roughness,.44)
  axeModel(a,world)
  assert.equal(a.surfaces.axeSteel,steel)
  a.flush()
  batchFittings(world)
  const obj=id=>world.getObjectByName(id)
  for(const key of ['Barn cutaway','East sliding door','Loft','Cracked grain','Racked axe','Tied parcel']){
    const bounds=new T.Box3().setFromObject(obj(key))
    assert.ok(!bounds.isEmpty()&&Number.isFinite(bounds.max.y),key)
  }
  assert.ok(Math.abs(new T.Box3().setFromObject(obj('Loft ladder')).max.y-(hayloft.height+80))<2)
  const at=z=>{const [x,y]=atBarn(0,z);return {zone:'yard',x,y}}
  const leaf=obj('East sliding door')
  const section=obj('East sliding sill')
  apply(at(114),0)
  assert.ok(obj('Barn cutaway').visible&&leaf.visible)
  assert.ok(!obj('Threshing floor').visible)
  const closed=leaf.position.x
  assert.ok(closed<=-hayBarn.opening/2)
  apply(at(114),.5)
  const roll=obj('Winter hay roll')
  assert.ok(roll.visible&&!roll.getObjectByName('Loose hay fibres'))
  assert.equal(leaf.position.x,closed/2)
  assert.ok(obj('Threshing floor').visible)
  apply(at(-105),1,0,{hay:2,loftHay:1,grain:3,wood:true,parcel:true,fieldaxe:false})
  assert.ok(!obj('Barn cutaway').visible&&!leaf.visible)
  assert.ok(section.visible&&obj('Barn section edge').visible)
  assert.ok(leaf.position.x===0&&section.position.x===0)
  assert.ok(obj('Tied parcel').visible&&!obj('Racked axe').visible)
  assert.ok(obj('Hay allowance 1').visible&&!obj('Hay allowance 2').visible)
  assert.ok(obj('Loft hay 0').visible&&!obj('Loft hay 1').visible)
  const level=obj('Cracked grain').position.y
  const wisps=roll.getObjectByName('Loose hay fibres')
  assert.ok(wisps.isInstancedMesh&&wisps.visible)
  const core=roll.children.find(m=>m.material?.vertexColors)
  core.geometry.computeBoundingBox()
  assert.equal(core.geometry.boundingBox.min.y+roll.position.y,7)
  apply(at(-105),1,0,{hay:1},true)
  assert.ok(roll.visible&&obj('Barn cutaway').visible&&!obj('Barn section edge').visible)
  assert.equal(wisps,roll.getObjectByName('Loose hay fibres'))
  apply(at(-808),0,365,{hay:0,loftHay:3,grain:1,wood:false,parcel:false,fieldaxe:true})
  assert.ok(!obj('Barn cutaway').visible&&!obj('Tied parcel').visible)
  assert.equal(section.position.x,closed)
  assert.ok(obj('Cracked grain').position.y<level)
  assert.ok(obj('Racked axe').visible&&!obj('Split kindling').visible)
  assert.ok(!obj('Hay allowance 0').visible)
  assert.ok(!roll.visible)
  assert.ok(obj('Loft hay 2').visible&&!obj('Loft hay 3').visible)
  const rungs=beams.filter(([p,,,x])=>p===obj('Loft ladder')&&x===0)
  assert.equal(rungs.length,14)
  assert.equal(rungs.at(-1)[4],hayloft.height-6)
  apply(at(120),0)
  assert.ok(obj('Barn cutaway').visible&&leaf.visible&&!section.visible)
  assert.ok(!obj('Threshing floor').visible)
})
