import test from 'node:test'
import assert from 'node:assert/strict'
import {plan} from '../src/core/navigation.js'

const floor=[[0,0],[100,0],[100,100],[0,100]]
const table=[[40,40],[60,40],[60,60],[40,60]]
const hall=plan(floor,[table])

test('脚点贴边允许原有误差，点击桌内仍取相同一侧的最近可达点',()=>{
  assert.ok(hall.walkable([40.0009,50]))
  assert.ok(!hall.walkable([40.0011,50]))
  assert.ok(hall.walkable([50,40.0008]))
  assert.ok(!hall.walkable([50,40.0009]))
  assert.ok(!hall.clear([-1,50],[10,50]))
  assert.ok(hall.clear([10,40],[90,40]))
  assert.ok(!hall.clear([10,40.01],[90,40.01]))
  assert.deepEqual(hall.nearest([50,50]),[60,50])
  assert.deepEqual(hall.route([10,50],[50,50]),[[40,40],[60,40],[60,50]])
})

test('行人占用一侧时绕行，行人离开后恢复等长路线的原有顺序',()=>{
  const from=[10,50],to=[90,50]
  const occupied={corners:[[50,50],[55,65]],clear:(a,b)=>a[1]>41&&b[1]>41}
  const expected=[[40,40],[60,40],to]
  assert.deepEqual(hall.route(from,to),expected)
  assert.deepEqual(hall.route(from,to,occupied),[[40,60],[60,60],to])
  assert.deepEqual(hall.route(from,to,{corners:[],clear:()=>false}),null)
  assert.deepEqual(hall.route(from,to),expected)
})

test('长路上很窄的障碍物仍然挡路，不能只检查中点',()=>{
  const lane=plan([[0,0],[13000,0],[13000,100],[0,100]],[
    [[12000,40],[12002,40],[12002,60],[12000,60]]
  ])
  const from=[10,50],to=[12990,50]
  assert.ok(!lane.clear(from,to))
  assert.deepEqual(lane.route(from,to),[[12000,40],[12002,40],to])
})
