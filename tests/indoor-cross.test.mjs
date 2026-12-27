import test from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {moveZone} from '../src/core/grounds.js'
import {level} from '../src/core/room.js'
import {updateDoors} from '../src/core/doorways.js'
import {passageStatus} from '../src/core/room-sight.js'
import {bathroomEntry as entry} from '../src/core/estate-layout.js'
import {bathroomPassage as door} from '../src/core/wash-layout.js'
import {feet,walkY} from '../src/core/walk-plane.js'
import {useCare} from '../src/ui/bath.js'

const foyer=[1120,384]
const local=p=>door.local(p.x,feet(p))
function threshold(out){
  const [x,y]=door.point(0,out)
  return [x,walkY(x,y,'hall')]
}

function home(at){
  const w=newHousehold(3),s=estate(w),p=w.player.person
  initLife(s,w)
  moveZone(w.player,'hall',at,1)
  assert.deepEqual([p.x,p.y],at)
  return {p,s,w}
}

function cross({s,w,p},enter){
  let arrived=false,passed=false
  useCare(s,w,'indoor','care-cross',{},point=>{
    assert.ok(level.walkable(point))
    return w.player.go(point,()=>{arrived=true})
  })
  for(let i=0;i<1200&&!arrived;i++){
    updateDoors(s,w)
    const before=local(p)[1]
    w.player.tick(1/60)
    const [u,v]=local(p)
    if(Math.abs(u)<door.width/2&&(enter?before>=0&&v<0:before<0&&v>=0)){
      assert.equal(passageStatus(door,p),2)
      passed=true
    }
  }
  assert.ok(arrived&&passed,'应穿过实际门洞并抵达可走的落脚点')
  if(enter)assert.ok(local(p)[1]<0)
  else assert.deepEqual([p.x,p.y],entry.at)
}

test('公卫从门厅和门槛外进入，从门内走出，队列不妨碍离开',()=>{
  for(const at of [foyer,entry.at,threshold(12)]){
    const room=home(at)
    cross(room,true)
    room.s.life.plan.indoorQueue=['mom']
    cross(room,false)
  }
})

test('公卫从镜子、马桶和浴缸旁均能通过门洞回到厅内',()=>{
  for(const at of [entry.mirror,entry.toilet,entry.tub,threshold(-12)])cross(home(at),false)
})

test('公卫占用或排队时，门厅和门槛外均不能误触离开或进入',t=>{
  const toast={hidden:true}
  globalThis.document={getElementById:()=>toast}
  t.after(()=>{delete globalThis.document})
  t.mock.method(globalThis,'setTimeout',()=>0)
  for(const at of [foyer,entry.at,threshold(12)]){
    for(const state of [{indoor:{id:'mom'}},{indoorQueue:['dad']}]){
      const {s,w,p}=home(at)
      Object.assign(s.life.plan,state)
      toast.hidden=true
      useCare(s,w,'indoor','care-cross',{},()=>assert.fail('有人使用时不应安排移动'))
      assert.equal(toast.hidden,false)
      assert.deepEqual([p.x,p.y],at)
    }
  }
})
