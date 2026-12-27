import assert from 'node:assert/strict'
import test from 'node:test'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {checkpoint,restoreWorld} from '../src/core/checkpoint.js'
import {clothesLoad,soakClothes} from '../src/core/clothing-weather.js'
import {applyNature,runCost} from '../src/core/nature.js'
import {energyLimit} from '../src/core/stamina.js'
import {profiles} from '../src/core/catalog.js'
import {hurry} from '../src/core/exertion.js'
import {closesBehind} from '../src/core/doorways.js'
import {toiletThreshold} from '../src/core/body-needs.js'
import {opinion,affinity} from '../src/core/relationships.js'
import {setPersonControl,personControls} from '../src/core/person-controls.js'
import {roster,inventory} from '../src/ui/operations.js'
import {expedition} from '../src/ui/travel.js'
import {naturePanel} from '../src/ui/nature-panel.js'

function game(){
  const w=newHousehold(0),s=estate(w)
  initLife(s,w)
  return {s,w,me:w.player.person,dad:w.people.dad.person,mom:w.people.mom.person,
    set:(p,key,value)=>assert.ok(setPersonControl(s,p,key,value),key)}
}
const read=(s,p,key)=>personControls(s,p).find(r=>r.key===key)?.value

test('参数板读遍四人不建关系、不改档、不重新抽角色',()=>{
  const {s,w}=game()
  const snapshot=structuredClone(s)
  for(const p of w.all){
    const controls=personControls(s,p)
    const keys=new Set(controls.map(c=>c.key))
    assert.equal(keys.size,controls.length)
    for(const key of ['health','full','energy','water','bladder','bowel','strength','endurance',
      'tolerance','cleanliness','fatigue','sleepiness','surface','lining','dryness','caution','age','career',
      'frameWidth','height','mood','strain','iq','looks','honesty','politeness','skill-cooking'])assert.ok(keys.has(key),key)
    for(const c of controls)assert.ok(c.options?Object.hasOwn(c.options,c.value):
      Number.isFinite(c.value)&&c.value>=c.min&&c.value<=c.max,c.key)
  }
  assert.deepEqual(s,snapshot)
})

test('同种子重开与读档后拒绝跨局同名人物，两个实例和存档均保持原值',()=>{
  const {s,w,me}=game(),other=game()
  const saved=JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))
  const restored=restoreWorld(saved)
  for(const current of [other.s,saved.estate]){
    const before=structuredClone(current)
    const old=structuredClone(me.nature)
    assert.deepEqual(personControls(current,me),[])
    assert.equal(setPersonControl(current,me,'strength',17),false)
    assert.equal(setPersonControl(current,me,'bladder',97),false)
    assert.deepEqual(current,before)
    assert.deepEqual(me.nature,old)
  }
  assert.ok(setPersonControl(saved.estate,restored.player.person,'strength',17))
  assert.equal(read(saved.estate,restored.player.person,'strength'),17)
})

test('连续切换四人逐项调节后，读档能恢复每个人最终的值',()=>{
  const {s,w,set}=game()
  for(const [index,p] of w.all.entries()){
    for(const field of personControls(s,p)){
      const {key,min,max,options,value}=field
      const target=options?Object.keys(options).find(k=>k!==value):min+Math.round((max-min)*(.3+.12*index))
      set(p,key,target)
      assert.equal(read(s,p,key),target,p.id+' '+key)
    }
  }
  const saved=JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))
  const restored=restoreWorld(saved)
  for(const p of w.all){
    const actor=restored.people[p.id].person
    assert.deepEqual(personControls(saved.estate,actor),personControls(s,p),p.id)
  }
})

test('可选人物按实际值调力量、谨慎和技能，在本人身上生效，不污染他人或共用剧本',()=>{
  const {s,dad,me,set}=game()
  const base=structuredClone(profiles.father),unchanged=structuredClone(me.nature)
  set(dad,'strength',0)
  const cost=runCost(dad),capacity=energyLimit(s.people.dad)
  assert.equal(dad.nature.strength,0)
  set(dad,'strength','100')
  assert.equal(s.people.dad.strength,100)
  assert.equal(runCost(dad),cost)
  assert.ok(energyLimit(s.people.dad)>capacity)
  set(dad,'caution',1)
  assert.equal(closesBehind(s,dad),false)
  set(dad,'caution',96)
  assert.equal(closesBehind(s,dad),true)
  set(dad,'career','kitchen')
  assert.ok(dad.can('cut'))
  set(dad,'skill-cooking',0)
  assert.ok(!dad.can('cut'))
  set(dad,'skill-firearms',0)
  assert.equal(s.people.dad.armed,false)
  assert.deepEqual(profiles.father,base)
  assert.deepEqual(me.nature,unchanged)
})

test('疲劳、如厕、困意、精力分离，体力过度消耗时不能跑，忍耐影响阈值',()=>{
  const {s,me,set}=game(),stats=s.people[me.id]
  const before=stats.energy
  set(me,'tolerance',0)
  const early=toiletThreshold(stats)
  set(me,'tolerance',100)
  assert.ok(toiletThreshold(stats)>early)
  set(me,'fatigue',98)
  set(me,'sleepiness',12)
  assert.equal(stats.energy,before)
  assert.equal(stats.sleepiness,12)
  me.walking=true
  assert.equal(hurry(s,me),false)
  set(me,'fatigue',7)
  assert.ok(hurry(s,me))
  set(me,'energy',-30)
  assert.equal(stats.energy,1)
  assert.equal(stats.fatigue,7)
})

