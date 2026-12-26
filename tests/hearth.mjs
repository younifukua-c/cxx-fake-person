// Capture the resident's scheduled trip from the armchair. Never teleport
// the actor, seek the animation, or touch a user's profile or live save.
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {W,H} from '../src/render/lens.js'
import {hearthMarks} from '../src/core/hearth.js'
import {level} from '../src/core/room.js'
import {fromStone} from './hearth-clearance.mjs'

const out=process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/HearthClearance/test'
await mkdir(out,{recursive:true})
Object.assign(process.env,{TEMP:out,TMP:out,TMPDIR:out})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disk-cache-dir='+out+'/chrome']})
try{
  const match=process.argv.includes('--match-before')
  const p=await browser.newPage({viewport:{width:1672,height:941},deviceScaleFactor:match?1:1.85})
  const faults=[]
  p.setDefaultTimeout(90000)
  p.on('pageerror',e=>{faults.push(e.message);console.error(e.message)})
  p.on('console',m=>{
    if(m.type()==='error'&&/Shader Error|WebGLProgram|VALIDATE_STATUS/.test(m.text()))faults.push(m.text())
  })
  const loaded=new Set()
  p.on('response',r=>{
    if(r.status()>=400)faults.push(r.url())
    else loaded.add(new URL(r.url()).pathname)
  })
  await p.route('**/src/vigil.js*',async route=>{
    const r=await route.fetch()
    await route.fulfill({response:r,body:await r.text()+`
      window.roomSample=()=>{
        const {x,y,task,walking,seat,zone,gait}=world.people.dad.person
        const feet=gait?.legs.map(({x,y,lift})=>[x,y,lift])
        return {x,y,task,walking,seat,zone,feet,hall:room.frame().hall??room.frame()}
      }`})
  })
  const classic=process.argv.includes('--classic')
  const mode=classic?'seed=0':'campaign=0&new=1'
  await p.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/?'+mode)
  await p.waitForSelector('body[data-view=room]').catch(async e=>{
    console.error(faults,await p.locator('body').innerText().then(t=>t.slice(0,180)))
    throw e
  })
  if(!classic)await p.waitForSelector('canvas[data-world=estate]')
  await p.keyboard.press('Home')
  await p.waitForTimeout(470)
  const {hall}=await p.evaluate(()=>roomSample())
  const b=await p.locator('#stage').boundingBox()
  const [u,v]=match?[450,470]:[175,354]
  await p.mouse.move(b.x+(hall.x+u*hall.scale)*b.width/W,b.y+(hall.y+v*hall.scale)*b.height/H)
  await p.mouse.wheel(0,-610)
  await p.mouse.move(20,45)
  await p.evaluate(()=>{
    window.steps=[]
    function track(){
      const {hall,...step}=roomSample()
      window.steps.push(step)
      if(steps.length<12000)requestAnimationFrame(track)
    }
    track()
  })
  const shot=async name=>{
    const data=await p.evaluate(()=>roomSample())
    console.log(name,JSON.stringify(data))
    await p.screenshot({path:out+'/'+name+'.png'})
  }
  await p.waitForTimeout(800)
  await shot('approach')
  await p.waitForFunction(()=>roomSample().task==='warm'&&!roomSample().walking,null,{timeout:130000})
    .catch(async error=>{await shot('timeout');throw error})
  await p.waitForTimeout(950)
  await shot('warm')
  await p.waitForFunction(()=>roomSample().walking&&roomSample().x>628,null,{timeout:55000})
  await shot('departure')
  const steps=await p.evaluate(()=>window.steps)
  await writeFile(out+'/steps.json',JSON.stringify(steps))
  assert.deepEqual(faults,[])
  if(!classic)for(const key of ['limewash','saddle','hearthrock','casement'])for(const slot of ['diff','nor_gl','rough']){
    const file='/art/estate/'+key+'-'+slot+'.webp'
    assert.ok(loaded.has(file),file+' missing')
  }
  const [x,y]=hearthMarks.tend.at
  assert.ok(steps.some(s=>s.task==='warm'&&!s.walking&&Math.hypot(s.x-x,s.y-y)<1))
  for(const s of steps){
    assert.ok(level.walkable([s.x,s.y]),'off the floor at '+[s.x,s.y])
    for(const foot of s.feet)assert.ok(fromStone(...foot)>30,'boot near the stone at '+foot)
  }
  console.log('captured',steps.length)
}finally{await browser.close()}
