import assert from 'node:assert/strict'
import {onEstate} from '../src/core/property-space.js'
import {television} from '../src/core/estate-layout.js'
import {nearbyPlants} from '../src/core/foot-plants.js'
import {depth} from '../src/core/country-space.js'

// Start from the real front door. The diagnostic only reads saved state
// and render calls. Pickup, tasting and dropping use ordinary pointer input.
export async function plantHands(browser,native=true){
  const p=await browser.newPage({viewport:{width:1440,height:810}})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{
    if(m.type()!=='error'||!native&&m.text().startsWith('THREE.WebGLRenderer:'))return
    errors.push(m.text().slice(0,300))
  })
  p.setDefaultTimeout(Number(process.env.PINEVEIL_TEST_TIMEOUT||90000))
  const camera=async(x,y)=>{
    const [u,v]=onEstate('yard',x,y)
    const [a,b]=television.screen
    return p.evaluate(([dx,dy])=>{
      const r=document.querySelector('#stage').getBoundingClientRect()
      const style=document.querySelector('#props [data-appliance=tv]').style
      const k=Number(style.getPropertyValue('--size'))
      return [r.x+r.width*(parseFloat(style.left)/100+k*dx/1672),r.y+r.height*(parseFloat(style.top)/100+k*dy/941)]
    },[u-a,v-b])
  }
  const read=()=>p.evaluate(()=>{
    const {hero,estate:{life}}=JSON.parse(localStorage.getItem('pineveil.v1.auto'))
    return {x:hero.x,y:hero.y,item:life.keptPlant?.item,placed:life.placed}
  })
  async function choose(x,y,id){
    const point=await camera(x,y)
    console.log(id,JSON.stringify(point))
    await p.mouse.click(...point,{button:'right'})
    const button=p.locator('#fieldIntent [data-intent='+id+']')
    await button.waitFor()
    assert.equal((await button.innerText()).trim(),'')
    await button.click()
  }
  const saved=async(field,n=0)=>p.waitForFunction(([field,n])=>{
    const life=JSON.parse(localStorage.getItem('pineveil.v1.auto')).estate.life
    return field==='held'?life.keptPlant?.item.bites===n:!life.keptPlant&&!!life.placed?.[field]
  },[field,n])
  const capture=async name=>p.screenshot({path:process.env.INSPECTION_OUTPUT+'/'+name+'.jpg',quality:96})
  const home=async()=>{
    await p.keyboard.press('Home')
    await p.waitForTimeout(750)
  }
  try{
    await p.goto('http://127.0.0.1:'+process.env.PORT+'/?campaign=0&new=1&lang=zh-CN')
    await p.locator('body[data-view=room][data-zone] #opening[hidden]').waitFor({state:'attached'})
    await home()
    const box=await p.locator('#stage').boundingBox()
    await p.mouse.move(box.x+box.width/2,box.y+box.height/2)
    await p.mouse.wheel(0,1200)
    await p.waitForTimeout(650)
    const centre=[box.x+box.width/2,box.y+box.height/2]
    const offset=await camera(488,443)
    await p.mouse.down({button:'right'})
    await p.mouse.move(2*centre[0]-offset[0],2*centre[1]-offset[1],{steps:3})
    await p.mouse.up({button:'right'})
    await p.waitForTimeout(600)
    const exit=await camera(488,443)
    console.log('exit',JSON.stringify(exit))
    await p.mouse.click(...exit)
    await p.waitForSelector('body[data-zone=yard]',{timeout:30000})
    await home()
    await p.mouse.click(...await camera(376,548))
    await p.waitForTimeout(2450)
    await home()
    const lawn=nearbyPlants({life:{}},392,580,52).find(item=>item.id.startsWith('lawn:'))
    await choose(lawn.x,lawn.y-lawn.height*Math.sqrt(1-depth**2)*.52,'pull')
    await saved('held')
    const {x,y,item}=await read()
    assert.equal(item.sourceId,lawn.id)
    if(native){
      await p.evaluate(async source=>{
        const {Scene}=await import(source)
        const draw=Scene.prototype.onAfterRender
        Scene.prototype.onAfterRender=function(renderer,scene,camera,...args){
          draw.call(this,renderer,scene,camera,...args)
          if(!camera.isOrthographicCamera)return
          const group=this.getObjectByName('house item plant')
          if(!group)return
          const gl=renderer.getContext()
          const list=renderer.renderLists.get(this,0)
          const drawn=[...list.opaque,...list.transparent].filter(({object})=>group.getObjectById(object.id))
          window.plantFrame={w:gl.drawingBufferWidth,h:gl.drawingBufferHeight,n:drawn.length,
            models:drawn.map(({object})=>object.name)}
        }
      },'/three/three.module.js')
      await p.mouse.move(...await camera(x,y-76))
      await p.mouse.wheel(0,-950)
      await p.waitForTimeout(900)
      await p.setViewportSize({width:7680,height:4320})
      await p.waitForFunction(()=>window.plantFrame?.w===7680&&plantFrame.h===4320&&
        ['Picked grass','Bundled stems','Fibrous roots'].every(name=>plantFrame.models.includes(name)))
      console.log('native',JSON.stringify(await p.evaluate(()=>window.plantFrame)))
      await capture('plant-in-hand')
      await p.setViewportSize({width:1440,height:810})
    }
    await home()
    await choose(x,y-88,'eatPlant')
    await saved('held',1)
    await choose(505,522,'throwItem')
    await saved(item.id)
    const landing=(await read()).placed[item.id]
    await p.waitForTimeout(1200)
    await p.mouse.click(...await camera(landing.x,landing.y-5))
    await saved('held',1)
    await home()
    const after=await read()
    assert.equal(after.item.id,item.id)
    assert.equal(after.item.portion,2/3)
    await choose(after.x,after.y-88,'dropHeld')
    await saved(item.id)
    assert.equal((await read()).placed[item.id].item.portion,2/3)
    assert.deepEqual(errors,[])
    console.log('PASS pick, taste, throw, retrieve and put down',item.id)
  }catch(e){
    console.log('failed',JSON.stringify(await read().catch(()=>null)),errors.slice(0,3))
    if(native)await capture('plant-failed').catch(()=>{})
    throw e
  }finally{await p.close()}
}

if(globalThis.headless){
  const browser=await globalThis.headless.launch()
  try{await plantHands(browser)}finally{await browser.close()}
}
