import {test} from 'node:test'
import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
import * as T from 'three'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {moveZone} from '../src/core/grounds.js'
import {stops} from '../src/core/room.js'
import {walkY} from '../src/core/walk-plane.js'
import {depth} from '../src/core/country-space.js'
import {cupSource,cupSize} from '../src/core/cup-sources.js'
import {useWater,stepCups,tidyCups} from '../src/core/drinking.js'
import {wetness} from '../src/core/cup-spill.js'
import {throwHeld,heldForPlacement} from '../src/core/hand-placement.js'
import {flightOf} from '../src/core/hand-state.js'
import {advanceFlights} from '../src/core/hand-flight.js'
import {checkpoint,restoreWorld} from '../src/core/checkpoint.js'
import {cupTarget} from '../src/ui/cup-target.js'
import {planPoint} from '../src/core/plan-angle.js'

const spot={zone:'yard',x:5554,y:780,height:0}
const frame={yard:{x:0,y:0,scale:1,angle:0}}
test('倒杯的底、口和把手随八个机位转动，原站立轮廓外的空地不抢点击',()=>{
  const cup={...spot,place:'floor',fallenYaw:Math.PI/2}
  const centre=30*.208*Math.sqrt(1-depth*depth)
  for(let i=0;i<8;i++){
    const f={x:100,y:50,scale:6,cx:spot.x-37,cy:spot.y+9,angle:i*Math.PI/4}
    const at=(x,z,h=centre)=>cupTarget([cup],{yard:f},...planPoint(f,cup.x+x,cup.y+z*depth,h),'yard')
    for(const [x,z] of [[-6,0],[6,0],[0,10]])assert.equal(at(x,z)?.cup,cup)
    // End-on, both half the length and the tilted circular end project
    // onto this axis. Test beyond that silhouette plus the pointer pad.
    assert.equal(at(22,0),null)
    if(!i){
      assert.equal(at(11,0),null)
      assert.equal(at(0,0,15),null)
    }
    if(i===2)assert.equal(at(14,0)?.cup,cup)
  }
})
function kitchen(ml=cupSize){
  const w=newHousehold(2),s=estate(w),p=w.player.person
  initLife(s,w)
  const state=s.life.drinking,cup=state.cups[0]
  const use=(action,id)=>useWater(s,p,action,id)
  moveZone(w.player,'hall',stops.mother,0)
  assert.equal(use('take',cup.id),null)
  if(ml){
    moveZone(w.player,'hall',cupSource('basin').at,0)
    assert.equal(use('fill','basin'),null)
    cup.ml=ml
  }
  moveZone(w.player,'yard',[5500,780],0)
  const held=heldForPlacement(s.life,p)
  return {s,w,p,use,state,cup,toss:(target=spot)=>throwHeld(s,p,held,target)}
}

function reload(s,w){
  const saved=JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))
  const world=restoreWorld(saved)
  return {s:saved.estate,w:world,p:world.player.person,state:saved.estate.life.drinking}
}

test('轻放保留水，空杯抛出同样侧躺，取消、隔墙或重复操作不留水迹',()=>{
  for(const ml of [0,135,300]){
    const {s,w,cup,use,state,toss}=kitchen(ml)
    assert.ok(!toss({...spot,zone:'hall'}))
    assert.equal(cup.ml,ml)
    assert.equal(use('floor',spot),null)
    assert.equal(state.spills,undefined)
    assert.equal(cup.fallenYaw,undefined)
    const placed=reload(s,w).state.cups[0]
    assert.ok(placed.dirty)
    assert.equal(placed.ml,ml)
    assert.equal(placed.source,ml?'basin':undefined)
    assert.equal(use('pick',cup.id),null)
    assert.ok(toss())
    assert.ok(!toss())
    assert.ok(Number.isFinite(cup.fallenYaw))
    assert.equal(cup.ml,0)
    assert.equal(cup.source,undefined)
    assert.equal(state.spills?.length??0,Number(ml>0))
    if(ml)assert.equal(state.spills[0].ml,ml)
  }
})

