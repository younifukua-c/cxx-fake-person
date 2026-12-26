import assert from 'node:assert/strict'
import {test} from 'node:test'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {gardenState} from '../src/core/garden.js'
import {sceneryControls,setSceneryControl} from '../src/core/scenery-controls.js'
import {lightWanted} from '../src/core/lamp-use.js'
import {fruitTrees,fruitStage,pickFruit,treeStand} from '../src/core/orchard.js'
import {treeGrowth,woodType} from '../src/core/timber.js'
import {wildflowers,flowerState} from '../src/core/wildflowers.js'
import {homeWeather} from '../src/core/home-gear.js'
import {moveZone} from '../src/core/grounds.js'

function scene(){
  const w=newHousehold(5),s=estate(w)
  initLife(s,w)
  const set=(key,value)=>setSceneryControl(s,[],key,value)
  const get=key=>sceneryControls(s,[]).find(row=>row.key===key)?.value
  return {s,w,set,get}
}

test('每盏灯按实际开关编号覆盖和解除，查看不改旧档，重复灯只列一次',()=>{
  const {s}=scene()
  const wick={id:'wick:40:76:115',kind:'light',zone:'hall',x:40,y:76,candle:true,on:false}
  const bulb={...wick,candle:false,id:'lamp:60:31:98',washroom:true}
  const fixtures=[wick,bulb,bulb]
  const before=JSON.stringify(s)
  const list=sceneryControls(s,fixtures)
  assert.equal(list.length,new Set(list.map(v=>v.key)).size)
  assert.equal(list.filter(v=>v.group==='照明').length,2)
  assert.equal(JSON.stringify(s),before)
  const key='switch:'+wick.id
  assert.ok(setSceneryControl(s,fixtures,key,'on'))
  assert.equal(lightWanted(wick,s.life,[],.7),true)
  assert.equal(lightWanted(bulb,s.life,[],.7),false)
  assert.ok(setSceneryControl(s,fixtures,key,'auto'))
  assert.equal(lightWanted(wick,s.life,[],.7),false)
  assert.equal(Object.hasOwn(s.life.switches,wick.id),false)
  assert.equal(setSceneryControl(s,[],key,'on'),false)
})

test('复原自动后灯随实际占用变化，强制关闭可读档且不干扰其他灯',()=>{
  const {s}=scene()
  const wash={id:'lamp:61:30:97',kind:'light',zone:'hall',washroom:true,x:61,y:30}
  const barn={id:'lamp:400:45:75',kind:'light',zone:'yard',barn:true,x:400,y:45}
  const lights=[wash,barn],people=[{id:'guest',zone:'hall'}]
  s.life.plan.indoor={id:'guest'}
  const on=light=>lightWanted(light,s.life,people,.5)
  const toggle=(light,mode)=>setSceneryControl(s,lights,'switch:'+light.id,mode)
  assert.ok(on(wash))
  assert.ok(toggle(wash,'off'))
  assert.ok(toggle(barn,'on'))
  s.life=JSON.parse(JSON.stringify(s.life))
  assert.ok(!on(wash)&&on(barn))
  assert.ok(toggle(wash,'auto'))
  assert.ok(on(wash)&&on(barn))
  delete s.life.plan.indoor
  assert.ok(!on(wash)&&on(barn))
  assert.ok(toggle(barn,'auto'))
  assert.ok(!on(barn))
})

