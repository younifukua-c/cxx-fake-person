import {test} from 'node:test'
import assert from 'node:assert/strict'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {checkpoint,restoreWorld} from '../src/core/checkpoint.js'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {newHousehold} from '../src/core/household.js'
import {moveZone} from '../src/core/grounds.js'
import {bedroomMenu} from '../src/ui/bedroom.js'
import {homeWindows,windowState,setWindow} from '../src/core/home-windows.js'
import {actorScale} from '../src/core/gait.js'
import {feet} from '../src/core/walk-plane.js'
const aliases={'/three/three.module.js':'three','/three/utils/BufferGeometryUtils.js':'three/addons/utils/BufferGeometryUtils.js'}
const hook=registerHooks({resolve:(id,ctx,next)=>next(aliases[id]??id,ctx)})
const {estateCraft,locate}=await import('../src/render/estate-craft.js')
const {house}=await import('../src/render/estate-house.js')
const {facade}=await import('../src/render/estate-facade.js')
const {actorRig}=await import('../src/render/actor-rig.js')
const {handleSocket}=await import('../src/render/house-reach.js')
const {advanceWindows}=await import('../src/render/window-motion.js')
hook.deregister()

test('窗扇与窗帘独立保存，手忙或中断不重复执行',()=>{
  const w=newHousehold(34,true),s=estate(w)
  initLife(s,w)
  const p=w.player.person,id='familyWindow'
  const menu=bedroomMenu(s,w,{save(){},stowCamera:()=>true},w.player.go)
  moveZone(w.player,'hall',homeWindows[id].at,0)
  p.cupId='cup1'
  assert.ok(menu.options(id).every(opt=>opt.blocked))
  delete p.cupId
  assert.ok(menu.choose(id,'closeSash'))
  for(let i=0;i<120&&!p.active;i++)w.tick(1/60)
  assert.equal(p.active?.fixture,id)
  w.player.stop()
  for(let i=0;i<120;i++)w.tick(1/60)
  assert.ok(windowState(s.life,id).sash)
  assert.equal(setWindow(s.life,'unknown','curtain',false),false)
  assert.ok(setWindow(s.life,id,'curtain',false))
  assert.ok(setWindow(s.life,'storeWindow','sash',false))
  const save=JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))
  restoreWorld(save)
  const life=save.estate.life
  assert.deepEqual(windowState(life,id),{sash:true,curtain:false})
  assert.deepEqual(windowState(life,'storeWindow'),{sash:false,curtain:true})
  assert.deepEqual(windowState(life,'twinWindow'),{sash:true,curtain:true})
})

test('正篇九扇窗的窗体与帘跟随近身操作，手始终跟随拉绳',t=>{
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  t.after(()=>{delete globalThis.document})
  const ctx=new Proxy({createImageData:(x,y)=>({data:new Uint8Array(x*y*4)}),getImageData:(a,b,x,y)=>({data:new Uint8Array(x*y*4)})},{get:(o,k)=>k in o?o[k]:(...args)=>ctx})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  const scene=new T.Scene(),a=estateCraft(scene)
  house(a);facade(a)
  a.flush();scene.updateMatrixWorld(true)
  assert.equal(Object.keys(homeWindows).length,9)
  const w=newHousehold(34,true),p=w.player.person,life={}
  const menu=bedroomMenu({life},w,{save(){},stowCamera:()=>true},w.player.go)
  const node=new T.Group(),rig=actorRig(node,p.profile.appearance.model)
  let time=0
  for(const {id,at} of Object.values(homeWindows)){
   for(const part of ['Sash','Curtain'])for(const verb of ['close','open']){
     const key=verb+part
     moveZone(w.player,'hall',at,0)
     const grip=scene.getObjectByName(id+' '+part.toLowerCase()+' pull')
     let max=0,samples=0
     locate(node,p.x,feet(p))
     assert.ok(menu.choose(id,key))
     for(let i=0;i<240;i++){
       w.tick(1/60)
       advanceWindows(a,time+=1/60,life,[p])
       node.scale.setScalar(1)
       rig.update(p,1/60)
       node.scale.setScalar(actorScale(p))
       rig.root.updateWorldMatrix(true,true)
       if(p.active?.started&&p.phase/p.active.duration>=.27&&p.phase/p.active.duration<=.90){
          samples++
          max=Math.max(max,handleSocket(rig.limbs[0].hand).distanceTo(grip.getWorldPosition(new T.Vector3())))
       }
       if(!p.active&&i>12)break
     }
     const open=verb==='open',property=part.toLowerCase()
     const lower=scene.getObjectByName(id+' lower sash')
     assert.equal(windowState(life,id)[property],open)
     assert.equal(lower.parent.userData[property],Number(open))
     if(property==='sash')assert.equal(lower.position.y,open?lower.userData.travel:0)
     assert.ok(samples>15&&max<1,id+' '+key+' '+samples+' '+max)
   }
  }
})
