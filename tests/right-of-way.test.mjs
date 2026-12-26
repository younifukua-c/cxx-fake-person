import test from 'node:test'
import assert from 'node:assert/strict'
import {human} from '../src/core/humans.js'
import {plan} from '../src/core/navigation.js'
import {depth} from '../src/core/gait.js'
import {feet} from '../src/core/walk-plane.js'
import {deferRetreat,waitsForOther,yieldsFirst} from '../src/core/right-of-way.js'

const hall=[[0,480],[1100,480],[1100,820],[0,820]]
function pass({seed=1,courtesy=[50,50],reverse=false,offset=0,door=0,wall=false,unaware=false}={}){
  const obstacles=door?[
    [[460,480],[590,480],[590,650-door],[460,650-door]],
    [[460,820],[590,820],[590,650+door],[460,650+door]]
  ]:wall?[[[330,820],[710,820],[710,657],[330,657]]]:[]
  const area=plan(hall,obstacles),occupants=[]
  const start=[200,650],end=[840,650+offset]
  const a=human('zhou',{seed,area,start,heading:0,occupants},[])
  const b=human('mom',{seed,area,start:end,heading:Math.PI,occupants},[])
  const p=a.person,q=b.person
  occupants.push(p,q)
  for(const [i,who] of occupants.entries())who.nature={pace:50,laziness:0,politeness:courtesy[i]}
  if(unaware)q.gaze=0
  const arrived=[0,0],right=[0,0],left=[0,0],yielded=new Set()
  let nearest=Infinity
  a.go([end[0],start[1]],()=>arrived[0]++)
  b.go([start[0],end[1]],()=>arrived[1]++)
  const order=reverse?[b,a]:[a,b]
  for(let i=0;i<1800&&(!arrived[0]||!arrived[1]);i++){
    for(const h of order){
      const who=h.person,from=[who.x,who.y]
      h.tick(1/90)
      assert.ok(area.clear(from,[who.x,who.y]),'退让和接回原路都不能穿墙')
      if(who.yielding)yielded.add(who.id)
      const k=who===p?0:1,side=k===0?p.y-start[1]:end[1]-q.y
      right[k]=Math.max(right[k],side)
      left[k]=Math.max(left[k],-side)
      nearest=Math.min(nearest,Math.hypot(p.x-q.x,(feet(p)-feet(q))/depth))
    }
  }
  assert.deepEqual(arrived,[1,1])
  assert.deepEqual([p.x,p.y,q.x,q.y],[end[0],start[1],start[0],end[1]])
  assert.ok(nearest>78,'让路时肩膀仍需留有空间')
  return {right,left,yielded:[...yielded]}
}

test('迎面即使稍微错开也先各自靠右，更礼貌者多让一点',()=>{
  for(const reverse of [false,true]){
    const {left,right,yielded}=pass({reverse,courtesy:[10,90],offset:25})
    assert.deepEqual(left,[0,0])
    assert.ok(right[0]>5&&right[1]>right[0])
    assert.deepEqual(yielded,[])
  }
})

test('墙边只有一侧可走，看到对方的人改从左绕，不强迫背对者挪位置',()=>{
  const {right,left}=pass({wall:true,unaware:true})
  assert.ok(left[0]>30&&left[1]===0)
  assert.deepEqual(right,[0,0])
  const mutual=pass({wall:true})
  assert.deepEqual(mutual.left,[0,0])
  assert.ok(mutual.right[0]===0&&mutual.right[1]>30)
})

test('窄门无法并行时更礼貌者退让，不受谁先更新影响，两人继续原定路线',()=>{
  for(const reverse of [false,true])for(const door of [8,12,18]){
    assert.deepEqual(pass({reverse,door,courtesy:[10,90]}).yielded,['mom'])
    assert.deepEqual(pass({reverse,door,courtesy:[90,10]}).yielded,['zhou'])
  }
})

test('礼貌相同时按独立种子选择，交换更新顺序或重演不改变同一相遇',()=>{
  const choices=new Set()
  for(const seed of [0,9]){
    const first=pass({seed,door:12}).yielded
    assert.equal(first.length,1)
    assert.deepEqual(pass({seed,door:12,reverse:true}).yielded,first)
    assert.deepEqual(pass({seed,door:12}).yielded,first)
    choices.add(first[0])
  }
  assert.equal(choices.size,2)
})

test('首选一方无合法退路就交换优先权，改点后重新判断',()=>{
  const a={id:'a',walking:true,blocker:'b',goal:[80,2],x:2,y:2,nature:{politeness:90}}
  const b={id:'b',walking:true,blocker:'a',goal:[2,2],x:80,y:2,nature:{politeness:10}}
  assert.ok(yieldsFirst(a,b)&&!yieldsFirst(b,a))
  assert.ok(waitsForOther(b,a)&&!waitsForOther(a,b))
  assert.ok(deferRetreat(a,b,undefined,150))
  assert.ok(!waitsForOther(b,a))
  b.goal=[2,30]
  assert.ok(waitsForOther(b,a))
  assert.ok(deferRetreat(a,b,250,150))
  assert.ok(!waitsForOther(b,a))
  assert.ok(deferRetreat(b,a,270,150))
  assert.ok(!deferRetreat(a,b,250,150))
  assert.ok(waitsForOther(b,a))
  a.walking=false
  assert.ok(!waitsForOther(b,a))
})
