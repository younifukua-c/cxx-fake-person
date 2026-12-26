import assert from 'node:assert/strict'
import {test} from 'node:test'
import {registerHooks} from 'node:module'
import * as T from 'three'
import {newHousehold} from '../src/core/household.js'
import {estate,decision} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {syncPeople,checkpoint,restoreWorld} from '../src/core/checkpoint.js'
import {moveZone} from '../src/core/grounds.js'
import {bedroomItems,bedsideLampId} from '../src/core/bedroom-layout.js'
import {coatStand,takeHomeItem,handleGear} from '../src/core/home-gear.js'
import {storageActions,useCabinet} from '../src/core/bedroom-storage.js'
import {bedroomMenu} from '../src/ui/bedroom.js'
import {homeTarget} from '../src/ui/home-actions.js'
import {gearHeight} from '../src/core/coat-hooks.js'
import {depth} from '../src/core/country-space.js'

function game(){
  const w=newHousehold(60),s=estate(w)
  initLife(s,w)
  decision(s,'refuse')
  syncPeople(s,w)
  const p=w.player.person,gear=coatStand(s.life)
  for(const item of Object.values(gear)){
    moveZone(w.player,'hall',[item.x-43,item.y+23],0)
    assert.ok(takeHomeItem(s,p,item))
  }
  return {s,w,p,life:s.life,gear}
}
const stand=(w,id)=>moveZone(w.player,'hall',bedroomItems[id].at,0)
const checkpointOf=(s,w)=>JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))

test('两房分开保管原有装备，合上柜门后读档，不能在地面捡走或遥控开灯',()=>{
  const {s,w,p,life,gear}=game()
  assert.ok(handleGear(life,p,'flashlight',false))
  assert.ok(gear.flashlight.on&&gear.raincoat.on)
  for(const [id,key] of [['familyCloset','raincoat'],['familyCloset','umbrella'],['twinDrawer','flashlight']]){
    stand(w,id)
    if(!life.bedrooms?.open[id])assert.equal(useCabinet(life,p,id,'open'),undefined)
    assert.equal(useCabinet(life,p,id,'store-'+key),undefined)
    assert.equal(useCabinet(life,p,id,'store-'+key),'changed')
    const item=gear[key]
    assert.equal(item.storedIn,id)
    assert.ok(!item.held&&!item.hanging&&!item.on)
    assert.ok(!takeHomeItem(s,p,item))
    assert.ok(!handleGear(life,p,key,false))
    assert.ok(!homeTarget(life,[],{hall:{x:0,y:0,scale:1}},item.x,
      item.y-gearHeight(key,false)*Math.sqrt(1-depth**2)))
  }
  assert.equal(useCabinet(life,p,'twinDrawer','close'),undefined)
  const save=checkpointOf(s,w)
  const world=restoreWorld(save),state=save.estate.life,hero=world.player.person
  const reloaded=coatStand(state)
  assert.equal(Object.keys(reloaded).length,3)
  assert.deepEqual(storageActions(state,'familyCloset'),['take-raincoat','take-umbrella','close'])
  assert.deepEqual(storageActions(state,'twinDrawer'),['open'])
  assert.equal(useCabinet(state,hero,'twinDrawer','take-flashlight'),'changed')
  assert.equal(useCabinet(state,hero,'familyCloset','take-umbrella'),'outOfReach')
  stand(world,'twinDrawer')
  assert.equal(useCabinet(state,hero,'twinDrawer','open'),undefined)
  assert.equal(useCabinet(state,hero,'twinDrawer','take-flashlight'),undefined)
  assert.ok(reloaded.flashlight.held&&!reloaded.flashlight.storedIn)
  assert.ok(handleGear(state,hero,'flashlight',false))
  assert.equal(useCabinet(state,hero,'twinDrawer','take-flashlight'),'changed')
  stand(world,'familyCloset')
  assert.equal(useCabinet(state,hero,'familyCloset','take-umbrella'),undefined)
  stand(world,'twinCloset')
  assert.equal(useCabinet(state,hero,'twinCloset','open'),undefined)
  assert.equal(useCabinet(state,hero,'twinCloset','store-umbrella'),undefined)
  assert.deepEqual(storageActions(state,'familyCloset'),['take-raincoat','close'])
})

test('逐间走到床头拉灯，动作打断不切换，完成后只改该房间旧档键',()=>{
  const {s,w,life,p}=game()
  const menu=bedroomMenu(s,w,{save(){},stowCamera:()=>true},w.player.go)
  for(const room of ['family','twin']){
    const id=room+'Light',key=bedsideLampId(room)
    stand(w,id)
    for(const cancel of [true,false,false]){
      const before=life.switches?.[key],action=menu.options(id)[0].id
      assert.ok(menu.choose(id,action))
      for(let i=0;i<120&&!p.active;i++)w.tick(1/60)
      assert.equal(p.active.fixture,id)
      assert.ok(p.active.homeReach.moving)
      if(cancel)w.player.stop()
      for(let i=0;i<240&&p.active;i++)w.tick(1/60)
      assert.equal(life.switches?.[key],cancel?before:!before)
    }
  }
})

