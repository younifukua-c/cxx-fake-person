import test from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {gate,moveZone} from '../src/core/grounds.js'
import {seeHousehold} from '../src/core/room-sight.js'
import {walkY} from '../src/core/walk-plane.js'
import {setEnvironment} from '../src/core/environment-preview.js'
import {inviteNeighbor,invitation,stepTalk,smallTalk} from '../src/core/small-talk.js'
import {aside,answerAside} from '../src/core/nearby-speech.js'
import {speechPoint,nearbySpeech} from '../src/ui/nearby-speech.js'
import {visitPanels} from '../src/ui/visit-panels.js'
import {messageLine} from '../src/languages.js'
import topics from '../src/stories/small-talk.json' with {type:'json'}

function home(){
  const w=newHousehold(0),s=estate(w)
  initLife(s,w)
  const hero=w.player.person,dad=w.people.dad.person,guest=w.people.gu.person
  moveZone(w.player,'hall',[935,652],0)
  moveZone(w.people.dad,'hall',[1018,652],Math.PI)
  dad.task='watch'
  return {s,w,hero,dad,guest}
}

test('闲聊先说具体一句，点原话直接回答，过期或重复点击无效',()=>{
  const {s,w,hero,dad}=home()
  inviteNeighbor(s,w,3.3)
  const line=hero.inviteLine
  assert.equal(invitation(s,w),dad)
  assert.ok(topics[line.i].includes(line.text))
  assert.equal(hero.focus,null)
  dad.visibility=0
  assert.equal(smallTalk(s,w,dad,hero,line),false)
  dad.visibility=1
  assert.equal(smallTalk(s,w,dad,hero,line),true)
  assert.equal(smallTalk(s,w,dad,hero,line),false)
  stepTalk(s,w,.3)
  assert.equal(hero.exchange.phase,1)
  assert.equal(hero.exchange.lines[0],line.text)
  assert.equal(hero.exchange.lines[1],topics[line.i][hero.nature.talk<40?3:1])
  assert.ok(s.life.memories[dad.id][0].text.includes(hero.exchange.lines[1]))
})

test('持续挡路只提醒一次，不改路线，也不抢端碗台词',()=>{
  const {s,w,hero,dad}=home()
  const goal=[1018,652]
  Object.assign(dad,{blocker:hero.id,walking:true,speed:0,goal,dailyTarget:'cut-dinner'})
  inviteNeighbor(s,w,.2)
  assert.equal(aside(s,w),undefined)
  inviteNeighbor(s,w,.6)
  const line=aside(s,w)
  assert.equal(line.key,'stove')
  assert.ok(answerAside(s,w,line,messageLine))
  assert.equal(answerAside(s,w,line,messageLine),false)
  assert.equal(s.life.memories[hero.id].filter(entry=>entry.kind==='answered').length,1)
  assert.equal(dad.goal,goal)
  assert.equal(dad.walking,true)
  assert.equal(dad.focus,null)
  for(let i=0;i<35;i++){
    dad.blocker=i===7?null:hero.id
    inviteNeighbor(s,w,1)
    if(i>5)assert.equal(aside(s,w),undefined)
  }
  assert.equal(aside(s,w),undefined)
  dad.blocker=null
  inviteNeighbor(s,w,1)
  Object.assign(dad,{blocker:hero.id,serving:'table'})
  inviteNeighbor(s,w,2)
  assert.equal(aside(s,w),undefined)
})

test('同一场雨只说一次，隔墙与离开时不能回答，下场雨才会再提',()=>{
  const {s,w,hero,dad}=home()
  Object.assign(hero,{x:425,y:walkY(425,304,'hall')})
  Object.assign(dad,{x:565,y:walkY(565,304,'hall')})
  seeHousehold(hero,w.all,s.life,0)
  assert.equal(dad.visibility,0)
  setEnvironment(s,'weather','rain')
  inviteNeighbor(s,w,1)
  assert.equal(aside(s,w),undefined)
  moveZone(w.player,'hall',[935,652],0)
  moveZone(w.people.dad,'hall',[1018,652],Math.PI)
  seeHousehold(hero,w.all,s.life,0)
  assert.ok(dad.visibility>=.42)
  inviteNeighbor(s,w,1)
  const line=aside(s,w)
  assert.equal(line.key,'rain')
  dad.private=true
  assert.equal(answerAside(s,w,line,messageLine),false)
  inviteNeighbor(s,w,20)
  dad.private=false
  s.life.plan.lastInvitation=s.minute
  inviteNeighbor(s,w,3)
  assert.equal(aside(s,w),undefined)
  setEnvironment(s,'weather','clear')
  inviteNeighbor(s,w,1)
  setEnvironment(s,'weather','rain')
  inviteNeighbor(s,w,1)
  assert.equal(aside(s,w).key,'rain')
  assert.notEqual(aside(s,w),line)
})

