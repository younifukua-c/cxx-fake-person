import assert from 'node:assert/strict'
import {survey} from './ground-input.mjs'
import {depth} from '../src/core/country-space.js'
import {plantById} from '../src/core/plant-index.js'
import {nearbyPlants} from '../src/core/foot-plants.js'
import {original} from './estate-native.mjs'

export async function studyField(p,out,report,measure){
  const software=process.argv.includes('--software')
  const fine=report.veinMaps=[],scans=report.leafScans=[]
  p.on('response',response=>{
    if(response.ok()&&response.url().endsWith('-leaf-veins.webp'))fine.push(response.url().split('/').pop())
    if(response.ok()&&response.url().includes('/detail/broadleaf-'))scans.push(response.url().split('/').pop())
  })
  const photo=name=>p.screenshot({path:out+'/'+name+'.png'})
  const speed=n=>p.locator('[data-speed="'+n+'"]').click()
  const face=async point=>{
    await p.keyboard.press('Home')
    await p.waitForTimeout(460)
    const xy=await p.evaluate(async point=>{
      const a=farm.player(),f=farm.room.frame()[a.zone]
      const {feet}=await import('/src/core/walk-plane.js')
      const [x,y]=point??[a.x,feet(a)-a.height*.55]
      const box=document.getElementById('stage').getBoundingClientRect()
      return [box.left+(f.x+f.scale*x)*box.width/1672,box.top+(f.y+f.scale*y)*box.height/941]
    },point)
    return xy
  }
  async function arrive(point){
    await speed(4)
    await p.mouse.click(...await survey(p,'yard',point))
    await p.waitForFunction(([x,y])=>{
      const a=farm.player()
      return a.zone==='yard'&&!a.walking&&Math.hypot(a.x-x,a.y-y)<6
    },point,{timeout:50000})
    await speed(1)
  }
  async function garden(){
    await p.mouse.click(...await face())
    await p.locator('[data-intent=think]').click()
    await p.waitForFunction(()=>farm.state().people.zhou.reflection)
    report.thought=await p.locator('#toast').textContent()
    assert.ok(report.thought)
    await p.mouse.click(...await face())
    await p.locator('[data-intent=nature]').click()
    await p.locator('#naturePanel .selfRadar svg').waitFor()
    assert.ok((await p.locator('#naturePanel .selfRadar svg').boundingBox()).width>=200)
    await photo('self')
    await p.keyboard.press('Escape')
    await arrive([376,548])
    const lawn=nearbyPlants({life:{}},392,580,52).find(item=>item.id.startsWith('lawn:'))
    for(const id of [lawn.id,'daisy-bed']){
      const item=plantById(id)
      const xy=await face([item.x,item.y-item.height*Math.sqrt(1-depth**2)*.52])
      if(item.kind==='grass'){
        await p.mouse.move(...xy)
        await p.mouse.down({button:'right'})
        await p.mouse.move(xy[0]+33,xy[1]+20,{steps:3})
        await p.mouse.up({button:'right'})
        assert.equal(await p.locator('#fieldIntent').count(),0)
        await face()
      }
      await p.mouse.click(...xy,{button:'right'})
      const dot=p.locator('[data-intent=pull]')
      await dot.hover()
      const actual=await dot.getAttribute('data-plant')
      assert.equal(actual,id)
      await p.waitForTimeout(240)
      await photo(item.kind)
      await dot.click()
      await p.waitForFunction(()=>farm.player().active?.homeReach)
      await p.waitForFunction(id=>farm.state().life.trampled?.marks[id]?.pulled,id)
      report[item.kind]=await p.evaluate(()=>({grass:farm.state().life.cutGrass,flowers:farm.state().life.cutFlowers}))
      const held=await p.evaluate(()=>farm.player().heldPlant)
      assert.equal(held.sourceId,id)
      await p.mouse.click(...await face(),{button:'right'})
      await p.locator('[data-intent=dropHeld]').click()
      await p.waitForFunction(key=>!farm.player().heldPlant&&farm.state().life.placed?.[key]?.item.id===key,held.id)
    }
    assert.equal(report.grass.grass,1)
    assert.equal(report.flower.flowers.daisy,1)
  }
  try{
    p.setDefaultTimeout(software?120000:12000)
    await p.evaluate(async()=>{
      const {setEnvironment}=await import('/src/core/environment-preview.js')
      const s=farm.state()
      setEnvironment(s,'weather','clear')
      setEnvironment(s,'minute',844)
      setEnvironment(s,'season','summer')
    })
    if(!software)await garden()
    await arrive([-561,1055])
    const weather=async amount=>p.evaluate(async amount=>{
      const {setEnvironment}=await import('/src/core/environment-preview.js')
      setEnvironment(farm.state(),'rain',amount)
      setEnvironment(farm.state(),'wind',0)
    },amount)
    await weather(100)
    await p.waitForFunction(()=>farm.state().life.leafWater>.8,null,{timeout:35000})
    if(!software)report.wide=await measure()
    assert.equal(fine.length,0)
    assert.equal(scans.length,0)
    await p.evaluate(()=>{
      const room=farm.room
      room.zoom(5/room.frame().scale,0,0)
      const f=room.frame().yard
      room.pan(836-f.x+667*f.scale,470-f.y-809*f.scale)
      window.drawFoliage=true
    })
    await p.waitForTimeout(700)
    const waitForSheet=async()=>{
      try{
        await p.waitForFunction(()=>window.orchardDraw?.sheet===1&&window.orchardDraw.width===1672)
      }catch(e){
        console.log('Expected visible fruit tree',scans,await p.evaluate(()=>window.orchardDraw))
        throw e
      }
    }
    await waitForSheet()
    if(!software)report.close=await measure()
    // A fast master can replace the intermediate veins before their first fetch.
    assert.ok(fine.filter(name=>name==='orchard-leaf-veins.webp').length<=1)
    assert.deepEqual(scans,['broadleaf-diff.webp','broadleaf-nor_gl.webp'])
    for(const name of ['storm','retained']){
      if(name==='retained'){
        await weather(0)
        await p.waitForFunction(()=>farm.state().life.leafPressure<.07,null,{timeout:software?150000:20000})
      }
      await waitForSheet()
      const state=report[name]=await p.evaluate(()=>{
        const {leafWater,leafPressure}=farm.state().life
        return {leafWater,leafPressure,scale:farm.room.frame().scale}
      })
      assert.ok(state.leafWater>.5)
      await photo(name+'-viewport')
      if(process.argv.includes('--print'))await original(p,out,report,name,software?0:24)
    }
    assert.ok(report.storm.leafPressure>.8)
    assert.ok(report.retained.leafWater<report.storm.leafWater)
    if(!software)console.log(report.thought,report.flower,report.wide,report.close)
    console.log(report.storm,report.retained)
  }catch(error){
    await photo('failure')
    console.error(report.errors,await p.evaluate(()=>{
      const {x,y,zone,goal,active}=farm.player()
      return {x,y,zone,goal,task:active?.task,text:document.querySelector('#toast')?.textContent}
    }))
    throw error
  }
}
