import {campaignReady} from './gate-input.mjs'
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {country,depth} from '../src/core/country-space.js'
import {yard} from '../src/core/grounds.js'
import {ironEntry,perimeter} from '../src/core/property-line.js'
import {survey as surveyPoint} from './ground-input.mjs'
import {W,H} from '../src/render/lens.js'
import {minEstateScale} from '../src/render/manor-camera.js'
import {instrumentMaterials,recordMaterials} from './estate-materials.mjs'

const out=process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/EstateReach'
const tag=process.argv[2]||'survey'
await mkdir(out,{recursive:true})
if(process.platform==='win32')Object.assign(process.env,{TEMP:out,TMP:out,TMPDIR:out})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disk-cache-dir='+out+'/chrome']})
try{
  const p=await browser.newPage({viewport:{width:W,height:H}})
  const errors=[]
  p.on('pageerror',err=>{errors.push(err.message);console.error(err.stack)})
  p.on('console',msg=>{if(msg.type()==='error'){errors.push(msg.text());console.error(msg.text().slice(0,980))}})
  p.setDefaultTimeout(120000)
  const inventory=process.argv.includes('--materials')
  if(inventory)await instrumentMaterials(p)
  await p.route('**/src/vigil.js*',async r=>{
    const res=await r.fetch()
    await r.fulfill({response:res,body:await res.text()+
      '\nwindow.survey={room,player:()=>actor.person,day:()=>{run.minute=870}}'})
  })
  await p.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/?campaign=0&new=1')
  await p.waitForSelector('canvas[data-world=estate]')
  await campaignReady(p)
  const shot=async name=>{
    await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
    if(inventory)await recordMaterials(p,out,tag+'-'+name)
    await p.screenshot({path:out+'/'+tag+'-'+name+'.jpg',quality:95})
    console.log(name)
  }
  async function frame(x,y,scale){
    await p.evaluate(([x,y,k,w,h])=>{
      const {room}=survey
      room.homestead()
      room.zoom(k/room.frame().scale,0,0)
      const f=room.frame().yard
      room.pan(w/2-f.x-x*f.scale,h/2-f.y-y*f.scale)
    },[x,y,scale,W,H])
  }
  await p.mouse.dblclick(...await surveyPoint(p,'hall',[1870,925]))
  await p.mouse.move(12,326)
  await p.waitForFunction(()=>survey.player().zone==='yard'&&!survey.player().walking,null,{timeout:60000})
  await p.evaluate(()=>survey.day())
  for(const [name,x,y] of [['wall',...perimeter[1]],['west',...perimeter[3]],
    ['gate',ironEntry.x,ironEntry.y],['fork',1550,1550]]){
    await frame(x,y,minEstateScale)
    await shot(name)
  }
  // Sample a distant saved position without spending the game day in transit.
  // Movement at the destination uses the normal pointer, camera and gait.
  for(const [name,dx,dz] of [['north',0,-1],['westwood',-1,0],['south',0,1],['east',1,0]]){
    const [x,y]=yard.nearest([country.x+dx*314000,country.y+dz*314000*depth])
    await p.evaluate(([x,y])=>Object.assign(survey.player(),{x,y,gait:null})&&true,[x,y])
    await frame(x,y,minEstateScale)
    await shot(name)
    const goal=yard.nearest([x+410,y+62])
    const start=await p.evaluate(()=>survey.player().pace)
    await p.mouse.dblclick(W/2+(goal[0]-x)*minEstateScale,H/2+(goal[1]-y)*minEstateScale)
    await p.waitForFunction(start=>survey.player().pace>start+75,start,{timeout:15000})
    await p.waitForFunction(()=>!survey.player().walking,null,{timeout:24000})
    const at=await p.evaluate(()=>[survey.player().x,survey.player().y])
    assert.ok(Math.hypot(goal[0]-at[0],goal[1]-at[1])<2,JSON.stringify({goal,at}))
  }
  assert.deepEqual(errors,[])
  console.log('PASS continuous estate, overview, four remote walks')
}finally{await browser.close()}
