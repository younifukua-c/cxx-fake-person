import test from 'node:test'
import assert from 'node:assert/strict'
import {atBarn,farmTrees,hayBarn,yardPoint} from '../src/core/estate-layout.js'
import {covered,homeWeather} from '../src/core/home-gear.js'
import {privy as shed} from '../src/core/outhouse.js'

const under=([x,y])=>covered({zone:'yard',x,y})
test('side bay and outdoor toilet shelter the resident, loading area and verges do not',()=>{
  const x=hayBarn.width/2+hayBarn.bay/2
  assert.ok(under(atBarn(x,-hayBarn.setback-38)))
  assert.ok(!under(atBarn(x,-hayBarn.setback+38)))
  assert.ok(!under(atBarn(x+hayBarn.bay,-hayBarn.setback-38)))
  assert.ok(under(yardPoint(shed,0,-85)))
  assert.ok(!under(yardPoint(shed,0,61)))
})
test('leaves only intercept part of a shower, with coverage lost upon felling and restored by regrowth',()=>{
  const {x,y}=farmTrees[0]
  const p={zone:'yard',id:'zhou',x:x+91,y,height:220}
  const cuts={},s={life:{timber:{cuts}},people:{zhou:{}},weather:{id:'flood'},minute:700,day:1}
  const rain=homeWeather(s,[p],.1)
  const first=p.rainExposure
  assert.ok(first>0&&first<rain)
  cuts['grove:'+x+':'+y]=1
  homeWeather(s,[p],.1)
  assert.equal(p.rainExposure,rain)
  s.day=220
  homeWeather(s,[p],.1)
  assert.equal(p.rainExposure,first)
})