test('近身操作、手部占用、动作打断、重放旧菜单均不能重复存取',()=>{
  const {s,w,p,life,gear}=game()
  let saves=0
  const menu=bedroomMenu(s,w,{save(){saves++},stowCamera:()=>true},w.player.go)
  const id='familyDrawer'
  stand(w,id)
  p.cupId='cup1'
  assert.ok(menu.options(id)[0].blocked)
  assert.equal(useCabinet(life,p,id,'open'),'freeHands')
  delete p.cupId
  function start(action){
    assert.ok(menu.choose(id,action))
    for(let i=0;i<120&&!p.active;i++)w.tick(1/60)
    assert.ok(p.active?.homeReach)
  }
  start('open')
  assert.equal(p.active.fixture,id)
  assert.ok(p.active.opening&&p.active.homeReach.moving)
  for(let i=0;i<240&&p.active;i++)w.tick(1/60)
  assert.equal(saves,1)
  assert.equal(useCabinet(life,p,id,'open'),'changed')
  assert.equal(useCabinet(life,p,id,'store-umbrella'),'changed')
  assert.equal(menu.options(id)[0].id,'store-flashlight')
  start('store-flashlight')
  const saved=checkpointOf(s,w)
  w.player.stop()
  const restored=restoreWorld(saved)
  for(let i=0;i<150;i++){w.tick(1/60);restored.tick(1/60)}
  assert.equal(saves,1)
  assert.ok(gear.flashlight.held&&saved.estate.life.gear.flashlight.held)
  start('store-flashlight')
  for(let i=0;i<240&&p.active;i++)w.tick(1/60)
  assert.equal(saves,2)
  assert.equal(menu.options(id)[0].id,'take-flashlight')
  assert.equal(gear.flashlight.storedIn,id)
})

test('雨衣和折伞分别落在长衣格内，手电随抽屉移动，整套场景仅有一件实物',async t=>{
  const aliases={'/three/three.module.js':'three','/three/utils/BufferGeometryUtils.js':'three/addons/utils/BufferGeometryUtils.js'}
  const hook=registerHooks({resolve:(id,ctx,next)=>next(aliases[id]??id,ctx)})
  t.after(()=>hook.deregister())
  const {estateGear}=await import('../src/render/estate-gear.js')
  const {wardrobe,bedsideDetails}=await import('../src/render/bedroom-furniture.js')
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const scene=new T.Scene()
  const a={scene,beam(){},rod(){},oval(){},shade(){},
    surfaces:{wood:new T.MeshStandardMaterial(),linen:{map:new T.Texture(),bumpMap:new T.Texture()}}}
  const closet=wardrobe(a,scene,'family',0),drawer=bedsideDetails(a,scene,'family')
  const step=estateGear(a),{p,w,life}=game()
  for(const id of ['familyCloset','familyDrawer']){
    stand(w,id)
    useCabinet(life,p,id,'open')
    for(const action of storageActions(life,id))if(action.startsWith('store-'))useCabinet(life,p,id,action)
  }
  function frame(time){
    closet(time,life.bedrooms)
    drawer(time,life.bedrooms)
    step(life,p,time)
    scene.updateMatrixWorld(true)
  }
  function bounds(name){
    const items=scene.getObjectsByProperty('name',name)
    assert.equal(items.length,1)
    const box=new T.Box3()
    items[0].traverseVisible(mesh=>{
      if(!mesh.isMesh||mesh.isInstancedMesh)return
      const positions=mesh.geometry.attributes.position
      for(let i=0;i<positions.count;i++)
        box.expandByPoint(new T.Vector3().fromBufferAttribute(positions,i).applyMatrix4(mesh.matrixWorld))
    })
    return box
  }
  frame(0)
  const coat=bounds('waxed raincoat'),umbrella=bounds('walking umbrella')
  const bay=new T.Box3(new T.Vector3(1,48.5,10),new T.Vector3(52,184,67))
  assert.ok(bay.containsBox(coat)&&bay.containsBox(umbrella))
  assert.ok(!coat.intersectsBox(umbrella))
  const torch=bounds('field torch')
  assert.ok(new T.Box3(new T.Vector3(-18,30,27),new T.Vector3(18,46,44)).containsBox(torch))
  assert.equal(useCabinet(life,p,'familyDrawer','close'),undefined)
  frame(.4)
  assert.equal(torch.min.z-bounds('field torch').min.z,23)
})
