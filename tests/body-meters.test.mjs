import assert from 'node:assert/strict'
import {test} from 'node:test'
import {bodyReadings} from '../src/ui/body-meters.js'
import {energyLimit} from '../src/core/stamina.js'
import {vitals} from '../src/ui/paper.js'
import {loadLanguage,msg} from '../src/languages.js'

const stats={strength:74,endurance:80,health:100,energy:100,full:55,water:17,
  sleepiness:91,bladder:88,bowel:37,fatigue:42,mood:77,strain:16,cleanliness:89,
  clothing:{lining:.5,surface:1}}
const meters=Object.fromEntries(bodyReadings(stats,.31).map(item=>[item.id,item]))

test('顶栏只读直接感受，喘息和衣物湿度取真实比例，困意与肌肉疲劳分开',()=>{
  assert.deepEqual(Object.keys(meters),['health','energy','full','water','wind','fatigue',
    'sleepiness','bladder','bowel','cleanliness','wet','mood','strain'])
  assert.equal(meters.wind.value,31)
  assert.equal(meters.wet.value,58)
  for(const id of ['sleepiness','bladder','bowel','fatigue','mood','strain','cleanliness']){
    assert.equal(meters[id].value,stats[id])
  }
  assert.deepEqual(Object.values(meters).filter(m=>m.urgent).map(m=>m.id),['water','sleepiness','bladder'])
})

test('顶栏和成员册的精力以本人上限为满格，一百点不会填满体力强者的进度条',()=>{
  const limit=energyLimit(stats)
  assert.ok(limit>100)
  assert.equal(meters.energy.limit,limit)
  assert.equal(meters.energy.percent,Math.round(stats.energy*100/limit))
  assert.ok(meters.energy.percent<100)
  const full=bodyReadings({...stats,energy:limit}).find(item=>item.id==='energy')
  assert.equal(full.percent,100)
  assert.ok(vitals(stats).includes('100 / '+limit))
  assert.ok(vitals(stats).includes('--value:'+stats.energy/limit*100+'%'))
})

test('缺少旧字段时不改人物档案，补位和运动极值不会溢出',()=>{
  const legacy={energy:162,health:-10}
  for(const {value,percent,limit} of bodyReadings(Object.freeze(legacy))){
    assert.ok(value>=0&&value<=limit)
    assert.ok(percent>=0&&percent<=100)
  }
})

test('各项感受在两种语言中都有名称与增减原因',async()=>{
  for(const language of ['en-US','zh-CN']){
    assert.equal(await loadLanguage(language),language)
    for(const {id} of Object.values(meters)){
      for(const suffix of ['','.more','.less']){
        const key='bodyMeter.'+id+suffix
        assert.notEqual(msg(key),key)
        assert.equal(/\p{Script=Han}/u.test(msg(key)),language==='zh-CN',key)
      }
    }
  }
})
