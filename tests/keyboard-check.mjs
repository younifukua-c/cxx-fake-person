import assert from 'node:assert/strict'
import {W,H} from '../src/render/lens.js'
import {minEstateScale} from '../src/render/manor-camera.js'

// Run after the opening hall captures. Read the daily scene through the
// farmstead probe, but drive the actual event listeners and animation clock.
export async function keyboardCheck(page){
  const {keyboard,mouse}=page
  const sample=()=>page.evaluate(()=>{
    const p=window.farm.player()
    return {zone:p.zone,x:p.x,y:p.y,speed:p.speed,walking:p.walking,running:!!p.running,sprinting:!!p.sprinting,
      goal:p.goal,energy:window.farm.state().people[p.id].energy}
  })
  const wait=async(fn,arg)=>{
    const result=await page.waitForFunction(fn,arg,{timeout:15000})
    try{return await result.jsonValue()}finally{await result.dispose()}
  }
  const report={start:await sample()}
  assert.equal(report.start.zone,'hall')
  const stop=async key=>{
    await keyboard.up(key)
    const stopped=await sample()
    assert.ok(!stopped.walking&&!stopped.running&&!stopped.sprinting&&stopped.speed===0&&stopped.goal==null,
      key+' release '+JSON.stringify(stopped))
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
    const later=await sample()
    assert.deepEqual([later.x,later.y],[stopped.x,stopped.y],key+' drifted after release')
    return stopped
  }
  try{
    await keyboard.down('a')
    report.walkSpeed=await wait(x=>{
      const p=window.farm.player()
      return p.walking&&!p.running&&p.x<x-16&&p.speed
    },report.start.x)
    const beforeSprint=await sample()
    await keyboard.down('Shift')
    const sprint=await wait(energy=>{
      const p=window.farm.player(),now=window.farm.state().people[p.id].energy
      return p.walking&&p.running&&p.sprinting&&p.speed>215&&now<energy&&{speed:p.speed,energy:now}
    },beforeSprint.energy)
    report.runSpeed=sprint.speed
    assert.ok(report.runSpeed>report.walkSpeed)
    await keyboard.up('Shift')
    await wait(()=>{
      const p=window.farm.player()
      return p.walking&&!p.running&&!p.sprinting
    })
    report.a=await stop('a')
    assert.ok(sprint.energy<beforeSprint.energy)
    for(const [key,axis,sign] of [['d','x',1],['w','y',-1],['s','y',1]]){
      const before=await sample()
      const target=key==='d'?report.start.x-20:before[axis]+sign*9
      await keyboard.down(key)
      await wait(([axis,sign,target])=>{
        const p=window.farm.player()
        return p.walking&&!p.running&&sign*(p[axis]-target)>0
      },[axis,sign,target])
      report[key]=await stop(key)
      assert.ok(sign*(report[key][axis]-before[axis])>0)
    }
  }finally{
    for(const key of ['Shift','a','d','w','s'])await keyboard.up(key)
  }

  const anchor=await page.evaluate(()=>{
    const stage=document.querySelector('#stage'),r=stage.getBoundingClientRect()
    for(const u of [.36,.65,.28,.75]){
      const x=r.x+r.width*u,y=r.y+r.height*.52
      if(document.elementFromPoint(x,y)===stage)return [x,y]
    }
  })
  assert.ok(anchor,'No free stage point for the zoom check')
  await mouse.move(...anchor)
  await mouse.wheel(0,-220)
  report.zoom=await wait(k=>window.farm.room.frame().scale>k&&window.farm.room.frame().scale,minEstateScale)
  await mouse.wheel(0,1250)
  await wait(k=>window.farm.room.frame().scale===k,minEstateScale)
  await mouse.wheel(0,-220)
  await wait(k=>window.farm.room.frame().scale>k,minEstateScale)
  await keyboard.press('Home')
  report.home=await page.evaluate(()=>window.farm.room.frame().hall)
  const {x,y,scale}=report.home
  assert.equal(scale,1.56)
  assert.ok(Math.abs(x+report.s.x*scale-W*.52)<.01)
  assert.ok(Math.abs(y+(report.s.y-72)*scale-H*.59)<.01)
  console.log('PASS keyboard walk, sprint, release and Home',report.walkSpeed,report.runSpeed,scale)
  return report
}
