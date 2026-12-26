import test from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {door} from '../src/core/grounds.js'
import {feedLimit,takeFeed,returnFeed,barnSupply} from '../src/core/livestock.js'
import {editParameter,parameterRows} from '../src/core/estate-controls.js'
import {sceneClock} from '../src/core/environment-preview.js'

function game(){
  const world=newHousehold(5),s=estate(world)
  initLife(s,world)
  const p=world.player.person
  return {s,p,rows:tab=>parameterRows(s,p,[],tab),set:(tab,key,v)=>editParameter(s,p,[],tab,key,v)}
}

test('参数板四页只读不改档，停用已故人物，不能通过库存页写任意字段',()=>{
  const {s,p,rows,set}=game()
  const before=structuredClone(s)
  for(const tab of ['sky','scene','person','stock']){
    const fields=rows(tab)
    assert.ok(fields.length>0)
    assert.equal(new Set(fields.map(row=>row.key)).size,fields.length)
  }
  assert.deepEqual(s,before)
  for(const value of ['',null,true,'NaN',Infinity])assert.equal(set('stock','stock-wood',value),false)
  assert.equal(set('stock','stock-__proto__',1),false)
  s.people[p.id].alive=false
  assert.ok(rows('person').every(row=>row.disabled))
  assert.equal(set('person','sleepiness',93),false)
})

test('覆写环境与新局隔离，恢复自然只解除预览，保留炉火和物资',()=>{
  const {s,rows,set}=game()
  const before=structuredClone(s)
  assert.ok(set('sky','minute',90))
  assert.ok(set('sky','weather','storm'))
  assert.ok(set('sky','wind',0))
  assert.equal(sceneClock(s),90)
  assert.deepEqual(s,before)
  const other=game()
  assert.equal(sceneClock(other.s),other.s.minute)
  assert.ok(set('scene','hearth','1'))
  assert.ok(set('stock','stock-wood',18))
  assert.ok(set('sky','reset',null))
  assert.equal(sceneClock(s),before.minute)
  assert.ok(rows('sky').every(f=>!f.pinned))
  assert.equal(s.stock.wood,18)
  assert.equal(s.life.fire,true)
  assert.ok(set('scene','hearth','0'))
  assert.equal(s.life.fire,false)
})

test('从参数板控制门也不能穿过人，改草捆数量预留手头的一份',()=>{
  const {s,p,set,rows}=game()
  assert.ok(set('scene','front','1'))
  ;[p.x,p.y]=door[p.zone]
  assert.equal(set('scene','front','0'),false)
  assert.equal(s.life.doors.front,1)
  assert.ok(takeFeed(s.life,s.day,'hay'))
  assert.ok(set('stock','hay',99))
  assert.equal(rows('stock').find(f=>f.key==='hay').value,feedLimit-1)
  assert.ok(returnFeed(s.life,s.day))
  assert.equal(s.life.livestock.stock.hay,feedLimit)
})

test('旧档楼层分摊与画面取料不写档，打断后原位恢复，分配不改变总库存',()=>{
  const {s,p,set,rows}=game()
  s.life.livestock={day:s.day,held:null,stock:{hay:3,grain:4}}
  const before=structuredClone(s.life.livestock)
  const visual=()=>barnSupply(s.life,s.day,p)
  assert.deepEqual(visual(),{hay:2,loftHay:1,grain:4})
  p.active={started:true,duration:2,chore:'straw'}
  p.phase=1.2
  assert.deepEqual(visual(),{hay:1,loftHay:1,grain:4})
  p.onLoft=true
  assert.deepEqual(visual(),{hay:2,loftHay:0,grain:4})
  p.active=null
  assert.deepEqual(visual(),{hay:2,loftHay:1,grain:4})
  assert.deepEqual(s.life.livestock,before)
  assert.ok(set('stock','loftHay',4))
  assert.deepEqual(visual(),{hay:0,loftHay:3,grain:4})
  assert.ok(set('stock','hay',0))
  assert.ok(rows('stock').find(f=>f.key==='loftHay').disabled)
  assert.deepEqual(visual(),{hay:0,loftHay:0,grain:4})
})
