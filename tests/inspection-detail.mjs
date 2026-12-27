import {walkToGate} from './gate-input.mjs'
// Native inspection runs separately from the longer input suite. Watch
// real uploads and backing buffers without forcing the game's resolution.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import {selectResident,turnOver} from './inspection-actions.mjs'

const out=process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/InspectionFocus/detail'
const base='http://127.0.0.1:'+(process.env.PORT||2050)
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
try{
  await inspect()
}finally{await browser.close()}

async function inspect(){
  await mkdir(out,{recursive:true})
  const p=await browser.newPage({viewport:{width:1440,height:810}})
  const faults=[]
  p.on('pageerror',e=>{if(!faults.length)console.log(e.message);faults.push(e.message)})
  p.on('response',r=>{if(!r.ok()&&r.status()>=400)faults.push(r.url())})
  p.on('console',m=>{if(m.type()==='error'||m.text().includes('Estate detail'))faults.push(m.text())})
  p.setDefaultTimeout(65000)
  await p.addInitScript(()=>{
    // This checks buffer content, not throughput. Leave cooling time between
    // full frames during the high-resolution test without changing game code.
    const request=window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame=fn=>request(t=>{
      if(document.body?.dataset.orbit==='true')setTimeout(()=>fn(performance.now()),95)
      else fn(t)
    })
    const gl=WebGL2RenderingContext.prototype
    const uploaded=new WeakSet()
    const audit=window.inspectionAudit={uploads:[],closed:[]}
    for(const key of ['texImage2D','texSubImage2D']){
      const send=gl[key]
      gl[key]=function(...args){
        const result=send.apply(this,args)
        const bitmap=args.at(-1)
        if(bitmap instanceof ImageBitmap&&bitmap.width===8192&&!uploaded.has(bitmap)){
          uploaded.add(bitmap)
          audit.uploads.push(bitmap.height)
        }
        return result
      }
    }
    const close=ImageBitmap.prototype.close
    ImageBitmap.prototype.close=function(){
      if(uploaded.has(this))audit.closed.push(this.height)
      return close.call(this)
    }
    const c=CanvasRenderingContext2D.prototype,draw=c.drawImage
    c.drawImage=function(image,...args){
      if(this.canvas.id==='stage'&&image instanceof HTMLCanvasElement&&image.width===7680){
        const context=image.getContext('webgl2')
        if(context)audit.buffer=[context.drawingBufferWidth,context.drawingBufferHeight]
      }
      return draw.call(this,image,...args)
    }
  })
  async function save(selector,id){
    const panel=p.locator(selector)
    const [w,h,url]=await panel.evaluate(c=>[c.width,c.height,c.toDataURL()])
    const data=Buffer.from(url.split(',')[1],'base64')
    assert.equal(data.readUInt32BE(16),w)
    assert.equal(data.readUInt32BE(20),h)
    await writeFile(out+'/'+id+'.png',data)
    return [w,h]
  }
  const button=id=>p.locator('[data-do='+id+']:visible').first().click()
  const live=async()=>{
    await p.waitForSelector('body[data-orbit=true] #stage[data-sculpt]')
    await p.waitForTimeout(1200)
    assert.deepEqual(faults,[])
    console.log('stage audit',await p.evaluate(()=>({
      audit:window.inspectionAudit,source:location.search,
      canvases:[...document.querySelectorAll('#stage,#inspectionBearing canvas')].map(c=>[c.width,c.height,c.checkVisibility({visibilityProperty:true})])
    })))
    await p.waitForFunction(()=>window.inspectionAudit.buffer&&
      document.querySelector('#inspectionBearing canvas')?.width>=1321,null,{timeout:12000})
    const preview=await p.locator('#inspectionBearing canvas').evaluate(c=>[c.width,c.height])
    assert.deepEqual(preview,[1328,747])
    assert.deepEqual(await p.evaluate(()=>window.inspectionAudit.buffer),[7680,4320])
    console.log('native stage and live inset',preview)
  }
  if(process.argv.includes('--waist')){
    await p.goto(base+'/?seed=0&figures=amber&resolution=8k')
    await p.waitForSelector('body[data-view=room]')
    await p.keyboard.press('e')
    await live()
    const box=await p.locator('#stage').boundingBox()
    await p.mouse.move(box.x+box.width*.5,box.y+box.height*.488)
    await p.mouse.wheel(0,-1100)
    await p.waitForFunction(()=>window.inspectionAudit.uploads.length>=3)
    await p.waitForTimeout(1300)
    assert.deepEqual(await save('#stage','waist'),[7680,4320])
    await p.keyboard.press('Escape')
    await p.waitForSelector('body[data-view=room]')
    await p.waitForFunction(()=>window.inspectionAudit.closed.length===window.inspectionAudit.uploads.length)
    assert.deepEqual(faults,[])
    console.log('PASS waist and texture release',await p.evaluate(()=>window.inspectionAudit))
    return
  }
  await p.goto(base+'/?seed=0&resolution=8k')
  await p.waitForSelector('body[data-view=room]')
  const room=await p.locator('#stage').evaluate(c=>[c.width,c.height])
  await selectResident(p,'dad')
  await button('watch')
  await live()
  await button('belongings')
  await button('inspect-coat')
  const kit=p.locator('canvas.inspect-print.kit[data-ready=true]')
  await kit.waitFor()
  await p.waitForFunction(()=>window.inspectionAudit.uploads.filter(h=>h===4096).length===3)
  await p.waitForTimeout(600)
  assert.deepEqual(await save('#stage','shirt'),[7680,4320])
  const box=await kit.boundingBox()
  await p.mouse.click(box.x+.34*box.width,box.y+.69*box.height)
  await button('take-out')
  await p.waitForSelector('canvas[data-held=key]')
  await p.waitForFunction(()=>window.inspectionAudit.uploads.filter(h=>h===8192).length===3)
  await p.waitForTimeout(500)
  assert.deepEqual(await save('canvas[data-held=key]','key'),[1997,1997])
  await button('ask-hand')
  await p.keyboard.press('Escape')
  await p.waitForSelector('body[data-view=room]')
  await p.waitForFunction(()=>window.inspectionAudit.closed.length>=6)
  assert.deepEqual(await p.locator('#stage').evaluate(c=>[c.width,c.height]),room)
  const audit=await p.evaluate(()=>window.inspectionAudit)
  assert.deepEqual(audit.closed,[4096,4096,4096,8192,8192,8192])
  console.log('inspection uploads and release',audit)
  await selectResident(p,'mom')
  await button('watch')
  await live()
  await button('belongings')
  await button('inspect-coat')
  await kit.waitFor()
  const apron=await kit.boundingBox()
  await p.mouse.click(apron.x+apron.width*.5,apron.y+apron.height*.55)
  await button('take-out')
  const note='canvas[data-held=sprig]'
  await p.waitForSelector(note)
  await p.waitForFunction(()=>window.inspectionAudit.uploads.length===9)
  await p.waitForTimeout(600)
  assert.deepEqual(await save(note,'print'),[1997,1997])
  await turnOver(p)
  assert.deepEqual(await save(note,'reverse'),[1997,1997])
  const centre=await p.locator(note).evaluate(c=>{
    const ctx=c.getContext('2d')
    return [.22,.78].map(t=>ctx.getImageData(c.width*t,c.height/2,1,1).data[3])
  })
  assert.deepEqual(centre,[255,255],'反面须完整覆盖两边，不能卡在窄侧边')
  await button('ask-herb')
  await p.keyboard.press('Escape')
  await p.waitForSelector('body[data-view=room]')
  await p.waitForFunction(()=>window.inspectionAudit.closed.length===9)
  const pages=await p.evaluate(()=>window.inspectionAudit)
  assert.deepEqual(pages.uploads.slice(6),[8192,8192,8192])
  assert.deepEqual(pages.closed,pages.uploads)
  console.log('paper uploaded and released',pages)
  await p.goto(base+'/?campaign=0&resolution=8k&new')
  await p.waitForSelector('body[data-view=room]')
  await walkToGate(p)
  await p.waitForSelector('#verbs:visible')
  await p.keyboard.press('e')
  await live()
  await p.mouse.click(715,128)
  await p.waitForTimeout(850)
  assert.deepEqual(await save('#stage','visitor'),[7680,4320])
  assert.deepEqual(await save('#inspectionBearing canvas','gate-inset'),[1328,747])
  await p.keyboard.press('Escape')
  await p.waitForSelector('body[data-view=room]')
  assert.deepEqual(faults,[])
  console.log('PASS native single-night inspection and campaign gate')
}
