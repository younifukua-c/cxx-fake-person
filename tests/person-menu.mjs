import {campaignReady,walkToGate} from './gate-input.mjs'
import {chromium} from 'playwright-core'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {usePlace} from './place-input.mjs'
import {survey} from './ground-input.mjs'

const output=process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/PersonMenu'
await mkdir(output,{recursive:true})
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
const p=await browser.newPage({viewport:{width:1440,height:810}})
const errors=[]
p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
p.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
p.setDefaultTimeout(90000)
const snap=async id=>{await p.waitForTimeout(350);await p.screenshot({path:output+'/select-'+id+'.jpg',quality:95})}
const act=id=>p.locator('[data-do="'+id+'"]:visible').first().click()
const esc=()=>p.keyboard.press('Escape')
const book=p.locator('#choices[data-book]')
const group=k=>book.locator('[data-group="'+k+'"]')
const read=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('pineveil.v1.auto')).estate)
async function verifyLayout(){
  const layout=await book.evaluate(n=>{
    const card=n.querySelector('.identityCard').getBoundingClientRect()
    const list=n.querySelector('.bookList').getBoundingClientRect()
    const tabs=n.querySelector('.bookTabs')
    const game=document.querySelector('#game').getBoundingClientRect()
    return {
      photoClear:card.right<=list.left+list.width*.06||card.bottom<=list.top+5||card.left>=list.right,
      inView:card.left>=game.left&&card.right<=game.right&&list.bottom<game.bottom,
      overflow:Math.max(tabs.scrollWidth-tabs.clientWidth,tabs.scrollHeight-tabs.clientHeight)
    }
  })
  assert.ok(layout.photoClear&&layout.inView&&layout.overflow<=1,JSON.stringify(layout))
}
async function pick(id,name){
  // The camera follows the keeper through the front door. Bring the
  // occupied part of the room into view before reading a live hit target.
  const target=await survey(p,'hall',id==='dad'?[545,552]:[765,235])
  await p.keyboard.down('Shift')
  try{
    await p.mouse.move(...target,{steps:5})
    await p.waitForTimeout(850)
    await p.locator('[data-person='+id+']').waitFor({state:'visible',timeout:30000})
  }finally{await p.keyboard.up('Shift')}
  const xy=await p.waitForFunction(id=>{
    const r=document.querySelector('[data-person="'+id+'"]').getBoundingClientRect()
    if(!r.width||!r.height)return
    for(const h of [.45,.31,.65,.21,.72]){
      const x=r.x+r.width/2,y=r.y+r.height*h
      if(document.elementFromPoint(x,y)?.id==='stage')return [x,y]
    }
  },id)
  await p.mouse.click(...await xy.jsonValue())
  await p.locator('#verbs strong').getByText(name).waitFor({timeout:9000})
  await p.locator('#verbs .identityImage canvas').waitFor()
}
try{
  await p.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/?campaign=0&new=1')
  await campaignReady(p)
  await usePlace(p,'radio')
  await p.waitForSelector('#aside')
  assert.ok((await read()).life.broadcasts.zhou.includes('radio'))
  await esc()
  // Finish the arrival first. A resident heading out to the gate can
  // legitimately leave earshot while the player browses actions.
  await walkToGate(p)
  await p.waitForSelector('#verbs')
  await p.keyboard.press('q')
  await act('refuse')
  await usePlace(p,'home')
  await p.waitForSelector('body[data-zone=hall]')
  await pick('dad','父亲')
  await snap('dad')
  await act('actions')
  await book.locator('.identityImage canvas').waitFor()
  await group('greet').waitFor()
  await snap('hello')
  await group('scare').click()
  await snap('scare')
  await verifyLayout()
  assert.equal(await book.locator('.bookList button').count(),4)
  await book.locator('input').fill('驚嚇')
  assert.equal(await book.locator('.bookList button').count(),4)
  await esc()
  await group('greet').click()
  await act('social-wave')
  await p.locator('#line').getByText(/找我有事/).waitFor()
  await snap('wave')
  await act('actions')
  await group('scare').click()
  await act('social-clap')
  await p.locator('#line').getByText(/吓我一跳|听见你靠近了/).waitFor()
  await snap('result')
  await pick('mom','母亲')
  await snap('mom')
  await act('watch')
  await p.waitForSelector('body[data-orbit=true] #stage[data-sculpt]')
  await act('talk')
  await book.locator('.identityImage canvas').waitFor()
  await snap('clipboard')
  await verifyLayout()
  await act('actions')
  await group('scare').click()
  await snap('clipboard-scare')
  await p.setViewportSize({width:810,height:465})
  await snap('compact')
  await verifyLayout()
  await esc();await esc()
  await p.waitForSelector('body[data-view=room]')
  assert.deepEqual(errors,[])
  console.log('PASS family selection, portraits, radio unlock, gesture, startle, close view and return')
}catch(e){
  console.error(errors,(await p.locator('body').innerText()).slice(-300))
  await snap('failed')
  throw e
}finally{await browser.close()}
