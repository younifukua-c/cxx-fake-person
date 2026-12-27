import assert from 'node:assert/strict'
import test from 'node:test'
import {mainPassage,sparePassage} from '../src/core/bedroom-passages.js'
import {bathroomPassage} from '../src/core/wash-layout.js'
import {primaryPassage} from '../src/core/primary-bath.js'
import {seeHousehold,throughWall} from '../src/core/room-sight.js'
import {walkY} from '../src/core/walk-plane.js'
import {door, yardOrigin} from '../src/core/property-space.js'
import {porchPoint} from '../src/core/door-space.js'
import {showPortico} from '../src/render/entry-bay.js'
import {grade} from '../src/render/estate-grade.js'

const resident=([x,y])=>({x,y:walkY(x,y,'hall'),zone:'hall',heading:0})
test('实体墙阻挡人物和近看，四扇门只在实际开口内通视',()=>{
  for(const door of [mainPassage,sparePassage,primaryPassage,bathroomPassage]){
    const a=door.point(0,-75),b=door.point(0,75)
    assert.ok(throughWall(a,b,new Set()),door.name)
    assert.ok(!throughWall(a,b,new Set([door])),door.name)
    const edge=door.width/2+12
    assert.ok(throughWall(door.point(edge,-65),door.point(edge,65),new Set([door])),door.name)
  }
  const east=resident([565,304]),west=resident([425,304])
  seeHousehold(east,[east,west],{},0)
  assert.equal(west.visibility,0)
  assert.equal(east.visibility,1)
})
test('主卫门内外隔门不显人，走近触发开启，离开后关合',()=>{
  const eye=resident(primaryPassage.point(0,-93))
  const other=resident(primaryPassage.point(0,92))
  const people=[eye,other]
  seeHousehold(eye,people,{},0)
  assert.equal(other.visibility,0)
  eye.walking=true
  eye.goal=[other.x,other.y]
  seeHousehold(eye,people,{},0)
  assert.ok(other.visibility>=.42)
  eye.walking=false
  seeHousehold(eye,people,{},0)
  assert.equal(other.visibility,0)
  Object.assign(eye,resident(primaryPassage.point(0,64)))
  seeHousehold(eye,people,{},0)
  assert.ok(other.visibility>=.42)
})
test('庭院看不穿大门，门廊拆顶避让，走出踏步恢复',()=>{
  const [x,y]=porchPoint(0,90),eye={x,y,zone:'yard',heading:0}
  const guest=resident([door.hall[0]-30,door.hall[1]-30])
  seeHousehold(eye,[eye,guest],{},0)
  assert.equal(guest.visibility,0)
  seeHousehold(eye,[eye,guest],{doors:{front:1}},0)
  assert.ok(guest.visibility>0)
  assert.ok(!showPortico(eye,true))
  let past=1
  for(let d=0;d<=340;d++){
    const [x,y]=porchPoint(0,d)
    const h=grade(x+yardOrigin[0],y+yardOrigin[1],'yard')
    assert.ok(h<=past&&h>=-21)
    if(d<205)assert.equal(showPortico({x,y,zone:'yard'},true),false)
    if(d>300)assert.equal(showPortico({x,y,zone:'yard'},false),true)
    past=h
  }
  assert.equal(past,-21)
})
