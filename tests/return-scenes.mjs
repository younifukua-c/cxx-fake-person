import assert from 'node:assert/strict'
import {original} from './estate-native.mjs'
import {survey} from './ground-input.mjs'
import {wildflowers} from '../src/core/wildflowers.js'

export async function returnScenes(page,out,report){
  const flower=wildflowers.find(f=>f.id==='daisy-bed')
  const {x,y,id}=flower
  const capture=async(zone,x,y,k,name)=>{
    await page.evaluate(([zone,x,y,k])=>{
      const room=farm.room
      room.homestead()
      room.zoom(k/room.frame().scale,0,0)
      const f=room.frame()[zone]
      room.pan(836-f.x-x*f.scale,470-f.y-y*f.scale)
    },[zone,x,y,k])
    if(zone==='yard'){
      await page.waitForFunction(()=>window.rayMap)
      assert.deepEqual(await page.evaluate(()=>window.rayMap),[3072,4096])
    }
    await page.waitForTimeout(1100)
    await original(page,out,report,name)
  }
  const walk=async point=>{
    await page.mouse.click(...await survey(page,'yard',point))
    await page.waitForFunction(([x,y])=>{
      const a=farm.player()
      return !a.walking&&a.zone==='yard'&&Math.hypot(a.x-x,a.y-y)<8
    },point,{timeout:55000})
  }
  try{
    await page.evaluate(async()=>{
      const {setEnvironment}=await import('/src/core/environment-preview.js')
      const s=farm.state()
      setEnvironment(s,'weather','clear')
      setEnvironment(s,'wind',0)
      setEnvironment(s,'minute',844)
    })
    await capture('hall',1322,374,2.5,'desk')
    await capture('yard',x,y-20,5,'daisy')
    await page.locator('[data-speed="4"]').click()
    await walk([376,548])
    await page.locator('[data-speed="1"]').click()
    await page.evaluate(id=>{
      const trace=window.flowerTrace=[]
      function sample(t){
        const m=farm.state().life.trampled?.marks[id]
        if(m)trace.push({t,bend:m.bend,wear:m.wear,held:m.held})
        if(!window.traceEnd)requestAnimationFrame(sample)
      }
      requestAnimationFrame(sample)
    },id)
    await walk([x,y])
    await page.waitForFunction(()=>flowerTrace.some(m=>m.held&&m.bend>.42),null,{timeout:4000})
    await page.waitForTimeout(1300)
    await capture('yard',x,y-24,5,'step')
    await walk([x-78,y+11])
    await page.waitForFunction(()=>flowerTrace.at(-1)?.bend<.1,null,{timeout:26000})
    const trace=await page.evaluate(()=>{window.traceEnd=true;return flowerTrace})
    const last=trace.findLastIndex(m=>m.held)
    const after=trace.slice(last+1)
    assert.ok(last>0&&after.length>4&&trace[last].bend>.42)
    assert.ok(after.every((m,i)=>!i||m.bend<=after[i-1].bend))
    assert.ok(after.some(m=>m.bend>.15&&m.bend<.4))
    report.recovery={pressed:trace[last],half:after.find(m=>m.bend<.4),end:after.at(-1),frames:after.length}
    console.log('Boot release',report.recovery)
    await capture('yard',x,y-20,5,'recovery')
    await page.mouse.click(...await survey(page,'yard',[x,y-19]),{button:'right'})
    const pull=page.locator('[data-intent=pull]')
    await pull.hover()
    assert.equal(await pull.getAttribute('data-plant'),id)
    await pull.click()
    await page.waitForFunction(id=>farm.state().life.trampled?.marks[id]?.pulled,id)
    assert.equal(await page.evaluate(()=>farm.state().life.cutFlowers.daisy),1)
    console.log('PASS step, release, recover and uproot the same daisy')
  }catch(error){
    await page.screenshot({path:out+'/failure.png'})
    console.log(report.errors,await page.evaluate(id=>{
      const a=farm.player()
      return {position:[a.zone,a.x,a.y],action:a.active?.task,mark:farm.state().life.trampled?.marks[id],trace:window.flowerTrace?.at(-1)}
    },id))
    throw error
  }
}
