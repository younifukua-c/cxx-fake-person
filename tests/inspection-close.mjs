import {chromium} from 'playwright-core'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const out=process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/InspectionFocus/close'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
const page=await browser.newPage({viewport:{width:1440,height:810}})
page.setDefaultTimeout(Number(process.env.PINEVEIL_TEST_TIMEOUT||40000))
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,256))})
const shot=async name=>{
  await page.waitForTimeout(690)
  await page.screenshot({path:out+'/'+name+'.jpg',quality:97})
}
const rail=page.locator('#inspectionBearing .study-rail')
const button=id=>rail.locator('[data-do=study-'+id+']')
const power=()=>page.locator('#inspectionBearing output').evaluate(el=>parseFloat(el.textContent))
try{
  await page.addInitScript(()=>{
    const draw=CanvasRenderingContext2D.prototype.drawImage
    CanvasRenderingContext2D.prototype.drawImage=function(src,...args){
      const result=draw.call(this,src,...args)
      if(this.canvas.id==='stage'&&this.canvas.dataset.sculpt&&src.width===7680&&src.height===4320){
        const gl=src.getContext?.('webgl2')
        if(gl)window.sizes=[this.canvas.width,this.canvas.height,gl.drawingBufferWidth,gl.drawingBufferHeight]
      }
      return result
    }
  })
  await page.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/?seed=0&inspect=gu')
  await rail.waitFor()
  await shot('full')
  await button('face').click()
  await shot('face')
  assert.ok(await power()>4)
  await button('rightHand').click()
  await shot('wrist')
  assert.ok(await power()>7)
  await button('showPalm').click({timeout:9000})
  await button('print').waitFor({timeout:9000})
  await shot('palm')
  await button('print').click()
  await shot('print')
  assert.ok(await power()>50)
  await page.mouse.move(720,400);await page.mouse.wheel(0,-260)
  await shot('ridge')
  assert.ok(await power()>80)
  if(process.argv.includes('--native')){
    await page.setViewportSize({width:7680,height:4320})
    await page.waitForFunction(()=>window.sizes)
    const sizes=await page.evaluate(()=>window.sizes)
    console.log('Close-up stage and WebGL',sizes)
    assert.deepEqual(sizes,[7680,4320,7680,4320])
    await shot('ridge-native')
    await page.setViewportSize({width:1440,height:810})
  }
  await button('lowerPalm').click()
  await button('leftHand').click()
  await shot('left')
  await page.keyboard.press('r')
  await page.waitForFunction(()=>document.querySelector('#inspectionBearing output').textContent==='1.0×')
  await page.keyboard.press('Escape')
  await page.locator('body[data-view=room]').waitFor()
  assert.deepEqual(errors,[])
  console.log('PASS face, both hands, palm, pad, wheel, reset and leave')
}catch(error){
  console.error(errors,await rail.textContent({timeout:500}).catch(()=>'guide unavailable'))
  await shot('failed')
  throw error
}finally{await browser.close()}
