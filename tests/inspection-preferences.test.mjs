import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {test} from 'node:test'
import {gate,visitor} from '../src/core/grounds.js'
import {depth} from '../src/core/gait.js'
import {loadLanguage} from '../src/languages.js'

// Keep the real visit, gate, locale and camera session. Only the DOM and
// GPU stage are stand-ins so that a model can finish after Esc on demand.
async function setup(t,stage,eyes){
  const stub='data:text/javascript,export const inspectionStage=canvas=>canvas.stage'
  const hook=registerHooks({resolve:(id,ctx,next)=>next(id==='../render/inspection-stage.js'?stub:id,ctx)})
  const settings={still:false,reduced:false}
  const nodes={g:{setAttribute(){}},rect:{setAttribute(id,value){this[id]=value}},b:{},small:{},
    '.region':{style:{},setAttribute(){}},output:{}}
  const animate=t.mock.fn()
  const canvas={stage,animate,dataset:{},toggleAttribute(){}}
  globalThis.document={
    addEventListener(){},documentElement:{lang:'zh-CN'},
    body:{dataset:{},classList:{contains:id=>id==='still'&&settings.still}},
    querySelector:id=>id==='#blend'?{animate}:{append(){}},
    createElement:()=>({querySelector:id=>nodes[id],querySelectorAll:()=>[]})
  }
  globalThis.location={pathname:'/'}
  globalThis.matchMedia=()=>({matches:settings.reduced})
  t.after(async()=>{
    hook.deregister()
    delete globalThis.document
    delete globalThis.location
    delete globalThis.matchMedia
    await loadLanguage('zh-CN')
  })
  const {inspection}=await import('../src/ui/inspection.js')
  const {visitSession}=await import('../src/ui/visit-session.js')
  const viewer={x:gate[0],y:gate[1],zone:'yard'}
  const person={x:visitor[0],y:visitor[1],zone:'outside',profile:{appearance:{model:'gu'}},
    heading:Math.atan2((viewer.y-visitor[1])/depth,viewer.x-visitor[0])}
  const orbit=inspection(canvas,{eyes,viewer:()=>viewer,refresh(){},unavailable:assert.fail})
  const visit=visitSession({player:{person:viewer},people:{gu:{person}}},null,{orbit,room:eyes?{eyes}:undefined,panels:{}})
  return {orbit,person,settings,nodes,animate,visit}
}

test('leaving the first inspection while loading cancels its pending actor',async t=>{
  const started=Promise.withResolvers(),ready=Promise.withResolvers()
  let revision=0,actor
  const {orbit,person}=await setup(t,{
    async show(id){
      const ticket=++revision
      started.resolve()
      await ready.promise
      if(ticket!==revision)return false
      actor=id
      return true
    },
    cancel(){revision++;actor=null}
  })
  const first=orbit.begin(person)
  await started.promise
  assert.ok(orbit.pending)
  orbit.stop()
  ready.resolve()
  await first
  assert.equal(actor,null)
  assert.ok(!orbit.pending&&!orbit.live())
  await orbit.begin({...person,profile:{appearance:{model:'mom'}}})
  assert.ok(orbit.live())
  assert.equal(actor,'mom')
})

function stage(){
  return {show:()=>true,cancel(){},paint(){},lens:{track(){},frame:()=>({yaw:0,scale:.37}),framing:()=>[0,1]}}
}

test('a fixed gate bearing translates without moving or turning',async t=>{
  const {orbit,person,nodes}=await setup(t,stage())
  await orbit.begin(person)
  for(const [locale,name,hint] of [['zh-CN','正面','随所在位置'],['en-US','Front','From your position']]){
    document.documentElement.lang=await loadLanguage(locale)
    orbit.paint(1)
    assert.equal(nodes.b.textContent,name)
    assert.equal(nodes.small.textContent,hint)
    assert.equal(nodes.rect.height,'54')
  }
})

test('the walking view keeps the original visitor and skips the separate backdrop, guide and camera cut',async t=>{
  const scene=stage()
  scene.paint=t.mock.fn()
  scene.show=t.mock.fn(()=>true)
  const {orbit,person,nodes,animate,visit}=await setup(t,scene,{})
  await orbit.begin(person)
  visit.shade()
  orbit.paint(1)
  assert.equal(scene.show.mock.calls[0].arguments[3].subject,person)
  assert.equal(scene.paint.mock.calls[0].arguments[0],person)
  assert.equal(nodes.rect.height,undefined)
  assert.equal(animate.mock.callCount(),0)
  orbit.stop()
})

test('zooming at a fixed gate updates the anatomical indicator without a turn',async t=>{
  const scene=stage()
  const {orbit,person,nodes}=await setup(t,scene)
  await orbit.begin(person)
  orbit.paint(1)
  assert.equal(nodes.rect.height,'54')
  scene.lens.framing=()=>[.5,1]
  orbit.paint(2)
  assert.equal(nodes.rect.y,'28')
  assert.equal(nodes.rect.height,'27')
})

test('inspection blur and visit shade follow in-game and system motion settings',async t=>{
  const {orbit,person,settings,animate,visit}=await setup(t,stage())
  for(const [still,reduced] of [[true,false],[false,true],[false,false]]){
    Object.assign(settings,{still,reduced})
    await orbit.begin(person)
    visit.shade()
    orbit.paint(1)
    orbit.paint(2)
    assert.equal(animate.mock.callCount(),still||reduced?0:2)
    orbit.stop()
  }
})
