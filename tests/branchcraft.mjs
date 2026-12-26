import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {riverX} from '../src/core/valley-space.js'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {moveZone} from '../src/core/grounds.js'
import {checkpoint} from '../src/core/checkpoint.js'
import {cutStart,branchLine} from '../src/render/branch-motion.js'
import {immersion} from '../src/core/river.js'
import {chores} from '../src/core/yard-work.js'
import {W,H} from '../src/render/lens.js'
import {bankAngle,riverTarget} from '../src/render/river-camera.js'
const out=process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/ManorLight/Branchcraft'
await mkdir(out,{recursive:true})
const b=await chromium.launch({headless:true,channel:process.env.CHROME_CHANNEL||'chrome'})
const width=960,height=540
const p=await b.newPage({viewport:{width,height}})
p.setDefaultTimeout(120000)
const errors=[]
p.on('pageerror',e=>{errors.push(e.message);console.error(e.stack)})
async function snap(id){
  console.log('View',id)
  await p.screenshot({path:out+'/'+id+'.jpg',quality:95})
}
const sample=()=>p.evaluate(()=>window.branchState())
const screen=({yard},[x,y])=>[(x*yard.scale+yard.x)*width/W,(y*yard.scale+yard.y)*height/H]
const wait=(condition,t=60000)=>p.waitForFunction(condition,undefined,{timeout:t})
const point=(pos,t)=>{
  const [a,b]=branchLine(pos,pos)
  return screen(pos,a.map((v,i)=>v+(b[i]-v)*t))
}
async function drag(at,dx,dy,snapshot){
  const {yard}=await sample()
  await p.mouse.move(...at)
  await p.mouse.down()
  await p.mouse.move(at[0]+dx*yard.scale*width/W,at[1]+dy*yard.scale*height/H,{steps:4})
  if(snapshot)await snap(snapshot)
  await p.mouse.up()
}
async function cut(snapshot){
  const pos=await sample()
  await drag(screen(pos,cutStart(pos)),36,0,snapshot)
  await p.waitForTimeout(520)
  assert.equal((await sample()).sapling?.cuts,pos.sapling.cuts+1)
}
async function thrust(){
  const pos=await sample()
  await p.mouse.move(...screen(pos,riverTarget('spear',pos,pos.time+1.3,bankAngle)))
  await p.mouse.down()
  await wait(()=>window.branchState().pull>.97)
  const now=await sample()
  await p.mouse.move(...screen(now,riverTarget('spear',now,now.time+immersion*chores.spear.seconds+.08,bankAngle)))
  await p.mouse.up()
  await wait(()=>window.branchState().active==='spear')
  await wait(()=>!window.branchState().active)
}
try{
  // Read only camera, simulation and inventory. Every interaction is a
  // pointer or keyboard event sent to this isolated, headless page.
  await p.route('**/src/vigil.js*',async route=>{
    const response=await route.fetch()
    const body=await response.text()+'\nwindow.branchState=()=>{const p=actor.person;return {id:p.id,zone:p.zone,heading:p.heading,yard:room.frame().yard,time:elapsed,x:p.x,y:p.y,walking:p.walking,held:!!p.fishing,craft:p.fishing?.craft,tool:p.fishing?.tool,pull:p.fishing?.pull,active:p.active?.chore,angle:props.bankAngle,sapling:run.life.sapling,fish:run.life.plan.chores?.spear}}'
    await route.fulfill({response,body})
  })
  // The walk along the entire trail has its own test in valley.mjs.
  // Start from a real empty-handed save at its endpoint in a new profile.
  const w=newHousehold(0),s=estate(w)
  initLife(s,w)
  moveZone(w.player,'yard',[riverX(2430),1096],0)
  const save=checkpoint(s,w,{box:{taken:false},soup:{delivered:false}},{radio:false,coals:false,hasKey:false})
  await p.addInitScript(data=>{
    if(!localStorage.getItem('pineveil.v1.auto'))localStorage.setItem('pineveil.v1.auto',data)
  },JSON.stringify(save))
  console.log('Load title')
  await p.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/?campaign=0',{waitUntil:'domcontentloaded'})
  await p.click('.primaryCover')
  console.log('Continue saved story')
  await p.waitForSelector('body[data-zone=yard]',{timeout:360000})
  await p.click('[data-speed="4"]')
  await wait(()=>!!window.branchState)
  await p.keyboard.press('r')
  await p.waitForTimeout(850)
  await snap('fallen')
  await p.mouse.click(...point(await sample(),.4))
  await wait(()=>window.branchState().craft)
  await p.waitForTimeout(800)
  await snap('pickup')
  await drag(point(await sample(),.8),0,-48,'lift')
  await wait(()=>window.branchState().sapling?.cuts===0)
  await wait(()=>window.branchState().held)
  await p.waitForFunction(t=>window.branchState().time>t+.45,(await sample()).time)
  await snap('knife')
  await cut('curl')
  await p.keyboard.press('Escape')
  await wait(()=>!window.branchState().held)
  await snap('carried')
  const saved=await p.evaluate(()=>JSON.parse(localStorage.getItem('pineveil.v1.auto')).estate.life.sapling)
  assert.deepEqual(saved,(await sample()).sapling)
  await p.mouse.click(...point(await sample(),.93))
  await wait(()=>window.branchState().craft)
  await p.waitForTimeout(450)
  await cut()
  await cut()
  await wait(()=>!window.branchState().held)
  await p.mouse.click(...point(await sample(),.93))
  await wait(()=>window.branchState().tool?.source==='sapling')
  await wait(()=>window.branchState().angle>1.22)
  await snap('creek')
  await p.mouse.click(width*.5,height*.45,{button:'right'})
  await wait(()=>!window.branchState().held&&!window.branchState().angle)
  await p.waitForTimeout(300)
  await p.mouse.click(...point(await sample(),.93))
  await wait(()=>window.branchState().tool?.source==='sapling')
  await wait(()=>window.branchState().angle>1.22)
  for(let i=0;i<6&&!(await sample()).fish;i++)await thrust()
  await wait(()=>!window.branchState().held)
  assert.equal((await sample()).fish.count,1)
  assert.equal((await sample()).sapling.cuts,3)
  assert.deepEqual(errors,[])
  console.log('PASS branch lifting, carving, partial save, carry, re-equip, catch',await sample())
}catch(e){
  console.error(e)
  await snap('error').catch(e=>console.error(e.message))
  console.error('Last state',await sample().catch(()=>null),await p.locator('body').innerText().then(t=>t.slice(-300)))
  throw e
}finally{
  await b.close()
}