test('主动放下和投掷后，家人看到也先让本人捡回，离开或时间到照常收拾',()=>{
  for(const thrown of [false,true])for(const leave of [false,true]){
    const {s,w,p,use,cup,toss}=kitchen()
    const mom=w.people.mom
    moveZone(mom,'yard',[5440,780],0)
    if(thrown){
      assert.ok(toss())
      advanceFlights(s.life,2)
    }else assert.equal(use('floor',spot),null)
    const deadline=cup.pickupUntil
    s.minute+=9
    stepCups(s,w,[mom.person,p])
    assert.equal(cup.noticed.id,'mom')
    assert.equal(tidyCups(s,w,mom.person,()=>assert.fail('提前收走')),false)
    assert.equal(cup.ml,thrown?0:cupSize)
    const saved=reload(s,w)
    assert.equal(saved.state.cups[0].pickupUntil,deadline)
    if(leave)moveZone(w.player,'hall',stops.mother,0)
    else s.minute+=9
    stepCups(s,w,[mom.person,p])
    assert.equal(cup.pickupUntil,undefined)
    assert.equal(tidyCups(s,w,mom.person,()=>{}),true)
  }
})

test('飞行和回弹期间落点不可点击也不扣心情，杯子停稳后才目击一次',()=>{
  const {s,w,p,use,cup,toss}=kitchen()
  const mom=w.people.mom
  moveZone(mom,'yard',[5440,780],0)
  const mood=s.people.mom.mood
  const look=()=>stepCups(s,w,[mom.person,p])
  const pick=()=>cupTarget([cup],frame,cup.x,cup.y-6,'yard')
  assert.ok(toss())
  const flight=flightOf(cup)
  for(const t of [0,.2,flight.travel+.03,flight.duration-.01]){
    advanceFlights(s.life,t-flight.elapsed)
    assert.equal(pick(),null)
    assert.equal(use('pick',cup.id),'near')
    look()
    assert.equal(cup.noticed,undefined)
    assert.equal(s.people.mom.mood,mood)
  }
  advanceFlights(s.life,.1)
  look()
  look()
  assert.equal(cup.noticed.id,'mom')
  assert.equal(s.people.mom.mood,mood-4)
  assert.equal(pick().cup,cup)
  assert.equal(use('pick',cup.id),null)
  assert.equal(cup.fallenYaw,undefined)
  assert.equal(cup.pickupUntil,undefined)
})

test('半杯水在离手、空中、弹起、停稳时存档，读档后仍只洒一次且洗杯不洗地',()=>{
  const {s,w,cup,toss,state}=kitchen(143)
  const water=s.stock.water
  assert.ok(toss())
  const flight=flightOf(cup)
  assert.equal(flight.spill,state.spills[0])
  const mark=flight.spill
  assert.deepEqual([mark.cupId,mark.zone,mark.ml,mark.source,mark.waterKind],['cup1','yard',143,'basin','tap'])
  for(const t of [0,.25,flight.travel+.08,flight.duration+1]){
    advanceFlights(s.life,t-flight.elapsed)
    const save=reload(s,w)
    const c=save.state.cups[0]
    assert.ok(!flightOf(c)&&c.dirty&&Number.isFinite(c.fallenYaw))
    assert.deepEqual(save.state.spills,[mark])
    assert.equal(useWater(save.s,save.p,'pick',c.id),null)
    assert.equal(useWater(save.s,save.p,'pick',c.id),'hands')
    assert.equal(c.ml,0)
    moveZone(save.w.player,'hall',cupSource('basin').at,0)
    assert.equal(useWater(save.s,save.p,'fill','basin'),'dirty')
    assert.equal(useWater(save.s,save.p,'wash'),null)
    const again=reload(save.s,save.w)
    assert.equal(again.s.stock.water,water)
    assert.equal(again.state.cups.length,4)
    assert.equal(again.state.cups[0].place,'kitchen')
    assert.ok(!again.state.cups[0].dirty)
    assert.deepEqual(again.state.spills,[mark])
  }
})

