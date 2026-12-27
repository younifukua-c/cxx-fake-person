// Layout and pointer testing only. A small viewport hosts the game's CSS
// container at each target width. No game renderer, server or player profile.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync} from 'node:fs'
import {chromium} from 'playwright-core'

const origin='https://panels.invalid'
if(process.platform==='win32'){
  const cache='E:/temp/Pineveil/PlayerPanels'
  mkdirSync(cache,{recursive:true})
  Object.assign(process.env,{TEMP:cache,TMP:cache,TMPDIR:cache})
}
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',
  headless:true,args:['--disable-gpu','--disable-webgl']})
const errors=[]
const page=await browser.newPage({viewport:{width:1152,height:648}})
page.setDefaultTimeout(4000)
page.on('pageerror',e=>errors.push(e.message))

// Only serve the interface, modules and language files in this checkout.
await page.route('**/*',route=>{
  const {origin:host,pathname:path}=new URL(route.request().url())
  if(host!==origin)return route.abort()
  if(path==='/'){
    const html=readFileSync('public/index.html','utf8').replace(/<script.*|<link rel="preload".*/g,'')
    return route.fulfill({contentType:'text/html; charset=utf-8',body:html})
  }
  if(/^\/src\/[\w/.-]+\.(js|json)$/.test(path)||/^\/[\w-]+\.css$/.test(path)){
    const file=path.startsWith('/src/')?path.slice(1):'public'+path
    const type=path.endsWith('.css')?'text/css':path.endsWith('.json')?'application/json':'application/javascript'
    return route.fulfill({contentType:type+'; charset=utf-8',body:readFileSync(file)})
  }
  return route.abort()
})

async function mount(lang){
  await page.goto(origin)
  await page.evaluate(async lang=>{
    const {loadLanguage}=await import('/src/languages.js')
    document.documentElement.lang=await loadLanguage(lang)
    Object.assign(document.body.dataset,{view:'room',run:'true'})
    document.body.classList.add('still')
    const {newHousehold}=await import('/src/core/household.js')
    const {estate}=await import('/src/core/estate.js')
    const {initLife}=await import('/src/core/daily-life.js')
    const {heatPanel}=await import('/src/ui/heat-panel.js')
    const {naturePanel}=await import('/src/ui/nature-panel.js')
    const {campaignPage}=await import('/src/ui/campaign-pages.js')
    const w=newHousehold(0),s=estate(w)
    s.day=365*9+62
    initLife(s,w)
    const meal=s.life.plan.meals[0]
    meal.began=meal.start
    s.minute=meal.start+15
    const get=id=>document.getElementById(id)
    get('opening').hidden=true
    get('lifeHud').hidden=false
    const heat=heatPanel(s,w,()=>{})
    get('lifeHud').addEventListener('click',e=>{
      const name=e.target.closest('[data-do]')?.dataset.do
      if(name?.startsWith('life-'))heat.command(name.slice(5))
    })
    const sheet=naturePanel(get('naturePanel'),s,w,()=>{})
    window.updateStatus=()=>sheet.update({x:0,y:0,scale:1},performance.now())
    window.showStatus=()=>{
      sheet.toggle()
      updateStatus()
    }
    window.showPage=page=>{
      const el=get('folio')
      el.hidden=!page
      el.dataset.page=page
      el.innerHTML=page?campaignPage(s,{page,id:'zhou',playerId:'zhou'}):''
    }
  },lang)
}

async function size(width){
  await page.evaluate(w=>{
    const game=document.getElementById('game')
    Object.assign(game.style,{width:w+'px',position:'fixed',inset:'0 auto auto 0',
      transform:'scale('+Math.min(1,1150/w)+')',transformOrigin:'top left'})
  },width)
}

async function dimensions(id,selectors){
  return page.locator(id).evaluate((el,selectors)=>{
    const fields=[el,...el.querySelectorAll(selectors)]
    const overflowing=fields.filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className+' '+e.innerText.slice(0,33))
    const rect=el.getBoundingClientRect(),box=document.getElementById('game').getBoundingClientRect()
    return {width:el.offsetWidth,font:+parseFloat(getComputedStyle(el).fontSize).toFixed(2),
      visible:rect.top>=box.top&&rect.bottom<=box.bottom+1&&rect.left>=box.left&&rect.right<=box.right+1,overflowing}
  },selectors)
}

