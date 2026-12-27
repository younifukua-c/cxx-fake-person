import assert from 'node:assert/strict'
import {bedroomItems} from '../src/core/bedroom-layout.js'
import {television} from '../src/core/estate-layout.js'
import {W,H} from '../src/render/lens.js'

// Home resets the view. Pan until the target is clear of the HUD and
// roof, using the television as a fixed landmark in the same room.
async function centre(p,x,y){
  const box=await p.locator('#stage').boundingBox()
  const [u,v]=television.screen
  const centre=[box.x+box.width/2,box.y+box.height/2]
  for(let i=0;i<12;i++){
    const [a,b,k]=await p.locator('#props [data-appliance=tv]').evaluate(el=>
      [parseFloat(el.style.left)/100,parseFloat(el.style.top)/100,Number(el.style.getPropertyValue('--size'))])
    const dx=box.width*(.5-a-(x-u)*k/W),dy=box.height*(.5-b-(y-v)*k/H)
    if(Math.hypot(dx,dy)<6)return [centre[0]-dx,centre[1]-dy]
    const n=Math.max(1,Math.ceil(Math.max(Math.abs(dx)/box.width,Math.abs(dy)/box.height)*2))
    const [cx,cy]=centre
    const start=await p.evaluate(pts=>pts.find(([x,y])=>document.elementFromPoint(x,y)?.id==='stage'),
      [0,-.15,.15,-.2,.2].map(d=>[cx-dx/(2*n),cy-dy/(2*n)+d*box.height]))
    assert.ok(start,'exposed floor')
    await p.mouse.move(...start)
    await p.mouse.down({button:'right'})
    await p.mouse.move(start[0]+dx/n,start[1]+dy/n,{steps:4})
    await p.mouse.up({button:'right'})
    await p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))))
  }
  throw Error('bedroom remained out of frame')
}
async function bedside(p){
  await p.keyboard.press('Home')
  const box=await p.locator('#stage').boundingBox()
  await p.mouse.move(box.x+box.width/2,box.y+box.height/2)
  await p.mouse.wheel(0,1200)
  await p.waitForTimeout(450)
  const mark=p.locator('#places [data-item=ownBed]')
  if(!await mark.isVisible()){
    const target=await centre(p,...bedroomItems.ownBed.at)
    await p.mouse.click(...target)
    await p.waitForTimeout(1400)
    if(!await mark.isVisible())await centre(p,...bedroomItems.ownBed.icon.slice(2))
  }
  await mark.click({timeout:45000})
  await p.locator('#placeMenu [data-do=life-choose-plan]').click({timeout:25000})
  await p.locator('#folio[data-page=night]').waitFor({timeout:45000})
}

// One private, nonpersistent context. Never read an existing browser profile.
// The first three nights use only player inputs. The last pass loads a
// synthetic November 30 save, then crosses into winter via the ordinary bed.
export async function reviewCalendar(browser,port,out){
  assert.ok(port&&out)
  const p=await browser.newPage({viewport:{width:1440,height:810}})
  const errors=[]
  p.setDefaultTimeout(360000)
  p.on('pageerror',e=>errors.push(e.message))
  const url='http://127.0.0.1:'+port+'/?campaign=0&stats=off&lang=zh-CN'
  const heat=p.locator('#heatChip')
  const shot=name=>p.screenshot({path:out+'/'+name+'.jpg',quality:95})
  async function enter(cmd){
    await p.locator('#cover [data-cmd='+cmd+']').click()
    await p.locator('body[data-view=room][data-zone] #opening[hidden]').waitFor({state:'attached'})
    await heat.waitFor()
  }
  async function check(n,date,season){
    // The morning report closes before the room's next animation frame.
    await p.waitForFunction(date=>document.getElementById('heatChip')?.textContent.startsWith(date+' '),date,{timeout:25000})
    const state=await p.evaluate(()=>{
      const {day,life,guest,minute}=JSON.parse(localStorage.getItem('pineveil.v1.auto')).estate
      const bounds=id=>document.getElementById(id).getBoundingClientRect()
      return {day,season:life.season,automatic:life.followCalendar,guest,minute,
        clearance:bounds('vitals').left-bounds('heatChip').right}
    })
    console.log('calendar',JSON.stringify(state),await heat.textContent())
    assert.equal(state.day,n)
    assert.equal(state.season,season)
    assert.equal(state.automatic,true)
    assert.ok(state.clearance>=0)
    assert.ok((await heat.textContent()).startsWith(date+' '))
    if(n>1)assert.equal(state.guest,'leave')
  }
  async function night(){
    await bedside(p)
    await p.locator('#folio [data-cmd=sleep]').click()
    await p.locator('#folio[data-page=morning]').waitFor()
    await p.keyboard.press('Escape')
    await p.locator('#folio').waitFor({state:'hidden'})
  }
  try{
    await p.goto(url)
    await enter('new')
    await check(1,'10/1','autumn')
    await shot('opening')
    for(let i=2;i<=4;i++){
      await night()
      await check(i,'10/'+i,'autumn')
      await shot('morning-'+i)
    }
    // Load the title first so pagehide cannot overwrite the dated test save.
    await p.goto(url)
    await p.locator('#cover [data-cmd=continue]').waitFor()
    await p.evaluate(()=>{
      const key='pineveil.v1.auto'
      const entry=JSON.parse(localStorage.getItem(key))
      entry.estate.day=61
      delete entry.estate.life.followCalendar
      delete entry.estate.life.season
      localStorage.setItem(key,JSON.stringify(entry))
    })
    await p.reload()
    await enter('continue')
    await check(61,'11/30','autumn')
    await night()
    await check(62,'12/1','winter')
    await heat.click()
    const season=id=>p.locator('[data-do=life-season-'+id+']')
    await season('summer').click()
    assert.match(await heat.textContent(),/夏/)
    await season('auto').click()
    await check(62,'12/1','winter')
    const panel=p.locator('#heatPanel')
    assert.doesNotMatch(await panel.textContent(),/\b(?:heat|bath)\./)
    assert.equal(await panel.locator('.heatTitle small').textContent(),'第1年12月1日')
    const fits=()=>panel.evaluate(el=>el.scrollWidth<=el.clientWidth)
    assert.ok(await fits())
    await p.evaluate(async source=>{
      const {Scene}=await import(source)
      const draw=Scene.prototype.onAfterRender
      Scene.prototype.onAfterRender=function(renderer,...args){
        draw.call(this,renderer,...args)
        if(renderer.getRenderTarget())return
        const gl=renderer.getContext()
        if(gl.drawingBufferWidth===7680&&gl.drawingBufferHeight===4320)window.winterRendered=true
      }
    },'/three/three.module.js')
    await p.setViewportSize({width:7680,height:4320})
    await p.waitForFunction(()=>{
      const stage=document.querySelector('#stage')
      return window.winterRendered&&stage.width===7680&&stage.height===4320
    },null,{timeout:120000})
    await p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))))
    assert.ok(await fits())
    await shot('winter-8k')
    assert.deepEqual(errors,[])
    console.log('PASS new campaign, three unanswered nights, legacy November save, winter, manual and auto, 7680x4320')
  }catch(e){
    console.error(errors.slice(0,3),String(e).slice(0,380))
    await shot('calendar-failure')
    throw e
  }finally{await p.close()}
}
if(globalThis.headless){
  const browser=await globalThis.headless.launch()
  try{await reviewCalendar(browser,process.env.PORT,process.env.INSPECTION_OUTPUT)}
  finally{await browser.close()}
}
