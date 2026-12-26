import test from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {checkpoint,restoreWorld} from '../src/core/checkpoint.js'
import {backupPrefix,exportSaves,prepareTransfer,parseTransfer,importSaves} from '../src/ui/save-exchange.js'

const auto='pineveil.v1.auto',manual='pineveil.v1.manual',collection='pineveil.v1.collection'

function snapshot(seed){
  const world=newHousehold(seed)
  const state=estate(world)
  initLife(state,world)
  return JSON.stringify(checkpoint(state,world,{box:{},soup:{}},{}))
}
function storage(initial={}){
  const values=new Map(Object.entries(initial))
  return {values,getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)}
}
const existing=snapshot(123),incoming=snapshot(456)
const source=storage({[auto]:incoming,[manual]:existing,[collection]:'["first","second"]','other-game':'private'})
const file=JSON.stringify(exportSaves(source))

test('legacy save restores after a transfer without altering the input snapshot',()=>{
  assert.ok(!file.includes('private'))
  const data=parseTransfer(file)
  assert.equal(JSON.stringify(data.auto),incoming)
  assert.ok(restoreWorld(structuredClone(data.manual)).people.gu)
  const old=structuredClone(data)
  delete old.auto.energyReserve
  assert.equal(parseTransfer(JSON.stringify(old)).auto.energyReserve,undefined)
})

test('keep conflicting slot by default, merge discoveries and back up before explicit replacement',()=>{
  const target=storage({[auto]:existing,[collection]:'["kept","first"]'})
  const rows=prepareTransfer(parseTransfer(file),target)
  assert.deepEqual(rows.map(r=>r.conflict),[true,false,false])
  assert.equal(importSaves(rows,target),false)
  assert.equal(importSaves(rows.filter(row=>!row.conflict),target),true)
  assert.equal(target.getItem(auto),existing)
  assert.equal(target.getItem(manual),existing)
  assert.deepEqual(exportSaves(target).collection,['kept','first','second'])
  assert.equal(importSaves([rows[0]],target,true),true)
  assert.equal(target.getItem(auto),incoming)
  const backup=[...target.values.keys()].find(k=>k.startsWith(backupPrefix))
  assert.equal(JSON.stringify(parseTransfer(target.getItem(backup)).auto),existing)
})

test('reject malformed saves, changed browser slots and interrupted writes',()=>{
  assert.throws(()=>parseTransfer(file.replace('"version":1','"version":0')))
  assert.throws(()=>parseTransfer(file.replace('first','<script>')))
  assert.throws(()=>parseTransfer('{"__proto__":{}}'))
  const target=storage()
  const rows=prepareTransfer(parseTransfer(file),target)
  target.setItem(auto,existing)
  assert.equal(importSaves(rows,target,true),false)
  assert.equal(target.getItem(auto),existing)
  target.removeItem(auto)
  const write=target.setItem
  target.setItem=(k,v)=>{if(k===manual)throw Error('quota');write(k,v)}
  assert.throws(()=>importSaves(rows,target),/quota/)
  assert.equal(target.values.size,0)
})