async function test(width,lang){
  await size(width)
  await page.locator('#heatChip').click()
  const panel=page.locator('#heatPanel')
  assert.doesNotMatch(await panel.textContent(),/\b(?:heat|bath)\./)
  assert.equal(await panel.locator('.heatTitle small').textContent(),lang==='en-US'?'Year 10 · 12/1':'第10年12月1日')
  for(const field of ['span','small']){
    const lines=await panel.locator('.heatTitle '+field).evaluate(node=>{
      const range=document.createRange()
      range.selectNodeContents(node)
      return new Set([...range.getClientRects()].map(r=>r.top)).size
    })
    assert.equal(lines,1,'Header wraps at '+width+' '+lang)
  }
  assert.equal(await panel.locator('.serveOptions button').count(),2)
  for(const name of ['summer','auto']){
    const control=panel.locator('[data-do=life-season-'+name+']')
    await control.click()
    assert.equal(await control.getAttribute('aria-pressed'),'true')
  }
  const heat=await dimensions('#heatPanel','.heatTitle,.weatherLine,.seasons,.serveOptions,.mealReading,.heatObjects>div,.heatObjects>div>div')
  const list=panel.locator('.heatObjects>div')
  await list.evaluate(el=>el.scrollTop=0)
  if(process.env.PANEL_OUTPUT&&(width===960||width===7680)){
    await page.screenshot({path:process.env.PANEL_OUTPUT+'/'+lang+'-'+width+'.png'})
  }
  await panel.locator('[data-do=life-serve-towel]').click()
  await panel.locator('[data-do=life-serve-cancel]').click()
  assert.equal(await panel.locator('.serveOptions button').count(),2)
  const end=await list.evaluate(el=>{
    el.scrollTop=el.scrollHeight
    const row=el.lastElementChild.getBoundingClientRect(),box=el.getBoundingClientRect()
    return el.scrollTop>0&&row.top>=box.top&&row.bottom<=box.bottom+1
  })
  assert.ok(end,'Last reading must be reachable')
  assert.equal(await panel.evaluate(e=>e.scrollTop),0)
  await panel.locator('.heatTitle button').click()
  assert.ok(await panel.isHidden())
  await page.evaluate(()=>showStatus())
  const status=[]
  for(let i=0;i<4;i++){
    const tab=page.locator('#naturePanel [data-tab="'+i+'"]')
    await tab.click()
    assert.equal(await tab.getAttribute('aria-pressed'),'true')
    await page.evaluate(async()=>{
      await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)))
      updateStatus()
    })
    status.push(await dimensions('#naturePanel','.natureTabs,.natureFields,.natureReadout,.natureFoot,.attribute,.career'))
  }
  await page.locator('#naturePanel [data-sheet=close]').click()
  const books=[]
  for(const name of ['warehouse','trade','pause']){
    await page.evaluate(name=>showPage(name),name)
    books.push(await dimensions('#folio .folioBody','.content,.tabbar,.goodsRow,.market,.crew,.pauseNav'))
  }
  await page.evaluate(()=>showPage(''))
  for(const stats of [heat,...status,...books]){
    assert.ok(stats.visible,lang+' '+width+' clipped '+JSON.stringify(stats))
    assert.deepEqual(stats.overflowing,[],lang+' '+width+' horizontal overflow')
    assert.ok(stats.font>=.009*width)
  }
  for(const stats of [heat,...status])assert.ok(stats.width>=.22*width&&stats.width<=.33*width)
  console.log('PASS',lang,width,'heat',heat.width,'status',status[0].width,'folio',books[0].width,'font',heat.font)
}

try{
  for(const lang of ['zh-CN','en-US']){
    await mount(lang)
    // Includes the logical widths for a Full HD display at 125%, 150% and 200%.
    for(const w of [960,1280,1440,1536,1920,3840,7680])await test(w,lang)
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
