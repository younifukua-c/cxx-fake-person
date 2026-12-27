import {test} from 'node:test'
import assert from 'node:assert/strict'
import {visitPanels} from '../src/ui/visit-panels.js'
import {placeOptions} from '../src/ui/place-options.js'

function setup(t){
  const line={hidden:true},aside={hidden:true,querySelector:()=>null}
  const choices={dataset:{},style:{setProperty(){}},classList:{toggle(){},remove(){}}}
  const nodes={'#line':line,'#aside':aside,'#choices':choices}
  const previous=globalThis.document
  globalThis.document={querySelector:key=>nodes[key]}
  t.after(()=>{
    if(previous)globalThis.document=previous
    else delete globalThis.document
  })
  let clock=0
  const panels=visitPanels(()=>clock,()=>{})
  return {panels,line,aside,advance(n){clock+=n;panels.expire(true)}}
}

test('closing questions clears only the active menu, keeping speech on the simulation clock',t=>{
  const {panels,line,advance}=setup(t)
  const row={topic:'arrival'}
  panels.speak('你好','来客',{duration:4})
  panels.openBook('talk',{left:false,x:12},()=>new Map([['ask-arrival',row]]))
  assert.equal(panels.question('ask-arrival'),row)
  panels.hidePanel()
  assert.equal(panels.question('ask-arrival'),undefined)
  assert.equal(panels.occupied,false)
  assert.equal(panels.justSpoke,true)
  advance(3)
  assert.equal(line.hidden,false)
  advance(2)
  assert.equal(line.hidden,true)
  assert.equal(panels.justSpoke,true)
  advance(2)
  assert.equal(panels.justSpoke,false)
})

test('the departure wait replaces the note timer without leaking to another session',t=>{
  const {panels,aside,advance}=setup(t)
  panels.note('登记','查看')
  assert.equal(aside.hidden,false)
  panels.departing()
  advance(3)
  assert.equal(panels.canLeave,false)
  advance(1)
  assert.equal(panels.canLeave,true)
  assert.equal(aside.hidden,true)
  assert.equal(visitPanels(()=>0,()=>{}).canLeave,true)
})

test('place options are resolved from the current meal and tools on every visit',()=>{
  let meal,waiting=true
  const services={water:{options:()=>[{id:'cup'}]},meal:()=>meal,
    gatePending:()=>waiting,work:{options:()=>[{id:'work'}]}}
  const ids=place=>placeOptions(place,{}, {},services).map(o=>o.id)
  assert.deepEqual(ids('gate'),['gate','run','work'])
  assert.deepEqual(ids('map'),['use','cup'])
  waiting=false
  meal={dish:'soup'}
  assert.deepEqual(ids('gate'),['work'])
  assert.deepEqual(ids('map'),['eat','use','cup'])
  assert.deepEqual(ids('well'),['cup'])
})
