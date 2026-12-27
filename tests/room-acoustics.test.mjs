import {test} from 'node:test'
import assert from 'node:assert/strict'
import {roomTransmission} from '../src/core/room-acoustics.js'
import {roomWalls} from '../src/core/room-sight.js'
import {mainPassage,sparePassage} from '../src/core/bedroom-passages.js'
import {primaryPassage} from '../src/core/primary-bath.js'
import {bathroomPassage} from '../src/core/wash-layout.js'
import {walkY} from '../src/core/walk-plane.js'
import {porchPoint} from '../src/core/door-space.js'
import {yardOrigin} from '../src/core/property-space.js'
import {atBarn} from '../src/core/estate-layout.js'

const hall=([x,y])=>({zone:'hall',x,y:walkY(x,y,'hall')})
const yard=([x,y])=>({zone:'yard',x,y})
const clear={gain:1,cutoff:15500}
function softer(weak,strong){
  assert.ok(weak.gain>0&&weak.gain<strong.gain,JSON.stringify({weak,strong}))
  assert.ok(weak.cutoff>0&&weak.cutoff<strong.cutoff,JSON.stringify({weak,strong}))
}

test('四扇内门用同一组人判断开合，门边实墙保持遮挡，声音不改变门扇或人物',()=>{
  for(const door of [mainPassage,sparePassage,primaryPassage,bathroomPassage]){
    const listener=hall(door.point(0,-175)),source=hall(door.point(0,175))
    const crossing=Object.freeze(hall(door.point(0,6)))
    const people=[listener,source],life=Object.freeze({plan:{}})
    const shut=roomTransmission(listener,source,life,people)
    const open=roomTransmission(listener,source,life,[...people,crossing])
    softer(shut,open)
    const edge=door.width/2+10
    const inWall=roomTransmission(hall(door.point(edge,-42)),hall(door.point(edge,42)),life,[crossing])
    softer(inWall,clear)
    assert.deepEqual(roomTransmission(source,listener,life,people),shut)
    for(const p of [{absent:true},{private:true},{zone:'yard'}]){
      assert.deepEqual(roomTransmission(listener,source,life,[...people,{...crossing,...p}]),shut)
    }
  }
})

test('公卫和主卫使用中，外面排队的人不会让门内声音变清晰',()=>{
  for(const [door,key,outside] of [[bathroomPassage,'indoor',1],[primaryPassage,'primary',-1]]){
    const listener={...hall(door.point(0,18*outside)),id:'zhou'}
    const source={...hall(door.point(0,-61*outside)),private:true,id:'mom'}
    const people=[listener,source]
    const free=roomTransmission(listener,source,{},people)
    const locked=roomTransmission(listener,source,{plan:{[key]:{id:source.id}}},people)
    assert.deepEqual(free,clear)
    softer(locked,free)
  }
})

test('门、室内抹灰墙、卫浴瓷砖与多重隔墙各有不同的响度和高频损失',()=>{
  function across(wall,at){
    return roomTransmission(hall(wall.point(at,35)),hall(wall.point(at,-35)),{},[])
  }
  const door=across(mainPassage,0),pantry=across(roomWalls.pantry,360),tile=across(roomWalls.washroom,140)
  softer(door,clear)
  softer(pantry,door)
  softer(tile,pantry)
  // Cross the tile beside the en suite door and then the pantry wall.
  const wash=hall([-105,350]),kitchen=hall([698,340])
  const combined=roomTransmission(wash,kitchen,{},[])
  softer(combined,tile)
  assert.equal(combined.gain,pantry.gain*tile.gain)
  assert.deepEqual(combined,roomTransmission(kitchen,wash,{},[]))
})

test('灶台同侧不用过滤，已落地的脚步与水龙头按原始地面坐标判断门洞',()=>{
  assert.deepEqual(roomTransmission(hall([645,234]),hall([814,276]),{},[]),clear)
  const ear=hall(bathroomPassage.point(0,62))
  const [x,y]=bathroomPassage.point(0,-14)
  assert.notEqual(hall([x,y]).y,y)
  const tap=roomTransmission(ear,{zone:'hall',x,y,floorY:y},{},[])
  softer(tap,clear)
  assert.deepEqual(tap,roomTransmission(ear,hall([x,y]),{},[]))
})

test('主屋和谷仓外门支持半开，门外同侧不隔墙，门铃在住宅远端仍有余音',()=>{
  const hallAt=(depth)=>hall(porchPoint(0,depth).map((v,i)=>v+yardOrigin[i]))
  for(const [id,ear,source] of [['front',hallAt(-90),yard(porchPoint(0,90))],
    ['barn',yard(atBarn(0,-182)),yard(atBarn(0,110))]]){
    const transmission=value=>roomTransmission(ear,source,{doors:{[id]:value}},[])
    softer(transmission(0),transmission(.5))
    softer(transmission(.5),transmission(1))
    assert.deepEqual(transmission(1),clear)
    assert.deepEqual(transmission(0),roomTransmission(source,ear,{},[]))
  }
  const bell=yard([1210,434])
  assert.deepEqual(roomTransmission(yard([881,555]),bell,{},[]),clear)
  const far=hall([171,348])
  softer(roomTransmission(far,bell,{},[]),roomTransmission(far,bell,{doors:{front:1}},[]))
})