test('体型以各自剧本身高为基准，衣物干湿能延续至自然吸水、蒸发和存读档',()=>{
  const {s,w,mom,set}=game(),stats=s.people.mom
  const height=mom.height
  set(mom,'frameWidth',125)
  set(mom,'height',95)
  set(mom,'height',95)
  assert.ok(Math.abs(mom.height-height*.95)<1e-6)
  assert.equal(mom.frameWidth,1.09)
  set(mom,'dryness',25)
  assert.equal(clothesLoad(mom),.75)
  set(mom,'surface',100)
  assert.equal(stats.clothing.lining,.75)
  assert.equal(stats.clothing,mom.clothing)
  soakClothes(mom,5,0,0,stats)
  assert.ok(mom.clothing.surface<1)
  const saved=JSON.parse(JSON.stringify(checkpoint(s,w,{box:{},soup:{}},{})))
  const restored=restoreWorld(saved).people.mom.person
  assert.equal(restored.height,mom.height)
  assert.equal(restored.frameWidth,mom.frameWidth)
  assert.equal(restored.clothing,saved.estate.people.mom.clothing)
  assert.equal(read(saved.estate,restored,'dryness'),read(s,mom,'dryness'))
  delete stats.tuning
  applyNature(mom,stats)
  assert.equal(mom.height,height)
  assert.equal(mom.frameWidth,undefined)
})

test('关系可分别调节，拒绝非法键、越界职业和无效数值',()=>{
  const {s,dad,mom,set}=game()
  const reverse=opinion(s,mom,dad)
  set(dad,'trust-mom',3)
  assert.equal(opinion(s,dad,mom).trust,3)
  assert.deepEqual(opinion(s,mom,dad),reverse)
  set(mom,'affinity-dad',79)
  assert.equal(affinity(s,dad,mom),79)
  const saved=structuredClone(s)
  for(const [key,val] of [['career','__proto__'],['strength',''],['age',Infinity],['alert',NaN],
    ['__proto__',99],['strength',null],['trait',0],['skill-unknown',4],['trust-dad',6]])
    assert.equal(setPersonControl(s,dad,key,val),false,key)
  assert.deepEqual(s,saved)
})

test('普通物资、岗位、远行不暴露他人精力、技能等级或身体数值',()=>{
  const {s,me,dad}=game()
  s.people.dad.energy=43
  s.people[me.id].energy=81
  assert.doesNotMatch(inventory(s,dad.id,me.id),/class="meter /)
  assert.match(inventory(s,me.id,me.id),/class="meter energy.*?>81</)
  const jobs=roster(s,dad.id,me.id)
  assert.doesNotMatch(jobs,/精力 ?43|枪械使用 2/)
  assert.match(jobs,/精力 ?81/)
  const travel=expedition(s,{crew:[]},me.id)
  assert.doesNotMatch(travel,/ · 43</)
  assert.match(travel,/ · 81</)
})

test('普通人物页只读自己，洞察与定向打开不能绕过；显式调试入口仍可选家人',t=>{
  const {s,w,me,dad,set}=game()
  const previous=globalThis.ResizeObserver
  t.after(()=>{if(previous)globalThis.ResizeObserver=previous;else delete globalThis.ResizeObserver})
  globalThis.ResizeObserver=class {observe(){}disconnect(){}}
  const input={}
  const root=Object.assign(new EventTarget(),{setAttribute(){},replaceChildren(){},toggleAttribute(){},
    querySelector:()=>({}),querySelectorAll:q=>q==='input,select'?[input]:[]})
  const view=naturePanel(root,s,w,()=>{})
  assert.ok(view.available())
  set(me,'skill-insight',5)
  view.toggle(dad.id)
  assert.match(root.innerHTML,/data-actor="zhou"/)
  assert.doesNotMatch(root.innerHTML,/data-actor="dad"|data-sheet="reset"/)
  assert.equal(input.disabled,true)
  assert.match(root.innerHTML,/class="selfRadar"/)
  const tab=index=>{
    const event=new Event('click')
    root.closest=()=>({dataset:{tab:String(index)}})
    root.dispatchEvent(event)
  }
  for(const index of [0,1,2]){
    tab(index)
    assert.doesNotMatch(root.innerHTML,/data-field="(iq|looks|strength|endurance|hearing|warmth|honesty|politeness)"/)
  }
  let writes=0
  const edit=naturePanel(root,s,w,()=>writes++,true)
  edit.toggle(dad.id)
  assert.match(root.innerHTML,/data-actor="dad" aria-pressed="true"/)
  assert.match(root.innerHTML,/data-sheet="reset"/)
  tab(1)
  assert.match(root.innerHTML,/data-field="iq"/)
  assert.match(root.innerHTML,/data-field="strength"/)
  root.dispatchEvent(new Event('change'))
  assert.equal(writes,1)
  s.people[dad.id].alive=false
  edit.update({},1)
  assert.equal(root.hidden,true)
  edit.toggle(dad.id)
  assert.doesNotMatch(root.innerHTML,/data-actor="dad"/)
  assert.match(root.innerHTML,/data-actor="zhou" aria-pressed="true"/)
  const other=game()
  naturePanel(root,other.s,other.w,()=>{}).toggle()
  edit.toggle(dad.id)
  root.dispatchEvent(new Event('change'))
  assert.equal(writes,1)
  assert.equal(edit.available(),false)
  assert.doesNotMatch(root.innerHTML,/data-actor="dad"|data-sheet="reset"/)
})
