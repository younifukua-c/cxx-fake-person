import test from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife,advanceLife} from '../src/core/daily-life.js'
import {stops} from '../src/core/room.js'
import {placePoint} from '../src/core/interaction-range.js'
import {checkpoint,restoreWorld} from '../src/core/checkpoint.js'
import {cupSource,sourceIds,cupSize,kettlePortions} from '../src/core/cup-sources.js'
import {heldCup,strokesLeft,useWater,waterIssue,cupLanding,cupStand} from '../src/core/drinking.js'
import {moveZone} from '../src/core/grounds.js'
import {finishChore} from '../src/core/yard-work.js'
import {placementStand} from '../src/core/hand-placement.js'
import {depth} from '../src/core/country-space.js'
import {planPoint} from '../src/core/plan-angle.js'
import {counterHeight} from '../src/core/kitchen-layout.js'
import {shelfFoot,tableFoot,diningTableHeight} from '../src/render/cup-positions.js'
import {cupTarget,sourceTarget} from '../src/ui/cup-target.js'
import {waterUI} from '../src/ui/drinking.js'

const up=Math.sqrt(1-depth*depth)
const frame={x:-550,y:48,cx:815,cy:317,scale:2.75,angle:0}
function home(){
  const w=newHousehold(0),p=w.player.person,s=estate(w)
  initLife(s,w)
  for(const q of w.all)q.absent=q!==p
  const rack=()=>moveZone(w.player,'hall',stops.mother,0)
  function visit(id){
    const source=cupSource(id)
    moveZone(w.player,source.zone,source.at,0)
  }
  const use=(action,id)=>useWater(s,p,action,id)
  rack()
  return {s,w,p,use,rack,visit,cups:s.life.drinking.cups}
}

for(const id of sourceIds)test('独立取水 · '+id+' · 拿杯前不可接，接完不自动喝，不重复扣水',()=>{
  const {s,w,p,rack,use,visit}=home()
  const {kind}=cupSource(id)
  visit(id)
  assert.equal(use('fill',id),'empty')
  if(kind==='boiled'){
    assert.equal(kettlePortions(s),0)
    visit('river')
    assert.ok(finishChore(s,w,p,'draw',s.day))
    rack()
    assert.ok(finishChore(s,w,p,'boil',s.day))
    assert.equal(kettlePortions(s),3)
  }
  if(kind==='rain')s.life.caskLitres={[id]:.5}
  rack()
  const stock=s.stock.water,water=s.people[p.id].water
  assert.equal(use('take','cup3'),null)
  assert.equal(heldCup(s,p).ml,0)
  assert.equal(use('fill',id),'near')
  visit(id)
  assert.equal(use('fill',id),null)
  assert.equal(use('fill',id),'hands')
  assert.equal(heldCup(s,p).id,'cup3')
  assert.equal(heldCup(s,p).ml,cupSize)
  assert.equal(heldCup(s,p).source,id)
  assert.equal(heldCup(s,p).waterKind,kind)
  assert.equal(s.people[p.id].water,water)
  assert.equal(s.stock.water,stock-Number(kind==='tap'||kind==='boiled'))
  if(kind==='well')assert.equal(strokesLeft(s),2)
  if(kind==='rain')assert.equal(s.life.caskLitres[id],.2)
  if(kind==='boiled')assert.equal(kettlePortions(s),2)
  assert.equal(use('drink'),null)
  assert.equal(heldCup(s,p).ml,0)
  assert.equal(heldCup(s,p).source,undefined)
  if(kind==='rain')assert.equal(use('fill',id),'dry')
})

test('空壶、空管道、手持物都不产生虚假接水，穿着雨衣手仍空闲',()=>{
  const {s,p,use,visit}=home()
  for(const id of ['flashlight','umbrella','raincoat']){
    const gear=s.life.gear??={}
    gear[id]={held:true,on:false}
    assert.equal(use('take','cup1'),'busy')
    gear[id].held=false
  }
  s.life.pantry={held:'salt'}
  assert.equal(use('take','cup1'),'busy')
  s.life.pantry.held=null
  s.life.gear.raincoat={held:true,on:true}
  assert.equal(use('take','cup1'),null)
  visit('kitchen')
  assert.equal(waterIssue(s,p,'fill','kitchen'),'emptyStock')
  visit('basin')
  s.stock.water=0
  assert.equal(use('fill','basin'),'emptyStock')
  assert.equal(heldCup(s,p).ml,0)
})

