// Small source/parameter checks. No Three.js, Blender, UE or save slots.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gardenFit,stemJoint} from '../tools/n01-garden-fit.mjs'

const bed=gardenFit(),vine=bed.matureVine
const close=(a,b)=>assert.ok(Math.abs(a-b)<.001,a+' vs '+b)
const text=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')

test('弯垄的十二个底点按原畦号取值，不能按 X 或导出顺序重排',()=>{
  assert.equal(bed.plotCentres.length,12)
  assert.equal(new Set(bed.plotCentres.map(p=>String(p.xy))).size,12)
  for(const {index,xy:[x,y]} of bed.plotCentres){
    const row=Math.floor((y/8-7*Math.sin(.021*x/8)-4*Math.cos(.047*x/8+.5))/150/.72+1.5)
    const col=Math.floor(x/8/142/.8+2)
    assert.equal(row*4+col,index)
  }
  assert.equal(bed.soilToRoot,-8)
  assert.deepEqual(bed.stake,[[-72,-112,-96],[-32,-144,1024]])
  assert.equal(bed.greens.outerCount+bed.greens.innerCount,17)
  assert.ok(bed.greens.heartBase[2]>0)
})

test('成熟顺序与槽号不同，同一高度的两株不能共用世界茎心',()=>{
  assert.deepEqual(vine.sockets.map(s=>s.ripeIndex),[1,0,2])
  const socket=vine.sockets[1]
  close(socket.centre[0]/vine.scaled,92)
  close(socket.centre[1]/vine.scaled,176)
  close(socket.centre[2]/vine.scaled,376)
  close(socket.calyx[2]-socket.centre[2],64*vine.scaled)
  const near=stemJoint(vine,0,1),other=stemJoint(vine,2,1)
  assert.equal(near[2],socket.stalkBase[2])
  assert.equal(other[2],near[2])
  assert.ok(Math.hypot(near[0],near[1])>32)
  assert.ok(Math.hypot(other[0],other[1])<7)
  assert.throws(()=>stemJoint(vine,12,1))
})

test('水壶与种粒保留工具局部单位，HUD 倍率不参与出水口量取',()=>{
  assert.deepEqual(bed.can.nozzle,[-.394,0,.305])
  assert.ok(bed.can.handleKnots[1][2]>bed.can.height)
  assert.equal(bed.can.units,'source')
  close(bed.seed.aboveSoil-bed.seed.radii[2],.002)
  const soil=JSON.parse(text('docs/estate-scan-index.json')).find(v=>v.slot==='soil')
  assert.equal(soil.id,'farm_soil')
  for(const key of ['Diffuse','nor_gl','Rough'])assert.match(soil.files[key].url,/\/8k\/farm_soil\//)
})

const publishedOnly=vine.fruitIds?false:'该原型版本没有逐果编号，不作同一果实验收'
test('实际原型果号跨读档后只移除一颗，同槽异畦与同畦未熟果留在原位',
  {skip:publishedOnly},async()=>{
    const {planted,tomatoFruit,takeHarvest}=await import('../src/core/garden-stock.js')
    const s={stock:{food:0}},g={beds:[planted('tomato',100),planted('tomato',100)],harvest:0}
    const ids=g.beds.map((b,i)=>tomatoFruit(b,i).id)
    const other=structuredClone(g.beds[1])
    const next=tomatoFruit(g.beds[0],0,0)
    assert.equal(next.ripe,false)
    assert.equal(takeHarvest(s,g,0,ids[1],false),'unripe')
    assert.equal(takeHarvest(s,g,0,next.id,false),'unripe')
    assert.deepEqual(takeHarvest(s,g,0,ids[0],false),{fruitId:ids[0]})
    const restored=JSON.parse(JSON.stringify(g))
    assert.equal(takeHarvest(s,restored,0,ids[0],false),'unripe')
    assert.equal(tomatoFruit(restored.beds[0],0,1),null)
    assert.deepEqual(tomatoFruit(restored.beds[0],0,0),next)
    assert.deepEqual(restored.beds[1],other)
    assert.equal(s.stock.food,1)
  })

test('实际原型开包、落种、覆土和补水均落在同一格，另一格不变',
  {skip:publishedOnly},async()=>{
    const {earth,planted,openPacket,sow,cover,irrigateBed}=await import('../src/core/garden-stock.js')
    const s={stock:{water:1,seed:1}},g={beds:[earth(),planted('greens',50)],loose:{tomato:0},water:0}
    const b=g.beds[0],other=structuredClone(g.beds[1])
    b.tilled=true
    assert.ok(openPacket(s,g,'tomato'))
    assert.equal(openPacket(s,g,'tomato'),false)
    assert.ok(sow(g,b,'tomato',.12,-.05))
    assert.equal(g.loose.tomato,23)
    assert.deepEqual(b.grains,[{kind:'tomato',x:.12,z:-.05}])
    cover(b)
    assert.equal(b.sowing,1)
    assert.ok(irrigateBed(s,g,b))
    assert.deepEqual([s.stock.water,g.water,b.moisture],[0,3,100])
    assert.deepEqual(g.beds[1],other)
  })
