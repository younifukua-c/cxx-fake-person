import assert from 'node:assert/strict'
import {test} from 'node:test'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {newHousehold} from '../src/core/household.js'
import {moveZone} from '../src/core/grounds.js'
import {actorScale} from '../src/core/gait.js'
import {feet} from '../src/core/walk-plane.js'
import {coatStand} from '../src/core/home-gear.js'
import {useCabinet} from '../src/core/bedroom-storage.js'
import {itemHome,useShelf,dropMisplaced,takeMisplaced,shelfItems,operateItem} from '../src/core/house-items.js'
import {bedroomItems,bedsideTop} from '../src/core/bedroom-layout.js'

const imports={'/three/three.module.js':'three','/three/utils/BufferGeometryUtils.js':'three/addons/utils/BufferGeometryUtils.js'}
const hook=registerHooks({resolve:(id,ctx,next)=>next(imports[id]??id,ctx)})
const {estateCraft,locate,project}=await import('../src/render/estate-craft.js')
const {actorRig}=await import('../src/render/actor-rig.js')
const {estateGear}=await import('../src/render/estate-gear.js')
const {modeledRooms}=await import('../src/render/estate-rooms.js')
const {grip}=await import('../src/render/actor-contacts.js')
hook.deregister()

test('床头两本书和前厅药箱与锚点对齐，抽屉打火机不与原手电重叠，落地和拿取始终一份',t=>{
  const ctx=new Proxy({createImageData:(x,y)=>({data:new Uint8Array(x*y*4)}),
    getImageData:(a,b,x,y)=>({data:new Uint8Array(x*y*4)})},{get:(o,k)=>k in o?o[k]:()=>ctx})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  t.after(()=>{delete globalThis.document})
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const scene=new T.Scene(),a=estateCraft(scene),rooms=modeledRooms(a)
  a.flush()
  const gear=estateGear(a)
  const life={},world=newHousehold(15,true),p=world.player.person
  const items=coatStand(life)
  const node=new T.Group(),rig=actorRig(node,p.profile.appearance.model)
  const cell=new T.Group(),body=new T.Group()
  body.name='body'
  rig.spine.add(cell);cell.add(body)
  scene.add(node)
  const dt=1/60
  let time=0
  function frame(){
    time+=dt
    locate(node,p.x,feet(p))
    node.scale.setScalar(1)
    rig.update(p,dt)
    node.scale.setScalar(actorScale(p))
    rooms(time,life,[p])
    gear(life,p,time)
    gear.mount(node,p)
    scene.updateMatrixWorld(true)
  }
  function instance(id){
    const found=scene.getObjectsByProperty('name','house item '+id)
    assert.equal(found.length,1)
    return found[0]
  }
  function bounds(o){
    const box=new T.Box3()
    o.traverseVisible(obj=>{
      if(!obj.isMesh)return
      const limit=obj.isInstancedMesh?obj.count:1
      for(let i=0;i<limit;i++){
        const m=new T.Matrix4()
        if(obj.isInstancedMesh)obj.getMatrixAt(i,m)
        m.premultiply(obj.matrixWorld)
        const attr=obj.geometry.attributes.position
        for(let j=0;j<attr.count;j++)box.expandByPoint(new T.Vector3().fromBufferAttribute(attr,j).applyMatrix4(m))
      }
    })
    return box
  }
  moveZone(world.player,'hall',itemHome('lighter'),0)
  Object.assign(items.flashlight,{held:true,hanging:false})
  useCabinet(life,p,'twinDrawer','open')
  useCabinet(life,p,'twinDrawer','store-flashlight')
  frame()
  const lighter=instance('lighter'),torch=scene.getObjectByName('field torch')
  const near=lighter.position.clone()
  assert.ok(!bounds(lighter).intersectsBox(bounds(torch)))
  useCabinet(life,p,'twinDrawer','close')
  time+=.5
  frame()
  assert.ok(Math.abs(near.distanceTo(lighter.position)-23)<.01)
  assert.ok(!bounds(lighter).intersectsBox(bounds(torch)))
  useCabinet(life,p,'twinDrawer','open')
  time+=.5
  frame()
  for(const id of shelfItems){
    moveZone(world.player,'hall',itemHome(id),0)
    const root=instance(id)
    if(id!=='lighter'){
      const [x,y]=project(root.position),[,,u,v]=bedroomItems[id].icon
      assert.ok(Math.hypot(u-x,v-y)<.01)
      if(id!=='firstAid')assert.ok(Math.abs(bounds(root).min.y-bedsideTop)<.1)
    }
    assert.equal(useShelf(life,p,id,true),undefined)
    if(id==='lighter')assert.ok(operateItem({life},p,id))
    frame()
    if(id==='lighter')assert.ok(root.getObjectByName('lighter flame').visible)
    const palm=rig.limbs[0].hand.localToWorld(new T.Vector3(...grip))
    assert.ok(root.visible&&root.position.distanceTo(palm)<14,id)
    assert.ok(dropMisplaced(life,p))
    frame()
    if(id==='lighter')assert.ok(!root.getObjectByName('lighter flame').visible)
    assert.ok(Math.abs(bounds(root).min.y)<.1,id)
    assert.ok(takeMisplaced(life,id,p))
    assert.equal(useShelf(life,p,id,false),undefined)
    frame()
  }
  for(const [id,model] of [['flashlight','field torch'],['raincoat','waxed raincoat'],['umbrella','walking umbrella']]){
    delete items[id].storedIn
    Object.assign(items[id],{x:p.x,y:p.y,hanging:false})
    assert.ok(takeMisplaced(life,id,p))
    frame()
    const prop=scene.getObjectByName(model)
    assert.ok(prop.visible&&Number.isFinite(prop.position.y)&&prop.position.y>15,model)
    assert.ok(dropMisplaced(life,p))
    frame()
  }
})
