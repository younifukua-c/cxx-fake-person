import {chromium} from 'playwright-core'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const output=process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/Studio/furniture'
await mkdir(output,{recursive:true})
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
try{
  const p=await browser.newPage({viewport:{width:1248,height:832}})
  const faults=[]
  p.on('pageerror',e=>{console.error(e);faults.push(e.message)})
  p.on('response',r=>{if(!r.ok()&&r.status()>=400)faults.push(r.url())})
  const key=k=>p.keyboard.press(k)
  const item=id=>p.locator('#choices [data-do="'+id+'"]')
  const shot=name=>p.screenshot({path:output+'/'+name+'.jpg',quality:95})
  await p.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/?seed=0')
  await p.locator('body[data-view=room]').waitFor({timeout:90000})
  await key('e')
  await p.locator('body[data-orbit=true] #stage[data-sculpt]').waitFor({timeout:90000})
  await p.mouse.move(624,336)
  await p.mouse.wheel(0,-570)
  await p.waitForTimeout(330)
  await key('t')
  await item('ask-road').click()
  await key('t')
  const list=p.locator('#choices')
  // Locator.hover scrolls its target into view. Move to the painted
  // coordinates so this check can detect scrolling by the game itself.
  await list.evaluate(n=>Promise.all(n.getAnimations().map(a=>a.finished)))
  assert.equal(await list.evaluate(n=>n.scrollTop),0)
  const first=p.locator('#choices .bookList>button').first()
  const row=await first.boundingBox()
  await p.mouse.move(row.x+row.width/2,row.y+row.height/2)
  await p.waitForTimeout(160)
  assert.ok(await first.evaluate(n=>n.matches(':hover')))
  for(const [width,height] of [[1248,832],[810,465]]){
    await p.setViewportSize({width,height})
    await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(resolve)))
    assert.equal(await p.locator('#choices').evaluate(list=>list.scrollTop),0,'menu opens at the top at '+width)
    const [name,line,list,buttons]=await Promise.all(['#line b','#line','#choices','#action'].map(s=>p.locator(s).boundingBox()))
    assert.ok(name&&line&&list&&buttons)
    assert.ok(Math.abs(name.x+name.width/2-line.x-line.width/2)<1)
    assert.ok(list.x+list.width<=line.x+1)
    assert.ok(line.y+line.height<=buttons.y)
    for(const part of ['.bookList','.bookTabs']){
      const size=await p.locator('#choices '+part).evaluate(n=>[n.scrollWidth-n.clientWidth,n.scrollHeight-n.clientHeight])
      assert.ok(size[0]<=1&&(part!=='.bookTabs'||size[1]<=1),part+' overflow '+size)
    }
    await shot('dialogue-'+width)
  }
  await p.locator('#choices .bookSheet[data-below]').waitFor()
  await p.locator('#choices .bookList').evaluate(n=>n.scrollTop=n.scrollHeight)
  await p.locator('#choices .bookSheet[data-below]').waitFor({state:'detached'})
  assert.deepEqual(await p.locator('#game').evaluate(n=>[n.scrollTop,n.scrollLeft]),[0,0])
  await p.locator('#choices button[data-group=act]').click()
  assert.equal(await p.locator('#choices .bookList').evaluate(list=>list.scrollTop),0)
  await item('notes').click()
  assert.equal(await p.locator('#choices[data-book]').count(),0)
  await item('talk').click()
  await item('close').click()
  await key('Escape')
  await p.locator('body[data-view=room]').waitFor()
  assert.deepEqual(faults,[])
  console.log('PASS live dialogue, subtitle spacing, scrolling, tabs, notes, close and return')
}finally{await browser.close()}
