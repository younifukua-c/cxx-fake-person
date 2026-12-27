import {campaignReady} from './gate-input.mjs'
import {chromium} from 'playwright-core'
import {survey} from './ground-input.mjs'
import {choose} from './place-input.mjs'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {riverX} from '../src/core/valley-space.js'
import {rackSegment} from '../src/render/fishing-motion.js'
import {vertical} from '../src/render/actor-contacts.js'
import {depth} from '../src/core/gait.js'
import {immersion} from '../src/core/river.js'
import {chores} from '../src/core/yard-work.js'
import {W,H} from '../src/render/lens.js'
import {sites} from '../src/core/grounds.js'
import {bankAngle,riverTarget} from '../src/render/river-camera.js'
const out=process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/ManorLight/valley'
await mkdir(out,{recursive:true})
const b=await chromium.launch({headless:true,channel:process.env.CHROME_CHANNEL||'chrome'})
const p=await b.newPage({viewport:{width:1600,height:900}})
// Optional silent animation review, sampled from the game's 3D canvas.
// Fixed simulation steps are for pose review, never a live FPS measurement.
const record=process.argv.includes('--record')
let encoder,finished
const framerate=24
if(record)await p.exposeFunction('creekFrame',data=>{
  if(!encoder){
    encoder=spawn('ffmpeg',['-loglevel','error','-y','-f','image2pipe','-framerate',String(framerate),
      '-vcodec','mjpeg','-i','pipe:0','-an','-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2',
      '-c:v','libx264','-pix_fmt','yuv420p','-threads','2',
      '-preset','veryfast','-crf','16','-movflags','+faststart',out+'/creek.mp4'],
      {windowsHide:true,stdio:['pipe','ignore','inherit']})
    finished=once(encoder,'exit')
    encoder.stdin.on('error',e=>console.error('Frame stream closed',e.message))
  }
  if(!encoder.stdin.destroyed)encoder.stdin.write(Buffer.from(data,'base64'))
})
p.setDefaultTimeout(Number(process.env.PINEVEIL_TEST_TIMEOUT||75000))
const errors=[]
p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
p.on('console',m=>{if(m.type()==='error'){console.error(m.text());errors.push(m.text())}})
const snap=id=>p.screenshot({path:out+'/'+id+'.jpg',quality:96})
const state=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('pineveil.v1.auto')).estate)
async function drag(x,y,u,v){
  await p.mouse.move(x,y)
  await p.mouse.down()
  await p.mouse.move(u,v,{steps:5})
  await p.mouse.up()
}
// Read only the live camera and simulation clock. All input goes through
// the game's normal keyboard, screen picking and mouse capture.
const sample=()=>p.evaluate(()=>window.riverState())
function screen({yard},x,y){
  return [(x*yard.scale+yard.x)*1600/W,(y*yard.scale+yard.y)*900/H]
}
async function arrive(site){
  const [x,y]=sites[site].iconAt
  const mark=p.locator('#places [data-site="'+site+'"]')
  if(await mark.isVisible())await mark.click()
  else await p.mouse.click(...await survey(p,'yard',[x,y]))
  await p.waitForSelector('#placeMenu:visible')
  assert.equal(await mark.getAttribute('aria-expanded'),'true')
  assert.ok(await p.locator('.riverHint').isHidden())
  assert.ok(!(await sample()).active)
  if(site==='river'){
    await p.keyboard.press('Escape')
    assert.ok(await p.locator('#placeMenu').isHidden())
    assert.ok(!(await state()).life.riverBucket)
    await mark.click()
  }
  await choose(p,{river:'work-draw',fishing:'rack',woodlot:'work-split'}[site])
  await p.waitForFunction(([x,y])=>{
    const s=window.riverState()
    return !s.walking&&Math.hypot(s.x-x,s.y-y)<1
  },sites[site].at,{timeout:14000})
  if(site!=='fishing')await p.waitForSelector('.riverHint:visible')
  await p.waitForTimeout(1050)
  await snap(site)
  console.log('At',site,await sample())
}
async function pick(tool,photo=tool){
  const [[x,h,z],[u,k,v]]=rackSegment(tool)
  const point=screen(await sample(),.32*x+.68*u,(.32*z+.68*v)*depth-(.32*h+.68*k)*vertical)
  await p.mouse.click(...point)
  await p.waitForFunction(t=>window.riverState().tool===t,tool,{timeout:5000})
  assert.equal(await p.locator('#toast:visible',{hasText:'架子'}).count(),0)
  if(record)await p.waitForFunction(()=>window.riverState().held>.82)
  else await p.waitForTimeout(900)
  await snap(photo)
}
async function thrust(miss){
  const pos=await sample()
  const target=miss?[riverX(2670),944]:riverTarget('spear',pos,pos.time+1.43,bankAngle)
  await p.mouse.move(...screen(pos,...target))
  await p.mouse.down()
  await p.waitForFunction(()=>window.riverState().pull>.96,undefined,{timeout:record?18000:5000})
  if(!miss)await snap('aim')
  const now=await sample()
  if(!miss)await p.mouse.move(...screen(now,...riverTarget('spear',now,now.time+immersion*chores.spear.seconds+.08,bankAngle)))
  await p.mouse.up()
  await p.waitForFunction(()=>window.riverState().active==='spear',undefined,{timeout:5000})
  await p.waitForFunction(()=>{const s=window.riverState();return s.contact!=null||!s.active},undefined,{timeout:9000})
  const impact=await sample()
  if(impact.contact!=null){
    if(miss)assert.equal(impact.caught,false)
    if(impact.caught||miss){
      if(impact.caught)await p.waitForFunction(()=>window.riverState().progress>.75||!window.riverState().active)
      assert.equal(await p.locator('#work span').count(),0)
      await snap(miss?'splash':'catch')
    }
  }
  await p.waitForFunction(()=>!window.riverState().active,undefined,{timeout:record?36000:12000})
}
async function done(id){
  await p.waitForFunction(id=>JSON.parse(localStorage.getItem('pineveil.v1.auto')).estate.life.plan.chores?.[id],id,{timeout:12000})
  console.log('PASS',id,(await state()).stock)
}
try{
  await p.route('**/src/vigil.js*',async route=>{
    const response=await route.fetch()
    const body=await response.text()+'\nwindow.riverState=()=>{const p=actor.person;return {yard:room.frame().yard,time:elapsed,x:p.x,y:p.y,walking:p.walking,tool:p.fishing?.tool,pull:p.fishing?.pull,active:p.active?.chore,progress:p.active?p.phase/p.active.duration:0,contact:p.active?.contact,caught:p.active?.caught,angle:props.bankAngle}}'
    const film=record?body
      .replace('const dt=clamp((now-then)/1000,0,.15)','const dt=window.filming?1/'+framerate+':clamp((now-then)/1000,0,.15)')
      .replace('device.frame(view,','if(window.filming)window.creekFrame(stage.toDataURL("image/jpeg",.96).split(",")[1]);device.frame(view,')
      .replace('tool:p.fishing?.tool','held:p.fishing?.elapsed,tool:p.fishing?.tool'):body
    await route.fulfill({response,body:film})
  })
  await p.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/?campaign=0&new=1')
  await campaignReady(p)
  await p.click('[data-speed="4"]')
  await snap('house')
  const initial=await sample()
  await p.keyboard.press('k')
  await p.waitForTimeout(350)
  const idle=await sample()
  assert.ok(!idle.walking)
  assert.deepEqual(idle.yard,initial.yard)
  assert.equal(await p.locator('#waterAccess').count(),0)
  const landing=await survey(p,'yard',[riverX(2430),1096])
  const surveyed=await sample()
  assert.ok(!surveyed.walking)
  const [u,v]=screen(surveyed,riverX(2430),1096)
  assert.ok(Math.hypot(u-landing[0],v-landing[1])<12,'right drag must pan to the intended ground')
  await p.mouse.click(...landing)
  await p.waitForFunction(()=>window.riverState().walking,null,{timeout:5000})
  await p.keyboard.press('r')
  await p.waitForSelector('body[data-zone=yard]')
  await p.waitForFunction(()=>window.riverState().x>5000,undefined,{timeout:95000})
  const walk=await sample()
  const [px,py]=screen(walk,walk.x,walk.y)
  assert.ok(px>100&&px<1500&&py>170&&py<840,'keeper must stay in shot while walking')
  await snap('trail')
  await p.waitForFunction(x=>Math.abs(window.riverState().x-x)<12&&!window.riverState().walking,riverX(2430),{timeout:110000})
  await p.keyboard.press('r')
  await p.waitForTimeout(900)
  await snap('valley')
  await arrive('river')
  const bank=await sample()
  const [x,y]=riverTarget('draw',bank,0,bankAngle)
  await drag(...screen(bank,x,y),...screen(bank,x,y-55))
  await done('draw')
  assert.ok((await state()).life.riverBucket)
  await p.waitForFunction(()=>!window.riverState().angle)
  await arrive('fishing')
  assert.equal(await p.locator('[data-do=life-choose-work-spear]').count(),0)
  if(record)await p.evaluate(()=>{window.filming=true})
  await pick('spear')
  await p.mouse.click(805,430)
  assert.ok(!(await sample()).active)
  await thrust(true)
  assert.ok(!(await state()).life.plan.chores?.spear)
  assert.equal((await sample()).tool,'spear')
  await p.keyboard.press('Escape')
  await p.waitForFunction(()=>!window.riverState().angle)
  await pick('branch')
  for(let i=0;i<6&&!(await state()).life.plan.chores?.spear;i++)await thrust(false)
  await done('spear')
  if(record)await p.evaluate(()=>{window.filming=false})
  await p.waitForFunction(()=>!window.riverState().angle)
  const harvest=await state()
  assert.equal(harvest.life.plan.chores.spear.count,1)
  assert.ok(harvest.life.plan.chores.spear.quiet>0)
  // Tools are available even while the shallows are quiet.
  await pick('spear','quiet')
  await thrust(true)
  assert.equal((await state()).stock.food,harvest.stock.food)
  await p.mouse.click(800,440,{button:'right'})
  await p.waitForFunction(()=>!window.riverState().angle)
  await p.mouse.move(800,500)
  await p.mouse.wheel(0,475)
  await p.waitForTimeout(450)
  await arrive('woodlot')
  const axe=await sample()
  await drag(...screen(axe,riverX(2180),1140),...screen(axe,riverX(2180),1210))
  await done('split')
  assert.deepEqual(errors,[])
}catch(e){
  console.log('last',await sample().catch(()=>null))
  await snap('error')
  console.error(errors,await p.locator('body').innerText().then(t=>t.slice(-380)))
  throw e
}finally{
  await b.close()
  if(encoder){
    encoder.stdin.end()
    assert.equal((await finished)[0],0)
  }
}
