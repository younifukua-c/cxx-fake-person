import {playURL,outputFor} from './play-session.mjs'
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const output=outputFor('household')
await mkdir(output,{recursive:true})
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
const page=await browser.newPage({viewport:{width:1440,height:810}})
page.setDefaultTimeout(30000)
const faults=[]
page.on('pageerror',e=>{faults.push(e.message);console.error(e.stack)})
page.on('console',m=>{
  if(m.type()==='error'||m.text().includes('Orbit unavailable'))console.log(m.text().slice(0,950))
})
page.on('response',r=>{if(r.status()>=400){faults.push(r.url());console.error(r.status(),r.url())}})
const wait=n=>page.waitForTimeout(n)
const shot=name=>page.screenshot({path:output+'/'+name+'.jpg',quality:95})
const press=k=>page.keyboard.press(k)
const click=act=>page.locator('button[data-do="'+act+'"]:visible').first().click()
const person=id=>page.locator('[data-person="'+id+'"]')
async function select(id){
  const spot=await page.waitForFunction(id=>{
    const r=document.querySelector('[data-person="'+id+'"]').getBoundingClientRect()
    for(const k of [.38,.25,.54,.62]){
      const x=r.x+r.width/2,y=r.y+r.height*k
      if(document.elementFromPoint(x,y)?.id==='stage')return [x,y]
    }
  },id)
  await page.mouse.click(...await spot.jsonValue())
  await page.locator('#verbs strong').getByText(id==='mom'?'母亲':id==='dad'?'父亲':'来客').waitFor()
}
async function inspectHand(){
  // Locate the visible hand on the actual animated mesh, then click it
  // through the regular gesture handler, without revealing the clue.
  await page.mouse.move(720,400)
  await page.mouse.wheel(0,680)
  await page.waitForTimeout(650)
  const hit=await page.evaluate(async()=>{
    const {Scene,Box3,Vector3,Raycaster}=await import('/three/three.module.js')
    const saved=Scene.prototype.onBeforeRender
    return new Promise(resolve=>{
      const timer=setTimeout(()=>{Scene.prototype.onBeforeRender=saved;resolve(null)},5000)
      Scene.prototype.onBeforeRender=function(renderer,scene,camera,...rest){
        saved.call(this,renderer,scene,camera,...rest)
        if(!camera.isPerspectiveCamera)return
        let target
        const ray=new Raycaster()
        const part=node=>{
          let label
          for(;node;node=node.parent){
            if(!node.visible)return null
            label??=node.userData.part
          }
          return label
        }
        this.traverseVisible(node=>{
          if(target||!node.isMesh||part(node)!=='hand')return
          const pt=new Box3().setFromObject(node,true).getCenter(new Vector3()).project(camera)
          if(Math.abs(pt.y)>.85||Math.abs(pt.x)>.9)return
          ray.setFromCamera(pt,camera)
          const first=ray.intersectObject(scene,true).find(h=>part(h.object))
          if(first&&part(first.object)==='hand')target=pt
        })
        if(!target)return
        clearTimeout(timer)
        Scene.prototype.onBeforeRender=saved
        const r=document.querySelector('#stage').getBoundingClientRect()
        resolve([r.x+(1+target.x)*r.width/2,r.y+(1-target.y)*r.height/2])
      }
    })
  })
  assert.ok(hit,'Expected a visible hand on the resident')
  await page.mouse.click(...hit)
}
try{
  await page.goto(playURL+'/?seed=0')
  await page.waitForSelector('body[data-view=room]')
  await wait(800)
  await shot('live')
  const dad=await person('dad').boundingBox(),mom=await person('mom').boundingBox()
  await wait(4900);await shot('dinner')
  await wait(3670);await shot('fireplace')
  assert.notEqual((await person('mom').boundingBox()).x,mom.x)
  assert.notEqual((await person('dad').boundingBox()).x,dad.x)
  for(const id of ['dad','mom']){
    await select(id)
    await shot(id+'-talk')
    await click('watch')
    await page.waitForSelector('body[data-orbit=true] #stage[data-sculpt]')
    await shot(id+'-close')
    await inspectHand()
    await wait(470);await shot(id+'-detail')
    await click('ask-hand')
    await wait(650)
    assert.match(await page.locator('#line').textContent(),id==='mom'?/碗/:/钥匙/)
    await press('t');await click('ask-duty')
    await wait(500)
    assert.match(await page.locator('#line').textContent(),id==='mom'?/切/:/枪/)
    await press('Escape')
    await page.waitForSelector('body[data-view=room]')
    await wait(2200)
  }
  await shot('after')
  await select('gu');await click('watch')
  await page.waitForSelector('body[data-orbit=true] #stage[data-sculpt]')
  await shot('guest-inspection');await press('Escape')
  assert.deepEqual(faults,[])
  console.log('PASS autonomous activities, selected both parents, family portraits, close inspection and distinct lines, return to guest')
}catch(e){
  console.log((await page.locator('body').innerText()).slice(0,400))
  await shot('household-error');throw e
}finally{await browser.close()}