test('同一只杯子再次取水投掷留下独立湿痕，按游戏时钟跨日退湿',()=>{
  const {s,w,use,state,toss,cup}=kitchen()
  assert.ok(toss())
  advanceFlights(s.life,2)
  assert.equal(use('pick',cup.id),null)
  moveZone(w.player,'hall',stops.mother,0)
  assert.equal(use('wash'),null)
  assert.equal(use('take',cup.id),null)
  moveZone(w.player,'hall',cupSource('basin').at,0)
  assert.equal(use('fill','basin'),null)
  moveZone(w.player,'yard',[5500,780],0)
  s.minute+=10
  assert.ok(toss({...spot,x:5580}))
  assert.deepEqual(state.spills.map(m=>m.id),[1,2])
  const first=wetness(state.spills[0],s.day,s.minute)
  assert.ok(first>0&&first<1)
  assert.equal(wetness(state.spills[1],s.day,s.minute),1)
  advanceFlights(s.life,2)
  s.minute+=23
  stepCups(s,w,[])
  assert.deepEqual(state.spills.map(m=>m.id),[2])
  s.day++
  assert.deepEqual(reload(s,w).state.spills,[])
})

async function models(t){
  const aliases={'/three/three.module.js':'three','/three/utils/BufferGeometryUtils.js':'three/addons/utils/BufferGeometryUtils.js'}
  const hook=registerHooks({resolve:(id,c,next)=>next(aliases[id]??id,c)})
  const old=globalThis.document
  t.after(()=>{hook.deregister();if(old)globalThis.document=old;else delete globalThis.document})
  if(!globalThis.Path2D){
    globalThis.Path2D=class {rect(){}}
    t.after(()=>{delete globalThis.Path2D})
  }
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const data=(w,h)=>({data:new Uint8Array(w*h*4)})
  const ctx=new Proxy({createImageData:data,getImageData:(x,y,w,h)=>data(w,h)},{get:(o,k)=>o[k]??(()=>ctx)})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  return import('../src/render/stationary-cups.js')
}

