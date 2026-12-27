import {walkToGate} from './gate-input.mjs'
import {playURL,outputFor} from './play-session.mjs'
import {bedside,usePlace} from './place-input.mjs'
import {groundPixel,survey} from './ground-input.mjs'
import {chromium} from 'playwright-core'
import {storyRisk} from './story-risk.mjs'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const output=outputFor('campaign')

const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
const p=await browser.newPage({viewport:{width:1440,height:810}})
await storyRisk(p)
const errors=[]
p.setDefaultTimeout(Number(process.env.PINEVEIL_TEST_TIMEOUT||20000))
p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
p.on('console',message=>{if(message.type()==='error')console.error(message.text().slice(0,650))})
p.on('requestfailed',r=>{
  if(r.failure()?.errorText!=='net::ERR_ABORTED')console.error(r.url(),r.failure()?.errorText)
})
p.on('response',r=>{
  if(r.status()>=400||r.url().includes('/voice/')){
    errors.push(r.url())
    console.error(r.status(),r.url())
  }
})
const act=id=>p.locator('[data-do="'+id+'"]:visible').first().click()
const click=cmd=>p.locator('[data-cmd="'+cmd+'"]:visible').last().click()
const key=k=>p.keyboard.press(k)
async function mode(v){
  const view=p.locator('body[data-view="'+v+'"]')
  await view.or(p.locator('#opening [role=alert]')).first().waitFor()
  assert.ok(await view.isVisible(),'未能进入 '+v)
}
const sheet=id=>p.locator('#folio[data-page="'+id+'"]:visible').waitFor()
const close=()=>key('Escape')
const state=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('pineveil.v1.auto')).estate)
const snap=async name=>{
  await p.waitForTimeout(330)
  await p.screenshot({path:output+'/'+name+'.jpg',quality:95})
}
async function assignResident(id,job){
  if(await p.locator('body[data-zone=yard]').count())await usePlace(p,'home')
  await survey(p,'hall',[810,390])
  const aim={dad:[545,552],mom:[765,235],gu:[744,460]}[id]
  // On a reload at dawn the guest can still be asleep or washing.
  if(id==='gu')await p.locator('[data-speed="4"]').click()
  // After a night or a reload, panning alone cannot reveal someone on
  // the other side of a closed bedroom door. Walk to the open aisle first.
  if(!await p.locator('[data-person='+id+']').isVisible()){
    const aisle=id==='mom'?[670,280]:[762,516]
    await p.mouse.click(...await groundPixel(p,'hall',aisle))
    await p.waitForFunction(()=>new Promise(done=>{
      const player=document.querySelector('[data-person=zhou]')
      const before=[player.style.left,player.style.top]
      requestAnimationFrame(()=>requestAnimationFrame(()=>done(
        player.style.left===before[0]&&player.style.top===before[1])))
    }))
  }
  await p.keyboard.down('Shift')
  try{
    await p.mouse.move(...await groundPixel(p,'hall',aim),{steps:5})
    await p.waitForTimeout(850)
    await p.locator('[data-person='+id+']').waitFor({state:'visible',timeout:45000})
  }finally{await p.keyboard.up('Shift')}
  if(id==='gu')await p.locator('[data-speed="1"]').click()
  // Someone walking through a doorway can disappear between identifying
  // the household and releasing Shift. Reacquire the live silhouette.
  const subject=p.locator('[data-person='+id+']')
  const picked=p.locator('#verbs[data-picked]:visible [data-do="talk"]')
  for(const h of [.45,.65,.31,.72,.5]){
    const xy=await p.waitForFunction(({id,h})=>{
      const r=document.querySelector('[data-person='+id+']').getBoundingClientRect()
      if(!r.width||!r.height)return
      const x=r.x+r.width/2,y=r.y+r.height*h
      if(document.elementFromPoint(x,y)?.id==='stage')return [x,y]
    },{id,h})
    const [x,y]=await xy.jsonValue()
    await p.mouse.move(x,y)
    await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
    if(!await subject.evaluate(el=>el.classList.contains('show')))continue
    await p.mouse.click(x,y)
    if(await picked.waitFor({timeout:1500}).then(()=>true,()=>false))break
  }
  assert.ok(await picked.isVisible(),'Expected the selected resident menu for '+id)
  await act('talk')
  await act('life-duty')
  await sheet('jobs')
  assert.equal(await p.locator('#folio [data-cmd^="person "]').count(),0)
  await click('job '+job)
  assert.equal((await state()).people[id].job,job)
}
async function work(region,task,inputs){
  await key('m')
  if(region==='pine'){
    assert.ok(await p.locator('[data-cmd=venture]').isDisabled())
    await click('area lake')
    assert.ok(await p.locator('[data-cmd=venture]').isDisabled())
    await click('focus search')
    await click('area pine')
    assert.ok(await p.locator('[data-cmd="focus search"].chosen').isVisible())
    await click('venture')
    assert.ok(await p.locator('[data-cmd=practice]').isVisible())
    await click('page map')
  }
  await click('focus '+task)
  await click('area '+region)
  assert.ok(await p.locator('[data-cmd="focus '+task+'"].chosen').isVisible())
  if(region==='pine'){await click('join dad');await click('mode guard')}
  await click('venture');await click('practice')
  await snap('campaign-'+region)
  for(const input of inputs)await click(input)
  await click('gather steady');await sheet('return');await close()
  assert.ok((await state()).explored.includes(region))
}
async function week(){
  await p.setViewportSize({width:1280,height:720})
  await p.goto(playURL+'/?campaign=1');await mode('title')
  await click('settings');await click('sound');await click('back')
  await click('new');await click('enter');await mode('room')
  assert.equal((await state()).seed,1)
  await walkToGate(p)
  await p.locator('#verbs:visible').waitFor()
  await key('q');await p.locator('[data-do=refuse]').click()
  await usePlace(p,'drawer');await p.locator('[data-do=clock]').click();await close()
  await p.waitForTimeout(500);await snap('drawerclock')
  await key('m');await click('focus chop');await click('area pine')
  await click('join dad');await click('join mom');await snap('campaign-map')
  await click('venture');await click('gather steady');await sheet('return');await close()
  await click('page plots')
  for(const x of ['well','garden','coop'])await click('build '+x)
  await close()
  await bedside(p,'selfDuty');await click('job pump');await close()
  assert.equal((await state()).people.zhou.job,'pump')
  await assignResident('mom','grow');await close()
  await assignResident('dad','raise');await close()
  for(let i=0;i<6;i++){
    const day=await state()
    console.log('Night',day.day,'stock',day.stock.water,'pump',day.people.zhou.job,
      'hydration',Object.values(day.people).map(p=>p.water))
    // Planting, three rations and a hot spell can empty the pantry if
    // the pump operator rests. Use the trader while the road is open.
    const units=Math.min(Math.max(0,10-day.stock.water),day.trader?.stock.water??0,
      Math.floor(day.stock.cash/8))
    if(units){
      await click('page trade')
      for(let unit=0;unit<units;unit++)await click('buy water')
      await close()
      assert.equal((await state()).stock.water,day.stock.water+units)
    }
    await bedside(p);await click('sleep')
    await p.locator('#folio:is([data-page=morning],[data-page=end]):visible').waitFor()
    assert.ok(!((await state()).ending),'Lost the household on night '+day.day)
    await sheet('morning')
    if(i===0){
      // In campaign 1 the resident family is human. Verify the quiet
      // night here, independently of the random family on restart.
      assert.equal((await state()).cases[0].outcome,'quiet')
      await snap('campaign-weather')
      await close()
      await key('m');await click('venture');await click('gather steady')
      await sheet('return');await close();await bedside(p)
      await click('prepare')
      assert.equal((await state()).weather.prepared,true)
      await snap('campaign-prepared')
    }
    if(i===5)await snap('day7')
    assert.equal((await state()).day,i+2)
    await close()
  }
  await bedside(p);await click('depart');await sheet('end');await snap('evac')
  assert.equal((await state()).ending,'rescue')
  await click('book');await click('tab endings');await snap('end-book')
  await close();await click('home');await mode('title')
  assert.equal(await p.locator('[data-cmd=continue]').count(),1)
  await click('continue');await mode('room')
  assert.equal((await state()).seed,0)
}

