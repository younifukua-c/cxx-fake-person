import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {resolve} from 'node:path'

const output=resolve(process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/Opening')
assert.match(output,/^E:[\\/]/i,'截图、录像与独立浏览器缓存须在 E 盘')
await mkdir(output,{recursive:true})
Object.assign(process.env,{TEMP:output,TMP:output,TMPDIR:output})
const viewport={width:1440,height:810},small={width:1024,height:640}
const record=process.argv.includes('--record')
const browser=await chromium.launch({headless:true,channel:process.env.CHROME_CHANNEL||'chrome',
  args:['--disk-cache-dir='+output+'/chrome','--disable-breakpad']})
const page=await browser.newPage({viewport,...record?{recordVideo:{dir:output,size:viewport}}:{}})
page.setDefaultTimeout(Number(process.env.PINEVEIL_TEST_TIMEOUT||45000))
const errors=[]
page.on('pageerror',e=>errors.push(e.stack||e.message))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,320))})
page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())})

const command=(id,host='#cover')=>page.locator(host+' [data-cmd="'+id+'"]:visible')
const press=key=>page.keyboard.press(key)
const shot=name=>page.screenshot({path:output+'/manor-'+name+'.jpg',quality:96})
const slot=id=>page.evaluate(id=>JSON.parse(localStorage.getItem('pineveil.v1.'+id))?.estate,id)
const title=()=>page.locator('body[data-view=title] #cover .coverPanel [data-cmd=new]').waitFor()
const sheet=key=>page.locator('#folio[data-page="'+key+'"]').waitFor()

// Check actual pointer targets, including clipping inside the letterboxed game.
async function stable(name,controls){
  await page.evaluate(()=>document.fonts.ready.then(()=>{}))
  await page.evaluate(()=>Promise.all(document.getAnimations().filter(a=>
    a.effect.target?.matches('.coverPanel,.entryScene')&&a.effect.getComputedTiming().endTime<2500
  ).map(a=>a.finished.catch(()=>{}))))
  await page.waitForTimeout(720)
  const missed=await page.locator(controls).evaluateAll(buttons=>{
    const frame=document.querySelector('#game').getBoundingClientRect()
    if(!buttons.length)return ['no buttons']
    return buttons.filter(button=>{
      const r=button.getBoundingClientRect()
      const top=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
      return r.left<frame.left-1||r.right>frame.right+1||r.top<frame.top-1||r.bottom>frame.bottom+1||
        !button.contains(top)
    }).map(button=>button.dataset.cmd||button.dataset.do)
  })
  await shot(name)
  assert.deepEqual(missed,[],name+' 超出可视区或被其他层挡住')
}

const menu=name=>stable(name,'#cover .coverPanel button:enabled:visible')
const hud=name=>stable(name,'#dock button:enabled:visible,#tools button:enabled:visible')

async function room(){
  await page.locator('body[data-view=room] #stage[data-world=estate]').waitFor()
  await page.locator('#opening:visible,#cover:visible,.estateLoading:visible').first().waitFor({state:'hidden'})
  await command('page warehouse','#dock').waitFor()
  await page.locator('#vitals:visible').waitFor()
  await page.locator('#tools [data-do=pause]').waitFor()
  await page.waitForFunction(()=>document.querySelector('#stage').width>0&&
    document.querySelector('#stage').height>0&&document.querySelector('#vitals').textContent.trim())
}

async function switchTitleLanguage(lang){
  assert.equal(await command('language').count(),0)
  await command('settings').click()
  await command('language').click()
  await page.locator('html[lang='+lang+'] #cover [data-cmd=back]').waitFor()
  await command('back').click()
  await title()
}

