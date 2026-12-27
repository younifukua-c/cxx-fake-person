import assert from 'node:assert/strict'
import {test} from 'node:test'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {checkpoint,restoreWorld} from '../src/core/checkpoint.js'
import {setPersonControl} from '../src/core/person-controls.js'
import {remember} from '../src/core/recollections.js'
import {question,inspectSite,compareBoots} from '../src/core/inquiry.js'
import {think} from '../src/core/reflection.js'

function game(iq=121){
  const w=newHousehold(0),s=estate(w)
  initLife(s,w)
  const p=w.player.person
  assert.ok(setPersonControl(s,p,'iq',iq))
  s.day=2
  const c={day:1,outcome:'damage',heard:[],accounts:{
    dad:{asked:0,place:'hall',repeat:'store',seen:[],sound:''},
    mom:{asked:0,place:'kitchen',repeat:'kitchen',seen:[],sound:'glass'}
  }}
  s.cases.push(c)
  return {s,w,p,c,ponder:()=>think(s,p),ask:id=>assert.ok(question(s,1,id))}
}

function hide(target,...keys){
  for(const key of keys)Object.defineProperty(target,key,{get(){assert.fail('读取未获知字段 '+key)}})
}

test('不读真相、未问内容、未复问的第二答复、未来或未查物证，思考不会代为调查',()=>{
  const {s,c,ponder,ask}=game()
  hide(c,'source','victim','outcome','noise','place','time','track','traces')
  hide(c.accounts.mom,'place','seen','sound','repeat','tread')
  hide(c.accounts.dad,'repeat','tread')
  hide(s.people.dad,'traits')
  const future={day:3}
  hide(future,'accounts','heard')
  s.cases.unshift(future)
  ask('dad')
  for(let i=0;i<8;i++)assert.doesNotMatch(ponder(),/第1夜|仓库|母亲|父亲|玻璃/)
  assert.equal(c.accounts.dad.asked,1)
  assert.equal(c.accounts.mom.asked,0)
  assert.equal(c.examined,undefined)
})

test('智力沿用 120 分界，复问后才提醒改口，案卷和发现记录保持不变',()=>{
  const {s,c,p,ponder,ask}=game(120)
  ask('dad')
  ask('dad')
  assert.doesNotMatch(ponder(),/父亲/)
  assert.ok(setPersonControl(s,p,'iq',121))
  const before=structuredClone([c,s.discoveries,s.journal,s.life.memories])
  assert.match(ponder(),/第1夜.*父亲.*客厅.*仓库/)
  assert.doesNotMatch(ponder(),/父亲/)
  assert.deepEqual([c,s.discoveries,s.journal,s.life.memories],before)
})

test('先回忆亲耳听到的事，再联想证据，最后核对两次说法，低档不会消耗未发现的线索',()=>{
  const {s,c,p,ponder,ask}=game(99)
  c.heard.push({type:'glass',gain:.2})
  ask('dad')
  ask('dad')
  assert.doesNotMatch(ponder(),/第1夜/)
  assert.ok(setPersonControl(s,p,'iq',100))
  assert.match(ponder(),/玻璃碎裂声.*分不出是谁/)
  assert.doesNotMatch(ponder(),/第1夜/)
  assert.ok(setPersonControl(s,p,'iq',110))
  assert.match(ponder(),/玻璃碎裂声.*父亲说没听到/)
  assert.doesNotMatch(ponder(),/父亲先说/)
  assert.ok(setPersonControl(s,p,'iq',121))
  assert.match(ponder(),/父亲先说/)
})

test('两个人都开口后才核对相遇地点，优先于听到的声响，不把听力差异当成说谎',()=>{
  const {c,ask,ponder}=game()
  c.accounts.dad.seen=['mom']
  ask('dad')
  assert.doesNotMatch(ponder(),/母亲|厨房/)
  ask('mom')
  c.heard.push({type:'glass',gain:.15})
  assert.match(ponder(),/父亲.*客厅.*母亲.*厨房/)
  const heard=ponder()
  assert.match(heard,/玻璃碎裂声.*父亲说没听到/)
  assert.doesNotMatch(heard,/说谎|凶手|真凶|伪人/)
  assert.doesNotMatch(ponder(),/玻璃碎裂声/)
})

