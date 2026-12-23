import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {household} from '../src/core/household.js'
import {human} from '../src/core/humans.js'
import {level,porch,stops} from '../src/core/room.js'
import {lens,interest,shots} from '../src/render/lens.js'
import {language,registerPack,localize} from '../src/languages.js'

test('a controller may be assigned to any person, idle is stationary, walking is interruptible',()=>{
  for(const id of ['dad','mom','zhou','gu']){
    const h=human(id,{},[])
    assert.equal(h.person.speed,0)
    let oldAction=false
    h.go(stops.stove,()=>{oldAction=true})
    h.tick(.02)
    assert.ok(h.person.speed>0&&h.person.speed<25)
    h.go(stops.ledger)
    for(let i=0;i<400;i++)h.tick(.02)
    assert.equal(oldAction,false)
    assert.equal(h.person.speed,0)
    assert.deepEqual([h.person.x,h.person.y],stops.ledger)
  }
})
test('inhabitants progress independently, stop for conversation and resume duties',()=>{
  const world=household()
  const {dad,mom,gu}=world.people
  const records=world.all.map(()=>new Set())
  assert.deepEqual([world.player.person.x,world.player.person.y],stops.visitor)
  assert.ok(porch.walkable([gu.person.x,gu.person.y]))
  world.approach('mom',()=>{})
  world.tick(3)
  assert.equal(mom.person.focus,null,'the approach must not interrupt work from across the hall')
  for(let i=0;i<160&&mom.person.task!=='listen';i++)world.tick(.1)
  assert.equal(mom.person.task,'listen')
  for(let i=0;i<580;i++){
    world.tick(.1)
    world.all.forEach((p,j)=>{
      assert.ok((p.id==='gu'?porch:level).walkable([p.x,p.y]),p.id+' outside assigned zone')
      records[j].add(p.task)
    })
  }
  assert.ok(records[1].has('watch')&&records[1].has('warm')&&records[1].has('clean'))
  assert.ok(records[2].has('serve')&&records[2].has('carry')&&records[2].has('stir'))
  assert.ok(records[3].has('rest')&&records[3].has('look'))
  assert.equal(dad.person.focus,null)
  assert.equal(mom.person.focus,null)
})
test('no path goes through a desk, even when reversing direction',()=>{
  const corners=[[1012,572],[1180,530],[1343,609],[1258,711],[1045,711]]
  for(const start of Object.values(stops).concat(corners)){
    assert.ok(level.walkable(start),String(start))
    for(const dest of corners){
      const path=level.route(start,dest)
      assert.deepEqual(path.at(-1),dest)
      let cursor=start
      for(const p of path){
        for(let i=0;i<=30;i++)assert.ok(level.walkable(p.map((v,j)=>v+(cursor[j]-v)*i/30)))
        cursor=p
      }
    }
  }
})
test('phone discovery is independent of family disclosure, contradictions require actual testimony',()=>{
  for(const phoneFirst of [true,false]){
    const family=household()
    const brain=family.people.gu.person.memory
    const observe=()=>brain.notice(interest('counter',280,545))
    const ask=()=>brain.say('family')
    brain.say('hello',true)
    assert.equal(brain.say('contact'),undefined)
    if(phoneFirst)observe();else ask()
    assert.equal(brain.say('contact'),undefined)
    if(phoneFirst)ask();else observe()
    assert.equal(brain.topics()[0],'contact')
    assert.match(brain.say('contact').text,/这就是我女儿/)
    assert.ok(!brain.topics().includes('caught'))
    brain.say('screen')
    assert.ok(brain.topics().includes('caught'))
    assert.equal(family.people.mom.person.memory.history.length,0)
    assert.equal(family.people.dad.person.memory.history.length,0)
  }
})
test('memory deviation does not change the rig or movement style',()=>{
  const a=human('gu',{traits:[]}).person
  const b=household().people.gu.person
  assert.equal(a.height,b.height)
  assert.equal(a.id,b.id)
  assert.notEqual(a.memory.say('date').key,b.memory.say('date').key)
  assert.notEqual(a.memory.say('stand').key,b.memory.say('stand').key)
  assert.ok(b.offsets.response>a.offsets.response)
})
test('retains the point under the cursor, cuts at full orbit, bounds zoom',()=>{
  const view=lens()
  view.zoom(2.3,350,571)
  assert.deepEqual(view.point(350,571).map(Math.round),[350,571])
  view.pan(126,75)
  assert.deepEqual(view.point(476,646).map(Math.round),[350,571])
  for(const expected of ['starboard','rear','port','gu']){
    view.look('right')
    assert.equal(view.frame().shot,expected)
  }
  view.look('down');assert.equal(view.frame().shot,'counter')
  view.look('down');assert.equal(view.frame().shot,'boots')
  view.cut('mom');view.look('down');assert.equal(view.frame().shot,'mom-hands')
  for(const id of shots)assert.ok(existsSync('public/art/'+id+'.webp'))
})
test('separate character language packs fall back per line, leaving memory intact',()=>{
  const family=household()
  const brain=family.people.dad.person.memory
  brain.notice('hand')
  const key=brain.say('hand').key
  registerPack('en','father',{[key]:'A spare barn key.'})
  language('en')
  assert.equal(localize('father',key,'中文'),'A spare barn key.')
  assert.equal(localize('mother',key,'中文'),'中文')
  language('zh-CN')
  assert.equal(localize('father',key,'中文'),'中文')
  assert.equal(brain.history.length,1)
  language('zh-CN')
})

test('walking locks the support foot, lands on alternating feet and settles after a reversal',()=>{
  for(const id of ['zhou','dad','mom','gu']){
    const h=human(id,{},[]),p=h.person
    h.tick(1/90)
    let contacts=0,signs=new Set(),stationary=0
    for(const destination of [[680,750],[1220,716]]){
      h.go(destination)
      let elapsed=0
      while(p.walking&&elapsed<11){
        const prev=p.gait.legs.map(leg=>({...leg}))
        h.tick(1/90,()=>contacts++)
        const g=p.gait
        let planted=0
        g.legs.forEach((leg,i)=>{
          if(!leg.lift&&!prev[i].lift){
            assert.equal(leg.x,prev[i].x)
            assert.equal(leg.y,prev[i].y)
            planted++
          }
          assert.ok(Number.isFinite(leg.side+leg.forward))
          if(leg.lift>46)signs.add(leg.sign)
        })
        if(planted&&p.speed>96)stationary++
        elapsed+=1/90
      }
      assert.equal(p.walking,false)
      for(let i=0;i<100;i++)h.tick(1/90)
      assert.ok(p.gait.legs.every(l=>l.lift===0))
      assert.ok(p.gait.velocity<.01)
    }
    assert.equal(signs.size,2)
    assert.ok(contacts>12&&stationary>380)
  }
})

test('father transfers his weight out of the chair before walking',()=>{
  const h=household()
  const dad=h.people.dad.person
  h.tick(dad.profile.routine[0].seconds*dad.actionStyle.duration-.06)
  assert.equal(dad.gait.seat,1)
  const x=dad.x
  h.tick(.35)
  assert.ok(dad.gait.seat>0&&dad.gait.seat<.5)
  assert.equal(dad.x,x)
  h.tick(1.1)
  assert.ok(dad.gait.seat<.01)
  assert.ok(dad.x<x)
})