async function emptyMenu(){
  await title()
  assert.equal(await command('continue').count(),0)
  assert.equal(await slot('auto'),undefined)
  assert.equal(await page.title(),'共生')
  await page.locator('#cover.hasProps canvas.keepsakes:visible').waitFor()
  await menu('title')
  await checkLettering('XiaoWei')
  assert.ok(await command('survival').isDisabled())
  await command('settings').hover()
  await menu('gears')
  const scene=()=>page.locator('.entryScene').boundingBox()
  const roomBounds=await scene()
  await command('book').hover()
  await page.waitForTimeout(350)
  assert.equal(await page.locator('.coverPanel [data-selected]').getAttribute('data-cmd'),'book')
  await shot('hover')
  await page.mouse.down()
  await page.waitForTimeout(110)
  await shot('press')
  await page.mouse.up()
  await page.locator('#album').waitFor()
  await page.waitForTimeout(327)
  await shot('cover-in')
  await page.waitForTimeout(847)
  await shot('album')
  await command('tab cast','#album').click()
  await page.waitForTimeout(223)
  await shot('turn')
  await page.waitForTimeout(442)
  await shot('people')
  await page.locator('#album .leaves button').nth(1).click()
  await page.locator('#album .turnLeaf').waitFor({state:'detached',timeout:3500})
  assert.equal(await page.locator('#album .turnLeaf').count(),0)
  assert.equal(await page.locator('#album .leaves button').nth(1).getAttribute('aria-current'),'page')
  await press('Escape')
  await switchTitleLanguage('en-US')
  assert.equal(await page.title(),'Symbiosis')
  await menu('english')
  await checkLettering('Cinzel')
  await command('settings').click()
  await menu('english-settings')
  assert.deepEqual(await scene(),roomBounds)
  await page.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/?campaign=0')
  await title()
  assert.equal(await page.title(),'Symbiosis')
  await switchTitleLanguage('zh-CN')
  await page.setViewportSize(small)
  await menu('title-small')
  await command('new').focus()
  await press('ArrowDown')
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.cmd),'book')
  assert.equal(await command('load').count(),0)
  assert.ok(await command('survival').isDisabled())
  await press('Enter')
  await page.locator('#album').waitFor()
  await press('Escape')
  await title()
  await page.setViewportSize(viewport)
  await command('settings').click()
  await menu('settings')
  const motion=command('motion')
  const label=await motion.innerText()
  await motion.click()
  assert.notEqual(await motion.innerText(),label)
  await motion.click()
  assert.equal(await motion.innerText(),label)
  await command('back').click()
  await title()
}

async function checkLettering(face){
  const data=await page.locator('.mainMenu button span').evaluateAll((items,face)=>{
    const loaded=[...document.fonts].some(font=>font.family.includes(face)&&font.status==='loaded')
    const fonts=items.every(node=>getComputedStyle(node).fontFamily.includes(face))
    const fits=items.every(node=>node.getBoundingClientRect().width<=node.parentElement.clientWidth+1)
    return {loaded,fonts,fits}
  },face)
  assert.deepEqual(data,{loaded:true,fonts:true,fits:true},face+' 菜单字体及宽度')
}