test('只听到脚步时不会附会来源，事后问到不同说法仍能获得新提示',()=>{
  const {c,ask,ponder}=game()
  c.heard.push({type:'steps',gain:.03})
  const first=ponder()
  assert.match(first,/脚步声/)
  assert.doesNotMatch(first,/父亲|母亲|客厅|厨房/)
  assert.doesNotMatch(ponder(),/脚步声/)
  ask('dad')
  assert.match(ponder(),/脚步声.*父亲说没听到/)
})

test('线索优先时仍记下真实体验，调低智商后能继续使用教学',()=>{
  const {s,p,c,ponder}=game()
  remember(s,p.id,'dad','核验约定','check')
  c.heard.push({type:'help',gain:.3},{type:'gun',gain:.5})
  assert.match(ponder(),/呼救声/)
  assert.equal(s.people[p.id].selfKnowledge.iq.experienced,s.day)
  assert.ok(setPersonControl(s,p,'iq',85))
  assert.match(ponder(),/照照镜子/)
  assert.ok(setPersonControl(s,p,'iq',121))
  assert.match(ponder(),/枪声/)
})

test('脚印需查现场和实际核对鞋底，磨损鞋纹不算同纹，不从人物资料推测鞋纹',()=>{
  const {s,c,ask,ponder}=game()
  Object.assign(c,{track:'block',traces:3})
  ask('dad')
  assert.doesNotMatch(ponder(),/方块纹|脚印/)
  assert.ok(inspectSite(c))
  assert.match(ponder(),/脚印互相叠/)
  assert.doesNotMatch(ponder(),/方块纹/)
  assert.ok(compareBoots(s,c,'dad'))
  assert.match(ponder(),/父亲.*方块纹.*谁也穿/)
  ask('mom')
  c.track=c.accounts.mom.tread='unknown'
  assert.doesNotMatch(ponder(),/鞋底|脚印/)
})

test('已提示过的矛盾和场景教学轮转位置随原档恢复，原档中途取得的新证词仍可推理',()=>{
  const {s,w,c,p,ask,ponder}=game()
  c.accounts.dad.seen=['mom']
  ask('dad')
  ask('dad')
  assert.match(ponder(),/父亲先说/)
  const first=ponder()
  const save=JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))
  const loaded=restoreWorld(save),next=()=>think(save.estate,loaded.player.person)
  const second=ponder()
  assert.notEqual(first,second)
  assert.equal(next(),second)
  ask('mom')
  assert.ok(question(save.estate,1,'mom'))
  const clue=next()
  assert.match(clue,/母亲.*厨房/)
  assert.equal(clue,ponder())
  assert.deepEqual(save.estate.people[p.id].reflection,s.people[p.id].reflection)
})

test('思考保留本人经历，不能借家人、卧床、如厕或失效对象观察隐私，重复点击不刷经历',()=>{
  const {s,w,p,ponder}=game(100)
  const snapshot=structuredClone(s)
  assert.equal(think(s,w.people.dad.person),'')
  assert.equal(think(s,null),'')
  assert.equal(think(s,newHousehold(1).player.person),'')
  p.private=true
  assert.equal(ponder(),'')
  p.private=false
  p.bed=true
  assert.equal(ponder(),'')
  p.bed=false
  assert.deepEqual(s,snapshot)
  remember(s,p.id,null,'脚步声','heard')
  assert.match(ponder(),/耳力/)
  const row=structuredClone(s.people[p.id].selfKnowledge)
  assert.equal(row.hearing.experienced,s.day)
  p.feedCarry='hay'
  assert.match(ponder(),/牛槽/)
  assert.deepEqual(s.people[p.id].selfKnowledge,row)
})
