import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {loadLanguage,registerLocale,msg,messageLine} from '../src/languages.js'
import {dailyCaller,village} from '../src/core/neighbours.js'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {quickExchange} from '../src/core/recollections.js'
import {contactLine,contactName} from '../src/ui/contact-words.js'
import {recall} from '../src/ui/spoken.js'
import {conversation} from '../src/ui/dialogue.js'
import {outcomeMenu} from '../src/ui/results.js'
import events from '../src/stories/events.json' with {type:'json'}
import {night} from '../src/core/catalog.js'

test('日常问答保存原话与词条，换语言不改变回忆、事实或已问话题',async()=>{
  const w=newHousehold(7),s=estate(w)
  initLife(s,w)
  const [hero,dad]=w.all
  Object.assign(hero,{x:dad.x+101,y:dad.y+38})
  await loadLanguage('en')
  const a=messageLine('book.news'),b=messageLine('book.today.clean')
  assert.ok(quickExchange(s,hero,dad,a,b))
  const history=JSON.parse(JSON.stringify(s.life.memories[hero.id]))
  const entry=history.find(e=>e.dialogue)
  assert.equal(entry.lineKey,b.key)
  assert.equal(entry.dialogue.questionKey,a.key)
  const before=JSON.stringify([history,dad.memory.snapshot()])
  for(const id of ['zh','en']){
    await loadLanguage(id)
    const notes=conversation('notes',dad,false,history)
    for(const key of [a.key,b.key])assert.ok(notes.includes(msg(key)),key)
    assert.ok(recall(entry.text,entry.lineKey).includes(msg(b.key)))
    if(id==='en')assert.doesNotMatch(notes,/\p{Script=Han}/u)
  }
  assert.equal(JSON.stringify([history,dad.memory.snapshot()]),before)
  registerLocale('qaa-QS',{name:'Demo',messages:{'book.news':'Question','book.today.clean':'Answer'}})
  await loadLanguage('qaa-QS')
  assert.match(conversation('notes',dad,false,history),/Question.*Answer/)
})

test('旧档仅翻译可识别的问答。保留自由文字并转义，未听见的不显示',async()=>{
  await loadLanguage('en')
  const dad={id:'dad',profileId:'father',memory:{state:{},history:[]}}
  const received={kind:'received',about:'dad'}
  const notes=conversation('notes',dad,false,[
    {...received,dialogue:{question:'今天在忙什么？',answer:'正往那边去呢，怎么啦？'}},
    {...received,dialogue:{question:'<private>',answer:'A & B'}},
    {...received,kind:'seen',dialogue:{question:'unheard-question',answer:'unheard-answer'}}
  ])
  assert.ok(notes.includes(msg('book.news'))&&notes.includes(msg('book.today.walk')))
  assert.match(notes,/&lt;private&gt;.*A &amp; B/)
  assert.doesNotMatch(notes,/unheard-|\p{Script=Han}/u)
})

test('电话簿、来电、包裹和回信逐人对应，随机名字与原有求助故事分开',async()=>{
  const contacts=[...village.values()]
  const callers=Array.from({length:128},(_,seed)=>dailyCaller({seed,day:2}))
  assert.ok(callers.some(n=>n.id==='line2'))
  for(const lang of ['zh','en']){
    await loadLanguage(lang)
    for(const n of [...contacts,...callers]){
      const source=contacts.find(c=>c.request===n.request)
      const name=contactName(n.name)
      const output=[name]
      for(const k of ['job','request','reply']){
        const text=contactLine(n[k])
        assert.equal(text,msg('village.'+source.id+'.'+k))
        if(lang==='zh')assert.equal(text,n[k])
        output.push(text)
      }
      for(const text of [n.name+'来过电话。我答应捎一份物资。','我把给'+n.name+'的包裹放在谷棚，等早班邮车来取。',n.name+'来信说，'+n.reply]){
        const line=recall(text)
        assert.ok(line.includes(name))
        if(lang==='zh')assert.equal(line,text)
        output.push(line)
      }
      assert.ok(output.at(-1).includes(contactLine(n.reply)))
      if(lang==='en')assert.doesNotMatch(output.join(' '),/\p{Script=Han}|[{}]|village\./u)
    }
    assert.deepEqual(callers,callers.map((_,seed)=>dailyCaller({seed,day:2})))
  }
})

test('单夜字幕和结算回顾按登记语言显示已发生的事件、人物和动作',async()=>{
  const w=newHousehold(7)
  const log=Object.entries(events.events).map(([id,e])=>({id,time:420,message:e.message}))
  for(const reason of ['completed','called','transfer'])log.push({time:423,who:'dad',action:'watch',reason})
  const world={...w,events:{log}}
  await loadLanguage('zh')
  for(const {id,message} of log)if(message)assert.equal(msg('event.'+id),message)
  assert.match(outcomeMenu(world,'refuse',night.traits,'08:00'),/父亲完成了「/)
  await loadLanguage('en')
  const menu=outcomeMenu(world,'refuse',night.traits,'08:00')
  assert.doesNotMatch(menu,/\p{Script=Han}|[{}「」]|event\./u)
  assert.match(menu,/Father finished/)
  assert.match(menu,/Father was called away/)
  assert.match(menu,/Father paused/)
  for(const {id,message} of log)if(message)assert.ok(menu.includes(msg('event.'+id)))
})

test('完成院务的署名随当前语言显示，旧档人物缺失时保留完成状态',async t=>{
  const hooks=registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
  const prior=globalThis.document
  t.after(()=>{
    hooks.deregister()
    if(prior===undefined)delete globalThis.document
    else globalThis.document=prior
  })
  globalThis.document={addEventListener(){},createElement:()=>({}),querySelector:()=>({append(){}})}
  const {yardWork}=await import('../src/ui/yard-work.js')
  const w=newHousehold(9),s=estate(w)
  initLife(s,w)
  const ui=yardWork(s,w,{})
  for(const lang of ['zh','en']){
    await loadLanguage(lang)
    for(const by of ['zhou','mom','dad','unknown']){
      s.life.plan.chores={draw:{by,minute:578}}
      const row=ui.options('river').find(x=>x.id==='work-draw')
      const p=w.people[by]?.person
      assert.ok(row.done)
      assert.equal(row.hint,msg('yard.already')+(p?' · '+msg('person.'+p.profileId,p.name):''))
      if(lang==='en')assert.doesNotMatch(row.hint,/\p{Script=Han}/u)
    }
  }
})