test('六棵果树各自生长、结果和更新，改成熟度不复活已摘果或增减库存',()=>{
  const {s,w,get,set}=scene()
  const stocks={...s.stock}
  const {life}=s
  for(const tree of fruitTrees){
    const age='age:'+tree.id,crop='fruit:'+tree.id
    const days=woodType(tree)[1]
    const first=tree.fruit[0]
    assert.equal(get(age),days)
    assert.ok(set(age,0))
    assert.equal(treeGrowth(life,s.day,tree),0)
    assert.ok(set(crop,'ripe'))
    assert.equal(fruitStage(life,s.day,first),'gone')
    assert.ok(set(age,Math.floor(days/2)))
    assert.ok(treeGrowth(life,s.day,tree)>0&&treeGrowth(life,s.day,tree)<.85)
    assert.ok(set(age,days))
    assert.equal(treeGrowth(life,s.day,tree),1)
    assert.ok(tree.fruit.every(f=>fruitStage(life,s.day,f)==='ripe'))
    assert.ok(set(crop,'overripe'))
    assert.equal(fruitStage(life,s.day,first),'overripe')
    assert.ok(set(crop,'natural'))
    assert.ok(tree.fruit.some(f=>fruitStage(life,s.day,f)==='green'))
  }
  assert.deepEqual(s.stock,stocks)
  assert.ok(life.orchard.revision>0&&life.timber.revision>0)
  const tree=fruitTrees[0],f=tree.fruit[0]
  const cropLabel=()=>sceneryControls(s,[]).find(r=>r.key==='fruit:fuji').label
  set('fruit:fuji','ripe')
  assert.ok(cropLabel().endsWith(tree.fruit.length+'/'+tree.fruit.length))
  moveZone(w.player,'yard',treeStand(tree,f),0)
  const p=w.player.person
  p.climbing=tree.id
  assert.ok(pickFruit(s,p,f.id).ok)
  set('fruit:fuji','green')
  set('fruit:fuji','ripe')
  assert.equal(fruitStage(life,1,f),'picked')
  assert.ok(cropLabel().endsWith((tree.fruit.length-1)+'/'+(tree.fruit.length-1)))
  assert.equal(fruitStage(JSON.parse(JSON.stringify(life)),2,f),'gone')
  s.day++
  assert.equal(get('fruit:fuji'),'natural')
  set('age:fuji',0)
  assert.ok(cropLabel().endsWith('暂无挂果'))
})

test('旧档虫卵遵循实际迁移规则，小数湿度和长势可精确归零或补满',()=>{
  const {s,get,set}=scene()
  const bed=gardenState(s).beds[3]
  delete bed.eggs
  Object.assign(bed,{pest:true,moisture:99.61,growth:98.9,wiped:[1]})
  assert.equal(get('eggs:3'),'yes')
  assert.equal(Object.hasOwn(bed,'eggs'),false)
  assert.equal(get('moisture:3'),99)
  assert.ok(set('eggs:3','no'))
  assert.equal(gardenState(s).beds[3].eggs,false)
  assert.equal(bed.pest,true)
  assert.ok(set('moisture:3',100))
  assert.equal(bed.moisture,100)
  assert.deepEqual(bed.wiped,[])
  assert.ok(set('growth:3',98))
  assert.equal(bed.growth,98)
  bed.growth=bed.moisture=.4
  assert.ok(set('growth:3',0)&&set('moisture:3',0))
  assert.equal(bed.growth,0)
  assert.equal(bed.moisture,0)
})

test('菜畦随作物展示可调项，已移除的控件不改下一批作物，花按采摘或折断天数再生',()=>{
  const {s,w,set,get}=scene()
  const {beds}=gardenState(s)
  const before={...s.stock}
  assert.ok(set('crop:11','tomato'))
  assert.ok(beds[11].buried&&beds[11].tilled)
  assert.ok(set('trusses:11',1))
  assert.ok(set('growth:11','100'))
  assert.ok(set('moisture:11',5))
  assert.ok(set('pest:11','yes'))
  assert.ok(set('eggs:11','yes'))
  assert.ok(set('weed:11','yes'))
  assert.equal(beds[11].growth,100)
  assert.equal(beds[11].trusses,1)
  assert.equal(beds[11].moisture,5)
  assert.ok(beds[11].eggs&&beds[11].pest&&beds[11].weed)
  set('crop:11','greens')
  assert.equal(beds[11].trusses,0)
  assert.equal(set('trusses:11',1),false)
  set('crop:11','empty')
  assert.equal(get('growth:11'),undefined)
  assert.equal(set('growth:11',75),false)
  assert.equal(set('crop:11','__proto__'),false)
  assert.equal(set('crop:15','tomato'),false)
  assert.equal(set('moisture:0',NaN),false)
  assert.equal(set('age:__proto__',2),false)
  const [a,b,c]=wildflowers
  assert.ok(set('flower:'+a.id,'picked'))
  assert.ok(set('flower:'+b.id,'broken'))
  assert.ok(set('flower:'+c.id,'broken'))
  assert.ok(set('flower:'+c.id,'fresh'))
  assert.equal(s.life.regrow[c.id],undefined)
  s.weather={id:'clear'}
  s.day+=2
  homeWeather(s,w.all,0)
  assert.equal(flowerState(s.life,a.id),'fresh')
  assert.equal(flowerState(s.life,b.id),'broken')
  s.day++
  homeWeather(s,w.all,0)
  assert.equal(flowerState(s.life,b.id),'fresh')
  assert.deepEqual(s.stock,before)
})