test('直接量测搪瓷杯、液面、飞散水滴、触地回弹、湿痕和拾取回正，空杯不生成水网格',async t=>{
  const {stationaryCups}=await models(t)
  const sizes=[]
  for(const ml of [0,135,300]){
    const scene=new T.Scene(),view=stationaryCups(scene)
    const {s,w,cup,toss,use}=kitchen(ml)
    const draw=()=>view.update(s.life,w.all)
    draw()
    const objects=scene.children.length
    draw()
    assert.equal(scene.children.length,objects)
    assert.ok(toss())
    const f=flightOf(cup)
    function frame(time){
      advanceFlights(s.life,time-f.elapsed)
      draw()
      return view.mugs[0].root
    }
    const mug=frame(0)
    const level=mug.children.find(n=>n.geometry?.type==='CircleGeometry')
    assert.equal(level.visible,ml>0)
    assert.ok(!scene.getObjectByName('CupSpill_1'))
    const initial=mug.position.y
    frame(.54*f.travel)
    assert.ok(mug.rotation.x>0&&mug.rotation.x<Math.PI/2)
    const drops=scene.getObjectByName('Cup splash')
    assert.equal(!!drops?.count,ml>0)
    assert.ok(!scene.getObjectByName('CupSpill_1'))
    frame(f.travel)
    assert.ok(!level.visible)
    const impact=mug.position.y
    assert.ok(impact<initial-50)
    assert.equal(view.mugs[0].contact.y,-24)
    frame(f.travel+.06)
    assert.ok(mug.position.y>impact)
    frame(f.duration+.01)
    assert.ok(!flightOf(cup)&&!view.mugs[0].airborne)
    assert.equal(mug.rotation.x,Math.PI/2)
    assert.ok(Math.abs(mug.position.y-impact)<.01)
    assert.ok(!scene.getObjectByName('Cup splash'))
    const patch=scene.getObjectByName('CupSpill_1')
    assert.equal(!!patch,ml>0)
    if(patch){
      const box=new T.Box3().setFromObject(mug,true)
      assert.ok(Math.abs(box.min.y-patch.position.y)<1)
      assert.ok(patch.position.x>=box.min.x&&patch.position.x<=box.max.x)
      assert.ok(patch.material.transparent&&!patch.material.depthWrite)
      sizes.push(patch.scale.x)
    }
    const saved=reload(s,w)
    view.update(saved.s.life,saved.w.all)
    assert.ok(!scene.getObjectByName('Cup splash'))
    assert.equal(!!scene.getObjectByName('CupSpill_1'),ml>0)
    const p=w.player.person
    Object.assign(p,{cupMotion:'take',cupProgress:.31,active:{cupTarget:cup.id}})
    draw()
    assert.ok(Math.abs(mug.rotation.x)<.001)
    Object.assign(p,{cupMotion:'',active:null})
    assert.equal(use('pick',cup.id),null)
    draw()
    assert.ok(!mug.visible)
    assert.equal(!!scene.getObjectByName('CupSpill_1'),ml>0)
    s.minute+=90
    stepCups(s,w,[])
    draw()
    assert.ok(!scene.getObjectByName('CupSpill_1'))
    assert.equal(scene.children.length,objects+1)
  }
  assert.ok(sizes[1]>sizes[0])
})

test('厨房落点反投影正确，搪瓷在地毯上比木地板和砖面回弹低，拾走后湿痕逐渐收缩',async t=>{
  const {stationaryCups}=await models(t)
  const peaks=[]
  for(const [name,height] of [['Woven rug',1.35],['Oak floor',0],['Tiled floor',1]]){
    const scene=new T.Scene(),view=stationaryCups(scene)
    const {s,w,cup,toss}=kitchen()
    const cover=new T.Group()
    cover.name=name
    cover.position.set(666,height,297/depth)
    cover.add(new T.Mesh(new T.PlaneGeometry(100,100).rotateX(-Math.PI/2)))
    scene.add(cover)
    moveZone(w.player,'hall',[778,walkY(778,269,'hall')],0)
    assert.ok(toss({zone:'hall',x:666,y:walkY(666,297,'hall')}))
    const f=flightOf(cup)
    assert.ok(Math.abs(cup.y-297)<.001)
    let peak=0
    for(let i=0;i<31;i++){
      advanceFlights(s.life,i?.008:f.travel)
      view.update(s.life,w.all)
      const mug=view.mugs[0]
      assert.ok(Math.abs(mug.contact.y-height)<.001)
      const clearance=new T.Box3().setFromObject(mug.root,true).min.y-height
      assert.ok(clearance>-.1,name+' '+i+' '+clearance)
      peak=Math.max(peak,clearance)
    }
    peaks.push(peak)
    const mark=scene.getObjectByName('CupSpill_1')
    assert.ok(mark.position.y>height&&mark.position.y<height+1)
    moveZone(w.player,'hall',[690,walkY(690,297,'hall')],0)
    assert.equal(useWater(s,w.player.person,'pick',cup.id),null)
    const opacity=mark.material.opacity,diameter=mark.scale.x
    s.life.bodyMinute=s.minute+=17
    stepCups(s,w,[])
    view.update(s.life,w.all)
    assert.ok(mark.material.opacity<opacity&&mark.scale.x<diameter)
  }
  assert.ok(peaks[0]<peaks[1]&&peaks[1]<peaks[2])
})
