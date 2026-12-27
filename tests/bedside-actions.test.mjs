import test from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate,decision} from '../src/core/estate.js'
import {assign,rationShortfall} from '../src/core/provisions.js'
import {initLife} from '../src/core/daily-life.js'
import {syncPeople} from '../src/core/checkpoint.js'
import {bedroomItems} from '../src/core/bedroom-layout.js'
import {choicesFor} from '../src/core/conversation.js'
import {bedroomMenu} from '../src/ui/bedroom.js'
import {nightPlan} from '../src/ui/reports.js'
import {expansion,roster} from '../src/ui/operations.js'
import {loadLanguage,msg} from '../src/languages.js'

function home(){
  const w=newHousehold(3),s=estate(w)
  initLife(s,w)
  return {s,w,hero:w.player.person}
}
test('a shortage warns before bed without consuming stock, disclosing hidden stats or blocking sleep',()=>{
  const {s}=home()
  s.stock.water=0
  s.stock.food=0
  s.people.dad.rations=false
  s.life.plan={portions:['mom']}
  assert.deepEqual(rationShortfall(s),{water:2,food:1})
  const shortage=nightPlan(s)
  assert.match(shortage,/data-ration-gap/)
  assert.match(shortage,/data-cmd="sleep"/)
  s.stock.water=2;s.stock.food=1
  assert.doesNotMatch(nightPlan(s),/data-ration-gap/)
  assert.equal(s.stock.water,2)
})

test('bedside plans open on arrival, keep weather visible and allow a pending visitor',async()=>{
  const {s,w,hero}=home()
  let arrival
  const opened=[]
  const menu=bedroomMenu(s,w,{open:(...args)=>opened.push(args),stowCamera:()=>true},(at,done)=>{
    assert.deepEqual(at,bedroomItems.ownBed.at)
    arrival=done
  })
  for(const locale of ['en-US','zh-CN']){
    assert.equal(await loadLanguage(locale),locale)
    const options=menu.options('ownBed')
    assert.deepEqual(options.map(row=>row.id),['sleep','plan','selfDuty'])
    assert.ok(options.every(row=>!row.blocked&&!row.label.startsWith('bedroom.')))
    assert.deepEqual(menu.options('familyBed').map(row=>row.id),['sleep'])
    const summary=nightPlan(s)
    assert.ok(summary.includes(msg('management.waiting')))
    assert.match(summary,/data-cmd="sleep"/)
    assert.match(summary,/data-cmd="evening"/)
    assert.doesNotMatch(summary,/data-cmd="(decide|page jobs)"/)
  }
  assert.equal(menu.choose('familyBed','selfDuty'),false)
  assert.ok(menu.choose('ownBed','selfDuty'))
  assert.deepEqual(opened,[])
  arrival()
  assert.deepEqual(opened,[['jobs',hero.id]])
  s.weather={id:'frost',prepared:false}
  assert.equal(menu.options('ownBed')[1].hint,msg('management.hazard.frost'))
  assert.ok(menu.choose('ownBed','plan'))
  arrival()
  assert.deepEqual(opened.at(-1),['night',hero.id])
  hero.cupId='cup1'
  assert.ok(menu.options('ownBed').slice(0,2).every(row=>row.blocked))
})
test('duty is a conversation with a resident, never a remote household selector',()=>{
  const {s,w,hero}=home()
  const offered=(id,room=true)=>choicesFor(s,hero,w.people[id].person,{room}).some(row=>row.id==='life-duty')
  assert.equal(offered('gu'),false)
  assert.equal(offered('dad'),true)
  assert.equal(offered('mom',false),false)
  assert.ok(decision(s,'admit'))
  assert.equal(offered('gu'),true)
  assert.match(roster(s,'mom',hero.id),/data-cmd="job cook"/)
  assert.doesNotMatch(roster(s,'mom',hero.id),/data-cmd="person /)
  s.land.push('well')
  assert.doesNotMatch(expansion(s),/data-cmd="page jobs"/)
  assert.ok(assign(s,'gu','isolate'))
  syncPeople(s,w)
  assert.ok(w.people.gu.person.absent)
  assert.match(roster(s,hero.id,hero.id),/data-cmd="release gu"/)
  assert.doesNotMatch(roster(s,'mom',hero.id),/data-cmd="release gu"/)
})
