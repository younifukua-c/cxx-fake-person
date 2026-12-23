import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const out=process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/Studio/inspection'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
const page=await browser.newPage({viewport:{width:1440,height:810}})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
const key=name=>page.keyboard.press(name)
const see=selector=>page.locator(selector).first().waitFor()
const click=id=>page.locator('[data-do="'+id+'"]:visible').first().click()
const shot=name=>page.screenshot({path:out+'/transition-'+name+'.jpg',quality:94})
try{
  await page.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/?seed=16')
  await see('body[data-view=room]')
  await key('e')
  await see('body[data-orbit=true] #stage[data-sculpt]')
  await key('r')
  await page.mouse.click(683,540)
  await click('kit')
  const kit=page.locator('.inspect-print.kit')
  await kit.waitFor()
  const box=await kit.boundingBox()
  await page.mouse.click(box.x+.65*box.width,box.y+.71*box.height)
  await click('ask-screen')
  await click('dress')
  await page.waitForTimeout(2100)
  await key('e')
  await see('body[data-view=room]')
  await key('t');await click('ask-family')
  await key('t')
  // Observe the actual world-space glass normal before each WebGL pass.
  // No alteration of the clock, game state, seeds or browser responses.
  await page.evaluate(async()=>{
    const {Scene,Vector3}=await import('/three/three.module.js')
    const render=Scene.prototype.onBeforeRender
    window.phoneViews={room:[],close:[]}
    Scene.prototype.onBeforeRender=function(...args){
      const frames=window.phoneViews[document.body.dataset.view]
      if(frames&&document.body.dataset.gesture==='phone'){
        let angle=null
        this.traverseVisible(obj=>{
          if(obj.userData.part==='phone')angle=new Vector3(0,0,1).transformDirection(obj.matrixWorld).y
        })
        frames.push(angle)
      }
      return render.apply(this,args)
    }
  })
  await click('ask-contact')
  await page.waitForFunction(()=>window.phoneViews.room.slice(-5).every(v=>v>.60)&&window.phoneViews.room.length>=5)
  await shot('hall')
  await key('e')
  await see('body[data-view=close][data-orbit=true] #stage[data-sculpt]')
  await page.waitForFunction(()=>window.phoneViews.close.length>=3)
  await shot('continue')
  const first=await page.evaluate(()=>window.phoneViews.close[0])
  assert.ok(first>.5,'already holding the screen up at entry, got '+first)
  await page.waitForFunction(()=>window.phoneViews.close.at(-1)!=null&&window.phoneViews.close.at(-1)<.35)
  await page.waitForTimeout(920)
  await shot('shown')
  await key('e')
  await see('body[data-view=room]')
  assert.deepEqual(errors,[])
  console.log('PASS right-hand grip continues from hall into inspection, first glass normal Y',first.toFixed(2))
}catch(e){
  await shot('fail')
  console.log(errors,(await page.locator('body').innerText()).slice(-230))
  throw e
}finally{await browser.close()}