test('转动和缩放后只有当前杯、壶嘴和龙头接收操作，架位空缺不会自动换杯',()=>{
  const {cups,use}=home()
  for(let n=0;n<8;n++){
    const f={...frame,angle:n*Math.PI/4}
    const view={hall:f,yard:f}
    const [x,y]=shelfFoot(2)
    const pt=planPoint(f,x,y+counterHeight*up,counterHeight*up+6)
    assert.equal(cupTarget(cups,view,...pt,'hall')?.cup.id,'cup3')
    assert.equal(cupTarget(cups,view,...pt,'hall',false),null)
    for(const id of sourceIds){
      const {zone,point,height}=cupSource(id)
      const at=planPoint(f,...point,height*up+6)
      assert.equal(sourceTarget(view,...at,zone)?.id,id)
    }
  }
  assert.equal(use('take','cup3'),null)
  const [x,y]=shelfFoot(2)
  assert.equal(cupTarget(cups,{hall:frame},...planPoint(frame,x,y,6),'hall'),null)
})

test('三面接近餐桌，带水杯放回原点再拾、读档保留来源和余量，不能隔墙放杯',()=>{
  const [x,y]=tableFoot(),spot={x,y,height:diningTableHeight,zone:'hall'}
  for(const start of [stops.mother,[850,187],[1010,674]]){
    const {s,w,p,use,visit}=home()
    assert.equal(use('take','cup4'),null)
    visit('basin')
    assert.equal(use('fill','basin'),null)
    heldCup(s,p).ml=135
    moveZone(w.player,'hall',start,0)
    const stand=placementStand(p,cupLanding(spot))
    assert.ok(stand)
    moveZone(w.player,'hall',stand,0)
    assert.equal(use('floor',spot),null)
    const save=JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))
    const restored=restoreWorld(save),hero=restored.player.person
    const placed=save.estate.life.drinking.cups[3]
    const pickup=placementStand(hero,cupLanding(placed))??cupStand(placed)
    assert.ok(pickup)
    moveZone(restored.player,'hall',pickup,0)
    assert.equal(useWater(save.estate,hero,'pick','cup4'),null)
    const cup=heldCup(save.estate,hero)
    assert.equal(cup.source,'basin')
    assert.equal(cup.ml,135)
    assert.ok(!cup.height&&!cup.dirty)
    moveZone(w.player,'hall',[565,259],0)
    assert.equal(use('pick','cup4'),'near')
    assert.equal(useWater(save.estate,{...hero,x:560,y:274},'floor',{...spot,x:493,y:206}),'occupied')
  }
})

test('通过实物命中发起拿杯、接水、喝水，步行完成后没有下一段自动动作',t=>{
  const {s,w,p}=home()
  const previous=globalThis.document
  globalThis.document={createElement:()=>({}),querySelector:()=>({append(){}})}
  t.after(()=>{globalThis.document=previous})
  const saved=[]
  const move=(point,done)=>w.player.go(point,done)
  const ui=waterUI(s,w,{clear(){},stowCamera:()=>true,waterChanged:()=>saved.push(heldCup(s,p)?.ml)},
    (id,done)=>move(placePoint(id,p),done),move)
  function wait(n){
    for(let i=0;i<220&&saved.length<n;i++){advanceLife(s,w,.05);w.tick(.05)}
    assert.equal(saved.length,n)
    assert.equal(p.active,null)
  }
  const hit=(point,h)=>ui.offer({hall:frame},...planPoint(frame,...point,h))
  const tap=cupSource('basin')
  assert.deepEqual(ui.options('cups'),[])
  assert.deepEqual(ui.options('basin'),[])
  const rack=hit(shelfFoot(1),6)
  assert.deepEqual(rack.rows.map(r=>r.id),['cup-take-cup2'])
  rack.tap()
  wait(1)
  assert.equal(p.cupId,'cup2')
  assert.deepEqual(ui.options('self'),[])
  const fill=hit(tap.point,tap.height*up+6)
  assert.equal(fill.rows[0].id,'cup-fill-basin')
  fill.tap()
  wait(2)
  assert.ok(!ui.options('basin').some(r=>r.id.startsWith('cup-fill')))
  assert.equal(ui.options('self')[0].id,'cup-drink')
  ui.options('self')[0].run()
  wait(3)
  assert.deepEqual(saved,[0,300,0])
  const point=tableFoot()
  ui.put(point,diningTableHeight)
  wait(4)
  const table=hit(point,6)
  assert.equal(table?.rows[0].id,'cup-pick-cup2')
  table.tap()
  wait(5)
  assert.equal(p.cupId,'cup2')
})
