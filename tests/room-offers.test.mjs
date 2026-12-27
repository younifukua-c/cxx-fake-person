import test from 'node:test'
import assert from 'node:assert/strict'
import {doorOffer,homeOffer,placeOffer,pinOffer,selfOffer,spiceOffer} from '../src/ui/room-offers.js'

test('地点本身、不可见物件、失去视野的旧气泡都不能发出指令',()=>{
  let visible=false
  const life={inspect:assert.fail,menu:{known:()=>true,hiddenByWall:()=>false,
    shown:()=>visible,choices:()=>[{id:'use',label:'取用'}]}}
  assert.equal(placeOffer(life,{},'drawer'),undefined)
  visible=true
  for(const id of ['exit','home','barn','pen']){
    assert.equal(placeOffer(life,{},id),undefined)
    assert.equal(pinOffer({dataset:{site:id}},life,{}),undefined)
  }
  const drawer=placeOffer(life,{},'drawer')
  visible=false
  drawer.rows[0].run()
})

test('只展开实际可选动作，保留需要确认的步骤，不在经过时结算',()=>{
  const calls=[]
  const life={inspect:(...args)=>calls.push(args),menu:{
    known:()=>true,shown:()=>true,hiddenByWall:()=>false,choices:()=>[
      {id:'chores',children:[{id:'boil'},{id:'done',done:true}]},
      {id:'leave',children:[{id:'confirm'},{id:'cancel'}]},
      {id:'busy',blocked:true,children:[{id:'skip'}]}]}}
  const hit=placeOffer(life,{},'stove')
  assert.deepEqual(hit.rows.map(a=>a.id),['boil','leave'])
  assert.deepEqual(calls,[])
  hit.rows[0].run()
  assert.deepEqual(calls,[['stove',null,'boil','chores']])
})

test('同一把手对应当前开合状态，点击把手与点击气泡使用同一个动作',()=>{
  const actions=[]
  const farm={operate:(...args)=>actions.push(args)}
  for(const id of ['front','gate','barn']){
    const anchor=[11,13]
    for(const open of [true,false]){
      const hit=doorOffer({id,open,anchor},farm)
      assert.equal(hit.rows.length,1)
      assert.equal(hit.rows[0].label,open?'关门':'开门')
      assert.equal(hit.rows[0].run,hit.tap)
      assert.deepEqual(hit.anchor,anchor)
      assert.equal(actions.length,0)
      hit.tap()
      assert.deepEqual(actions.pop(),[id,open])
    }
  }
})

test('灯、自己和单瓶调味料的动作分别取决于实物状态，拿瓶不会自动加料',()=>{
  const light=on=>homeOffer({kind:'light',part:'switch',on},assert.fail)
  assert.equal(light(false).rows[0].id,'switchOn')
  assert.equal(light(true).rows[0].id,'switchOff')
  const self=selfOffer({ownActions:add=>add('torch','手电筒',assert.fail)},{on:true})
  assert.equal(self.rows[0].glyph,'torchOff')
  const calls=[],s={life:{pantry:{}}}
  const offer=()=>spiceOffer(s,{},{id:'pepper',x:2,y:3},{takeJar:(...args)=>calls.push(args)})
  const bottle=offer()
  assert.deepEqual(calls,[])
  assert.equal(bottle.rows.length,1)
  bottle.tap()
  assert.deepEqual(calls,[['pepper','spice-take-pepper']])
  s.life.pantry.held='pepper'
  assert.equal(offer().rows[0].id,'spice-return-pepper')
})