try{
  await mkdir(output,{recursive:true})
  await p.goto(playURL+'/?campaign=0')
  await mode('title')
  await snap('cover')
  await click('book');await click('tab cast')
  assert.doesNotMatch(await p.locator('#album').innerText(),/顾卫东/)
  await close()
  await click('new');await mode('room')
  assert.equal(await p.locator('body').getAttribute('data-eyes'),null)
  assert.equal((await state()).minute,540)
  assert.equal(await p.locator('#folio:visible,#dock [data-cmd="page jobs"],#dock [data-cmd="page night"]').count(),0)
  assert.equal(await p.locator('#time').isVisible(),false)
  await walkToGate(p)
  await p.locator('#verbs:visible').waitFor()
  await key('t');await p.locator('#choices:visible').waitFor();await snap('chat');await close()
  await act('sign');await p.waitForSelector('body[data-view=room][data-gesture=write]');await close();await act('decide');await act('admit')
  await p.waitForSelector('body[data-admitted=true]')
  assert.equal((await state()).stock.cash,350)
  const departure=(await state()).minute
  await work('pine','chop',['mark','mark','mark'])
  await click('page trade');await click('buy clock');await click('buy water')
  await click('sell med');await close()
  await key('i');await click('install');await close()
  await p.waitForTimeout(220)
  assert.equal(await p.locator('#time').isVisible(),true)
  const minute=Math.floor((await state()).minute)
  // Admission and the walk to the gate run on the normal campaign clock.
  const returnAt=Math.floor(departure)+120
  assert.ok(minute>=returnAt&&minute<returnAt+30)
  const [hours,minutes]=(await p.locator('time').innerText()).split(':').map(Number)
  assert.ok(Math.abs(hours*60+minutes-minute)<=1)
  await click('page plots')
  for(const plot of ['garden','well','coop'])await click('build '+plot)
  await snap('campaign-plots')
  await key('b');await click('tab skills');await snap('campaign-book')
  await click('close');await sheet('plots');await close()
  assert.equal((await state()).land.length,3)
  // Reload without a view override. Both new and continued games must
  // expose the same map, furniture and resident controls.
  const afterTrade=await state()
  await p.goto(playURL+'/?campaign=0');await mode('title')
  await click('continue');await mode('room')
  assert.equal(await p.locator('body').getAttribute('data-eyes'),null)
  assert.equal((await state()).guest,afterTrade.guest)
  assert.deepEqual((await state()).land,afterTrade.land)
  console.log('PASS default point-and-click entry, trade, building and resume.')
  await assignResident('mom','grow')
  await snap('campaign-team');await close()
  await bedside(p);await click('sleep');await p.locator('#folio.black').waitFor()
  await sheet('morning');await snap('campaign-dawn')
  const next=await state()
  assert.equal(next.cases[0].outcome,'missing')
  assert.equal(next.cases[0].lines[0].amount.food,4)
  await click('case 1')
  assert.doesNotMatch(await p.locator('#folio').innerText(),/方块纹|波浪纹/)
  await click('question gu');await click('question gu');await click('inspectScene')
  await click('compare gu');await snap('campaign-case')
  assert.match(await p.locator('#folio').innerText(),/鞋底/)
  await close();await close();await click('save');await click('home');await mode('title')
  await p.hover('[data-cmd=continue]');await click('manual');await mode('room')
  assert.equal(await p.locator('body').getAttribute('data-eyes'),null)
  assert.equal((await state()).cases[0].accounts.gu.asked,2)
  assert.equal(await p.locator('[data-person=dad]').isVisible(),false)
  await snap('campaign-reload')
  await assignResident('gu','isolate');await close()
  await work('lake','hunt',['mark'])
  await work('ford','search',['mark 1','mark 0'])
  await bedside(p);await click('evening')
  await p.keyboard.down('Shift');await p.mouse.move(344,290)
  await p.waitForTimeout(1200);await p.keyboard.up('Shift');await snap('campaign-lamp')
  await key('Space');await click('confirm');await click('restart')
  await mode('room')
  await p.waitForFunction(()=>JSON.parse(localStorage.getItem('pineveil.v1.auto')).estate.day===1)
  assert.equal((await state()).stock.cash,260)
  await key('b');await click('tab cast')
  assert.match(await p.locator('#album').innerText(),/顾卫东/)
  await close()
  await walkToGate(p)
  await p.locator('#verbs:visible').waitFor()
  await key('q');await act('refuse');await bedside(p);await click('sleep');await sheet('morning')
  const restarted=await state()
  assert.equal(restarted.guest,'refuse')
  const night=restarted.cases[0]
  const possible=Object.entries(restarted.people).filter(([id,p])=>id!=='gu'&&p.traits.length).map(([id])=>id)
  if(!possible.length)assert.equal(night.outcome,'quiet')
  else assert.ok(possible.includes(night.source))
  await week()
  assert.deepEqual(errors,[])
  console.log('PASS title, unlocks, entrance, three plots, three trips, trade, clock, night case, reload, isolation, restart, refusal, preparations, day seven evacuation, manual fallback')
}catch(e){
  await snap('campaign-oops')
  console.log((await p.locator('body').innerText()).slice(-360))
  throw e
}finally{await browser.close()}
