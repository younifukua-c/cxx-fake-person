import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {mkdir} from 'node:fs/promises'
import {bedside} from './place-input.mjs'

const out=process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/Bedside'
assert.match(out,/^E:[\\/]/i)
await mkdir(out,{recursive:true})
Object.assign(process.env,{TEMP:out,TMP:out,TMPDIR:out})
const browser=await chromium.launch({headless:true,channel:process.env.CHROME_CHANNEL||'chrome',
  args:['--disk-cache-dir='+out+'/chrome']})
const p=await browser.newPage({viewport:{width:1280,height:720}})
const errors=[]
p.setDefaultTimeout(35000)
p.on('pageerror',e=>errors.push(e.message))
p.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
const save=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('pineveil.v1.auto')).estate)
const shot=name=>p.screenshot({path:out+'/'+name+'.jpg',quality:95})
try{
  await p.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/?campaign=1&new=1')
  await p.waitForSelector('body[data-view=room] #opening[hidden]',{state:'attached',timeout:75000})
  await p.waitForSelector('[data-cue=bell]')
  assert.equal((await save()).guest,'waiting')
  assert.equal(await p.locator('#folio').isVisible(),false)
  for(let day=1;day<=3;day++){
    await bedside(p)
    const sleep=p.locator('#folio [data-cmd=sleep]')
    assert.equal(await sleep.isEnabled(),true)
    await sleep.hover()
    await p.waitForTimeout(370)
    await shot('night-'+day)
    await sleep.click()
    await p.locator('#folio[data-page=morning]').waitFor()
    const s=await save()
    assert.equal(s.day,day+1)
    assert.notEqual(s.guest,'waiting')
    assert.notEqual(s.guest,'admit')
    console.log('morning',s.day,s.guest)
    await p.keyboard.press('Escape')
  }
  assert.deepEqual(errors,[])
  console.log('PASS door unanswered, three bedside visits, no forced admission')
}catch(e){
  console.error(errors,(await p.locator('body').innerText()).slice(-300))
  await shot('failed')
  throw e
}finally{await browser.close()}
