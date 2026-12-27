import {campaignReady} from './gate-input.mjs'
// Use a new browser context and the public campaign. Never load a user's save.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import {bedroomItems} from '../src/core/bedroom-layout.js'
import {bathFixtures,familyBasinStation} from '../src/core/wash-layout.js'
import {kitchenStations} from '../src/core/kitchen-layout.js'
import {bathroomEntry} from '../src/core/estate-layout.js'
import {hooks,gearHeight} from '../src/core/coat-hooks.js'
import {depth} from '../src/core/country-space.js'
import {survey,groundPixel} from './ground-input.mjs'
import {choose,openPlace,waitWash} from './place-input.mjs'

const out=process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/BedroomLife/house-visit'
assert.match(out,/^E:[\\/]/i)
await mkdir(out,{recursive:true})
Object.assign(process.env,{TEMP:out,TMP:out,TMPDIR:out})
const args=process.env.SOFTWARE?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]
const browser=await chromium.launch({channel:'chrome',headless:true,args})
const page=await browser.newPage({viewport:{width:960,height:540}})
page.setDefaultTimeout(process.env.SOFTWARE?240000:50000)
const errors=[]
page.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,150))})
page.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
const shot=name=>page.screenshot({path:out+'/'+name+'.jpg',quality:94,timeout:30000})
async function open(id){
  if(id==='indoor')return openPlace(page,id)
  const mark=page.locator('#places :is([data-item="'+id+'"],[data-site="'+id+'"])')
  const item=bedroomItems[id]??kitchenStations[id]??bathFixtures[id]??familyBasinStation
  const point=item.icon.slice(2)
  console.log('approach',id)
  if(await mark.isVisible())await mark.click()
  else{
    const pixel=await survey(page,'hall',point)
    if(await mark.isVisible())await mark.click()
    else await page.mouse.click(...pixel)
  }
  await page.locator('#placeMenu').waitFor()
  assert.equal(await mark.getAttribute('aria-expanded'),'true',id)
  console.log('menu',id)
}
function saved(path,expected){
  return page.waitForFunction(([path,expected])=>{
    const life=JSON.parse(localStorage.getItem('pineveil.v1.auto'))?.estate.life
    return path.split('.').reduce((value,key)=>value?.[key],life)===expected
  },[path,expected],{polling:250})
}
async function toolsVisit(){
  for(const [index,id] of ['broom','mop'].entries()){
    const path='housekeeping.tools.'+id+'.holder'
    await open('cleaningRack')
    await choose(page,id)
    await saved(path,'zhou')
    const {x,y}=await page.evaluate(()=>JSON.parse(localStorage.getItem('pineveil.v1.auto')).hero)
    console.log('carrying',id,x,y)
    await page.mouse.click(...await groundPixel(page,'hall',[x,y-86]))
    await page.locator('[data-intent=cleanFloor]').click()
    await page.locator('#work span',{hasText:id==='broom'?'扫地':'拖地'}).waitFor()
    await page.waitForTimeout(370)
    await shot(id)
    await saved('housekeeping.floor.'+index+'.tool',id)
    await open('cleaningRack')
    await choose(page,'hangTool')
    await saved(path,undefined)
    console.log('returned',id)
  }
}
async function cupboardVisit(){
  const use=async(place,command,path,value)=>{
    await open(place)
    await choose(page,command)
    await saved(path,value)
    console.log(command,path,value)
  }
  await use('firstAid','takeItem','houseItems.firstAid.carrier','zhou')
  await open('firstAid')
  assert.equal(await page.locator('[data-do="life-choose-useHeld"]').count(),0)
  assert.ok(await page.locator('[data-do="life-choose-returnItem"]').isEnabled())
  await choose(page,'returnItem')
  await saved('houseItems.firstAid',undefined)
  const drawer='twinDrawer',lid='bedrooms.open.'+drawer
  await use(drawer,'open',lid,true)
  await use(drawer,'takeItem','houseItems.lighter.carrier','zhou')
  await use(drawer,'useHeld','houseItems.lighter.on',true)
  await shot('lighter')
  await use(drawer,'returnItem','houseItems.lighter',undefined)
  const [x,y]=hooks.flashlight
  const peg=[x,y-Math.sqrt(1-depth*depth)*gearHeight('flashlight',true)]
  await page.mouse.click(...await survey(page,'hall',peg))
  await saved('gear.flashlight.held',true)
  await page.keyboard.press('f')
  await saved('gear.flashlight.on',true)
  await use(drawer,'store-flashlight','gear.flashlight.storedIn',drawer)
  await saved('gear.flashlight.on',false)
  await use(drawer,'close',lid,false)
}
async function bathroomVisit(){
  for(const [id,action] of [['indoor','use'],['bathVanity','wash']]){
    await open(id)
    await choose(page,action)
    await waitWash(page)
    await page.waitForFunction(action=>{
      const data=JSON.parse(localStorage.getItem('pineveil.v1.auto'))
      const log=data?.estate.life.plan.hygiene?.zhou
      return log?.toilet>0&&(action==='use'||log.wash>log.toilet)
    },action,{polling:250})
    const {x,y}=await page.evaluate(()=>JSON.parse(localStorage.getItem('pineveil.v1.auto')).hero)
    console.log('finished',action,x,y)
    const [u,v]=id==='indoor'?bathroomEntry.toilet:bathFixtures[id].at
    assert.ok(Math.hypot(x-u,y-v)<8)
  }
  await open('bathVanity')
  await choose(page,'mirror')
  await page.locator('#aside').waitFor()
  await shot('impression')
  await page.keyboard.press('Escape')
}
async function washVisit(){
  for(const [id,mode] of [['shampoo','hair'],['gel','bathe']]){
    await open(id)
    await page.locator('#placeMenu [data-do="life-choose-care-'+mode+'"]').waitFor()
    await page.keyboard.press('Escape')
    await page.locator('#placeMenu').waitFor({state:'hidden'})
  }
  await open('bathTub')
  await shot('bath')
  await choose(page,'care-full')
  console.log('starting bath')
  await waitWash(page)
  console.log('bath complete')
  await saved('toiletries.gel',39)
  await saved('toiletries.shampoo',31)
  console.log('bathed')
  for(const id of ['basin','familyBasin']){
    await open(id)
    await choose(page,id==='basin'?'care-hands':'care-face')
    await saved('plan.hygiene.zhou.basin',id)
    await shot(id)
  }
  for(const [cmd,part] of [['closeSash','sash'],['closeCurtain','curtain'],['openCurtain','curtain'],['openSash','sash']]){
    await open('familyWindow')
    await choose(page,cmd)
    await saved('windows.familyWindow.'+part,cmd.startsWith('open'))
    if(part==='curtain')await shot(cmd)
  }
  for(const [action,path,value] of [['takeItem','houseItems.recipeBook.carrier','zhou'],
    ['useHeld','reading.recipeBook',1],['returnItem','houseItems.recipeBook',undefined]]){
    await open('recipeBook')
    await choose(page,action)
    await saved(path,value)
    if(action==='useHeld'){
      await page.locator('#aside').waitFor()
      await page.keyboard.press('Escape')
    }
  }
}
try{
  await page.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/?campaign=0&new=1')
  await campaignReady(page)
  await page.locator('#speed [data-speed="4"]').click()
  console.log('ready')
  const only=process.env.HOUSE_TEST
  const visits={bathroom:bathroomVisit,wash:washVisit,tools:toolsVisit,cupboard:cupboardVisit}
  if(only)await visits[only]()
  else for(const visit of Object.values(visits))await visit()
  assert.deepEqual(errors,[])
  console.log('House visit passed')
}catch(e){
  await shot('stopped').catch(()=>{})
  throw e
}finally{await browser.close()}