test('闲话即使没接也不再重复，不影响下一局',()=>{
  const {s,w,hero}=home()
  // Isolate conversation from the scripted shower at minute 1241.
  setEnvironment(s,'weather','clear')
  s.minute=345
  const used=new Set()
  for(let i=0;i<topics.length;i++){
    inviteNeighbor(s,w,3.3)
    assert.ok(invitation(s,w))
    assert.equal(used.has(hero.inviteLine.i),false)
    used.add(hero.inviteLine.i)
    inviteNeighbor(s,w,8)
    s.minute+=3
    // The ordinary 88-minute cooldown also applies on the opening day.
    inviteNeighbor(s,w,3.3)
    assert.equal(invitation(s,w),null)
    s.minute+=85
  }
  inviteNeighbor(s,w,3.3)
  assert.equal(invitation(s,w),null)
  const next=home()
  inviteNeighbor(next.s,next.w,3.3)
  assert.equal(invitation(next.s,next.w),next.dad)
  assert.equal(next.hero.inviteLine.i,[...used][0])
})

test('人物台词贴在说话者附近，遮挡后不可点，切至其他视图时恢复字幕样式',t=>{
  const previous=globalThis.document
  t.after(()=>{globalThis.document=previous})
  const style={setProperty(){},removeProperty(k){delete this[k]}}
  const line={dataset:{},style,childNodes:[],
    append(el){this.button=el},querySelector(){return this.button},
    toggleAttribute(key,shown){
      const name=key.slice(5)
      if(shown)this.dataset[name]=''
      else delete this.dataset[name]
    }}
  const body={dataset:{run:'true',view:'room'}}
  globalThis.document={body,querySelector:key=>key==='#line'?line:{},
    createElement:()=>({childNodes:[],append(){},replaceWith(){line.button=null}})}
  const {dad}=home(),clicked=[]
  const panels=visitPanels(()=>0,()=>{},p=>clicked.push(p.id))
  const frame={hall:{x:0,y:0,scale:1}}
  panels.speak('借过一下。','父亲',{person:dad})
  const words=line.button
  assert.equal(line.dataset.speaker,dad.id)
  words.onclick()
  assert.deepEqual(clicked,[])
  panels.position(frame)
  words.onclick()
  assert.deepEqual(clicked,[dad.id])
  assert.ok(line.style.left&&line.style.top)
  dad.visibility=0
  panels.position(frame)
  words.onclick()
  assert.deepEqual(clicked,[dad.id])
  body.dataset.view='close'
  panels.leaveRoom()
  assert.equal(line.dataset.speaker,undefined)
  assert.equal(line.style.left,undefined)
  assert.equal(line.style.top,undefined)
  assert.equal(line.button,null)
})

test('门前接话不自动留宿，不透露身份，进屋后也不出现门外话语',()=>{
  const {s,w,hero,guest}=home()
  guest.memory.state.started=true
  guest.arriving=false
  s.life.gate=true
  inviteNeighbor(s,w,.5)
  assert.equal(aside(s,w),undefined)
  moveZone(w.player,'yard',gate,0)
  inviteNeighbor(s,w,.5)
  const line=aside(s,w)
  assert.equal(line.speaker,guest)
  assert.equal(line.key,'gate')
  assert.ok(answerAside(s,w,line,messageLine))
  assert.equal(s.guest,'waiting')
  assert.equal(guest.memory.state.asked.size,0)
  assert.equal(hero.focus,null)
  moveZone(w.player,'hall',[935,652],0)
  assert.equal(aside(s,w),undefined)
})

test('对话跟随人物和镜头，转向后竖向高度保持不变',()=>{
  const {dad}=home()
  const hall={x:-200,y:0,cx:935,cy:652,scale:1}
  const start=speechPoint({hall},dad)
  hall.angle=Math.PI
  const turn=speechPoint({hall},dad)
  assert.ok(turn.x<start.x)
  assert.ok(Math.abs(turn.y-start.y)<.1)
  hall.x=-4000
  assert.equal(speechPoint({hall},dad),undefined)
})

test('只有原句能接话，没有展开按钮，主角回应后不可再点',()=>{
  const {s,w,dad}=home()
  const before=globalThis.document,children=[]
  globalThis.document={createElement:tag=>({tag,style:{setProperty(){}},dataset:{},toggleAttribute(){},classList:{toggle(){}}})}
  try{
    let saved=0
    const ui=nearbySpeech(s,w,{append:el=>children.push(el),querySelectorAll:()=>[]},{save:()=>saved++})
    setEnvironment(s,'weather','rain')
    inviteNeighbor(s,w,1)
    const frame={hall:{x:0,y:0,scale:1}}
    ui.update(frame,false)
    assert.equal(children.length,1)
    const [el]=children
    assert.equal(el.dataset.do,'life-invite')
    assert.equal(el.dataset.speaker,dad.id)
    assert.equal(el.textContent,messageLine('nearby.rain').text)
    ui.continueLine()
    ui.update(frame,false)
    assert.equal(el.dataset.speaker,w.player.person.id)
    assert.equal(el.textContent,messageLine('nearby.reply.rain').text)
    assert.ok(el.disabled)
    ui.continueLine()
    assert.equal(saved,1)
    ui.update(frame,true)
    assert.ok(el.hidden)
  }finally{globalThis.document=before}
})