async function enter(){
  const props=await page.locator('#cover canvas.keepsakes').elementHandle()
  if(process.argv.includes('--english')){
    await switchTitleLanguage('en-US')
  }
  // Observe the actual loading stage on first entry. No asset interception,
  // artificial delay, progress percentage or clock changes.
  const loading=page.locator('.estateLoading:visible')
  await Promise.all([
    loading.waitFor().then(async()=>{
      const text=await loading.innerText()
      assert.ok(text.trim(),'加载阶段须有可读状态')
      assert.equal(await page.locator('body').getAttribute('data-view'),'loading')
      await press('i')
      assert.equal(await page.locator('#folio').isVisible(),false)
      await page.waitForTimeout(470)
      await shot('loading')
      console.log('loading',text)
    }),
    command('new').click()
  ])
  await room()
  await page.locator('#fieldCamera.modeled .casework').waitFor()
  assert.ok(await props.evaluate(canvas=>canvas===document.querySelector('#fieldCamera .casework')&&
    !canvas.getContext('webgl2').isContextLost()),'相机接管菜单画布和有效的图形上下文')
  await props.dispose()
  await hud('room')
  assert.equal(await page.locator('#folio:visible,#dock [data-cmd="page jobs"],#dock [data-cmd="page night"]').count(),0)
  assert.equal((await slot('auto')).seed,0)
  const stock=command('page warehouse','#dock')
  assert.equal(await stock.getAttribute('aria-keyshortcuts'),'I')
  await stock.hover()
  await page.waitForTimeout(245)
  await shot('shortcut')
  assert.ok(await stock.locator('kbd').evaluate(k=>k.getBoundingClientRect().width>0&&Number(getComputedStyle(k).opacity)>.9))
  await press('m')
  await sheet('map')
  await page.waitForTimeout(330)
  await shot('map')
  await press('Escape')
  await press('i')
  await sheet('warehouse')
  if(process.argv.includes('--english')){
    await shot('inventory')
    const text=await page.locator('#folio').innerText()
    assert.doesNotMatch(text,/[\u4e00-\u9fff]/)
  }
  await press('Escape')
  await page.locator('#folio').waitFor({state:'hidden'})
  await page.mouse.move(780,350)
  await page.setViewportSize(small)
  await hud('room-small')
  await command('page warehouse','#dock').click()
  await sheet('warehouse')
  await press('Escape')
  await page.locator('#folio').waitFor({state:'hidden'})
  await page.setViewportSize(viewport)
}

async function resume(){
  await page.locator('#tools [data-do=pause]').click()
  await sheet('pause')
  if(process.argv.includes('--english')){
    await shot('pause')
    assert.doesNotMatch(await page.locator('#folio').innerText(),/[\u4e00-\u9fff]/)
  }
  await page.waitForTimeout(290)
  await shot('pause')
  await command('page settings','#folio').click()
  const language=()=>page.locator('html').getAttribute('lang')
  const previous=await language()
  const next=previous==='en-US'?'zh-CN':'en-US'
  for(const lang of [next,previous]){
    await command('language','#folio').click()
    await page.locator('html[lang='+lang+'] #folio .pauseLayout').waitFor()
    await page.waitForFunction(tag=>document.querySelector('#dock button').textContent.includes(tag),lang==='zh-CN'?'地图':'Map')
    await shot('pause-'+lang)
  }
  await press('Escape')
  await sheet('pause')
  await command('save','#folio').click()
  const manual=await slot('manual')
  assert.equal(manual.seed,0)
  await command('home','#folio').click()
  await title()
  await command('continue').waitFor()
  await menu('return')
  assert.equal(await command('load').count(),0)
  assert.ok(await command('manual').isEnabled())
  await checkLettering(previous==='en-US'?'Cinzel':'XiaoWei')
  await command('continue').focus()
  await press('ArrowDown')
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.cmd),'manual')
  await press('ArrowUp')
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.cmd),'continue')
  await page.emulateMedia({reducedMotion:'reduce'})
  assert.equal(await page.locator('.fallingRain').evaluate(x=>getComputedStyle(x).display),'none')
  await command('continue').click()
  await page.locator('body[data-view=room]').waitFor()
  await press('i')
  await sheet('warehouse')
  await press('Escape')
  await room()
  await hud('continued')
  // Save the active world again, so a new game accidentally started on
  // continue cannot be masked by an old auto-save still in local storage.
  await page.locator('#tools [data-do=pause]').click()
  await sheet('pause')
  await command('save','#folio').click()
  const active=await slot('manual')
  for(const key of ['seed','day','guest'])assert.equal(active[key],manual[key])
  await press('Escape')
}

try{
  await page.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/?campaign=0')
  await emptyMenu()
  if(!process.argv.includes('--menu')){
    await enter()
    await resume()
  }
  assert.deepEqual(errors,[])
  console.log('PASS Symbiosis',process.argv.includes('--menu')?'menu only':'menu, load, HUD, save and continue',output)
}catch(error){
  console.error(errors)
  await shot('failed').catch(()=>{})
  throw error
}finally{
  await page.close()
  await browser.close()
  if(record)console.log('video',await page.video().path())
}
