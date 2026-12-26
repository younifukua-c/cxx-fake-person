import {playURL,outputFor} from './play-session.mjs'
const output=outputFor('incidents')
import {chromium} from 'playwright-core'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const b=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
try{
  await mkdir(output,{recursive:true})
  const p=await b.newPage({viewport:{width:1440,height:810}})
  p.setDefaultTimeout(23000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  const shoot=async name=>p.screenshot({path:output+'/'+name+'.jpg',quality:95})
  const speed=n=>p.locator('[data-speed="'+n+'"]').click()
  for(const route of ['watch','interrupt','rescue']){
    const interrupt=route!=='watch'
    await p.goto(playURL+'/?seed=0')
    await p.waitForSelector('body[data-view=room]')
    await speed(4)
    await p.locator('#incident').getByText(/门廊上/).waitFor()
    await speed(1)
    const dad=p.locator('[data-person=dad]')
    await dad.getByText(/查看门闩/).waitFor()
    await p.waitForTimeout(520)
    await shoot('knock')
    if(interrupt){
      const box=await dad.boundingBox()
      await p.mouse.click(box.x+box.width/2,box.y+.48*box.height)
      await p.locator('#verbs strong').getByText('父亲').waitFor()
      await p.keyboard.press('t')
      await p.locator('[data-do=ask-steps]').waitFor()
      await shoot('question-door')
      await p.locator('[data-do=ask-steps]').click()
      await p.locator('#line').filter({hasText:/暗号/}).waitFor()
      assert.match(await p.locator('#line').textContent(),/暗号/)
      if(route==='rescue'){
        await p.locator('[data-item="exit"]').click()
        await p.locator('[data-do=secure]').click()
        await p.getByText(/铁闩推到了底/).waitFor()
        await p.keyboard.press('Escape')
      }
    }
    await speed(4)
    await p.locator('#incident').getByText(route==='interrupt'?/湿脚印/:/门闩挡住了/).waitFor()
    await speed(1)
    await shoot(route==='interrupt'?'draft':route==='rescue'?'rescued':'secure')
    await p.keyboard.press('q')
    await p.locator('[data-do=refuse]').click()
    await p.locator('summary').click()
    const recap=await p.locator('details').innerText()
    assert.match(recap,interrupt?/被叫住/:/完成了/)
    if(route==='rescue'){
      assert.match(recap,/亲手插好/)
      await shoot('timeline')
    }
  }
  assert.deepEqual(errors,[])
  console.log('PASS same seed, watch completed, interrupted, and player locked door. Two distinct door outcomes')
}finally{await b.close()}
