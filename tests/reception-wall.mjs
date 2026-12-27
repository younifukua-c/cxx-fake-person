import {campaignReady} from './gate-input.mjs'
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const out=process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/ReceptionWall'
const tag=process.argv[2]||'after'
await mkdir(out,{recursive:true})
if(process.platform==='win32')Object.assign(process.env,{TEMP:out,TMP:out,TMPDIR:out})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disk-cache-dir='+out+'/chrome']})
try{
  const p=await browser.newPage({viewport:{width:1672,height:941}})
  const errors=[]
  p.setDefaultTimeout(180000)
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
  await p.route('**/src/vigil.js*',async r=>{
    const res=await r.fetch()
    await r.fulfill({response:res,body:await res.text()+'\nwindow.wallCamera=room;window.wallPlayer=()=>actor'})
  })
  await p.route('**/src/render/estate-view.js*',async r=>{
    const res=await r.fetch()
    const body=(await res.text()).replace('const world=createEstate(true)','$&;window.wallScene=world.scene;window.wallThree=T')
    await r.fulfill({response:res,body})
  })
  await p.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/?campaign=0&new=1')
  await p.waitForSelector('canvas[data-world=estate]')
  await campaignReady(p)
  await p.mouse.move(18,345)
  async function capture([name,x,y,k]){
    const lens=await p.evaluate(([x,y,k])=>{
      const room=window.wallCamera
      room.homestead()
      room.zoom(k/room.frame().scale,0,0)
      room.pan(836-x*k,470-y*k)
      return room.frame().hall
    },[x,y,k])
    await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
    await p.screenshot({path:out+'/'+tag+'-'+name+'.jpg',quality:97})
    console.log(name,lens)
  }
  for(const view of [['detail',990,423,3.18],['desk',1130,452,2.04],['room',900,450,1.12]])await capture(view)
  const {pass,clearance}=await p.evaluate(()=>{
    const T=window.wallThree,wall=window.wallScene.getObjectByName('Office')
    const back=new T.Vector3(0,0,-1).transformDirection(wall.matrixWorld)
    const pass=[[64,120],[64,163],[64,176],[64,86],[12,120],[33,160]].map(([x,y])=>{
      const eye=wall.localToWorld(new T.Vector3(x,y,35))
      return new T.Raycaster(eye,back,0,65).intersectObject(wall,true).length===0
    })
    const above=wall.localToWorld(new T.Vector3(67,115,-6))
    const hits=new T.Raycaster(above,new T.Vector3(0,-1,0),0,38).intersectObject(wall,true)
    const plaster=hits.find(hit=>hit.object.material.isMeshPhongMaterial)
    return {pass,clearance:plaster.distance-hits[0].distance}
  })
  assert.deepEqual(pass,[true,true,false,false,false,false],'opening, arch, sill and solid sides')
  assert.ok(clearance>1,'the timber ledge must stand proud of the plaster')
  assert.ok(await p.evaluate(()=>window.wallPlayer().takeSeat('stool')))
  await p.waitForFunction(()=>window.wallPlayer().person.gait.seat===1,null,{timeout:30000})
  assert.equal(await p.evaluate(()=>window.wallPlayer().person.seat),'stool')
  await capture(['seat',990,423,3.18])
  assert.deepEqual(errors,[])
  console.log('PASS opening, solid sides, material clearance, seated player')
}finally{await browser.close()}
