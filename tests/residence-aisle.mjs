import assert from 'node:assert/strict'
import {depth} from '../src/core/country-space.js'

// Set only the starting feet and gaze. Subsequent motion goes through the
// same key events, collision checks and frame clock as the live campaign.
export async function residenceAisle(page,out,report){
  const results=report.aisle=[]
  async function face(at,heading){
    await page.evaluate(async({at,heading})=>{
      const {moveZone}=await import('/src/core/grounds.js')
      moveZone(farm.controller,'hall',at,heading)
      farm.room.eyes.connect(farm.player())
      window.readFarm=true
    },{at,heading})
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  }
  async function walk(at,to){
    const dx=to[0]-at[0],dz=(to[1]-at[1])/depth
    const length=Math.hypot(dx,dz)
    await face(at,Math.atan2(dz,dx))
    await page.keyboard.down('w')
    try{
      const result=await page.evaluate(async({at,dx,dz,length,depth})=>{
        const p=farm.player()
        let traveled=0,drift=0,narrow=0
        const times=[],path=[]
        for(let i=0;i<300&&traveled<length-6;i++){
          times.push(await new Promise(requestAnimationFrame))
          const x=p.x-at[0],z=(p.y-at[1])/depth
          path.push([times.at(-1),p.x,p.y,farm.room.eyes.frame().heading,p.blocker,p.goal?.slice(),farm.room.eyes.renderer.info.render.triangles,
            ...farm.world.all.filter(o=>o!==p&&!o.absent).map(o=>[o.id,o.x,o.y])])
          traveled=(x*dx+z*dz)/length
          drift=Math.max(drift,Math.abs(x*dz-z*dx)/length)
          narrow=Math.max(narrow,Math.abs(p.gait.squeeze))
        }
        return {at,end:[p.x,p.y],traveled,drift,narrow,frames:times.length,elapsed:times.at(-1)-times[0],path}
      },{at,dx,dz,length,depth})
      results.push(result)
      assert.ok(result.traveled>=length-6,'Stuck on the way to '+to)
    }finally{await page.keyboard.up('w')}
  }
  try{
    for(const [a,b] of [[[560,730],[280,645]],[[280,645],[560,730]],[[560,730],[560,799]]])await walk(a,b)
    await face([496,568],Math.PI/2-.45)
    // The patrol crosses this landing during the first few seconds. Wait
    // for a clear approach, just as we would before vaulting in play.
    await page.waitForFunction(depth=>farm.world.all.every(p=>p===farm.player()||p.absent||p.zone!=='hall'||
      Math.hypot(p.x-629,(p.y-694)/depth)>160),depth,{timeout:15000})
    await page.keyboard.down('w')
    await page.keyboard.press('Space')
    await page.waitForFunction(()=>farm.player().jump?.vault,null,{timeout:8000})
    await page.keyboard.up('w')
    await page.waitForFunction(()=>!farm.player().jump)
    const end=await page.evaluate(()=>[farm.player().x,farm.player().y])
    results.push({vault:end})
    assert.ok(end[0]>600&&end[1]>680)
    await page.screenshot({path:out+'/land.jpg',quality:94})
    if(process.argv.includes('--native')){
      const {original}=await import('./estate-native.mjs')
      await original(page,out,report,'south-window')
    }
    await face([350,661],-.32)
    const box=await page.locator('#stage').boundingBox()
    const move=x=>page.mouse.move(box.x+box.width*x,box.y+box.height*.48)
    await move(.28)
    const timing=await page.evaluate(async()=>{
      const values=window.turnSamples=[]
      window.measureTurn=true
      requestAnimationFrame(function sample(time){
        const eyes=farm.room.eyes,{triangles,calls}=eyes.renderer.info.render
        values.push([time,eyes.frame().heading,triangles,calls])
        if(window.measureTurn)requestAnimationFrame(sample)
      })
      return window.farmView?.adapter
    })
    for(let i=1;i<=48;i++){
      await move(.5-.22*Math.cos(i*Math.PI/24))
      await page.evaluate(()=>new Promise(requestAnimationFrame))
    }
    const frames=await page.evaluate(()=>{window.measureTurn=false;return turnSamples})
    const ms=frames.slice(1).map(([time],i)=>time-frames[i][0]).sort((a,b)=>a-b)
    report.turn={adapter:timing,ms50:ms[Math.floor(ms.length*.5)],ms95:ms[Math.floor(ms.length*.95)],frames}
    // Each of the 24 outbound angles is revisited on the way back.
    const changes=frames.slice(1).map((f,i)=>f[1]-frames[i][1]).filter(d=>Math.abs(d)>1e-6)
    assert.equal(changes.length,48)
    assert.ok(changes.slice(0,24).every(d=>d>0)&&changes.slice(24).every(d=>d<0))
    assert.ok(Math.abs(frames[0][1]-frames.at(-1)[1])<.00001)
    console.log('Turn',timing,report.turn.ms50,report.turn.ms95,frames.length)
  }finally{
    await page.keyboard.up('w')
    console.log('Aisles',JSON.stringify(results.map(({path,...stats})=>stats)))
  }
  for(const walk of results)if(walk.path){
    // The return trip can intersect a resident's patrol. A real sidestep is
    // valid only if traffic logged a close encounter and kept bodies apart.
    const avoiding=walk.path.some(([,x,y,,blocker,,,...others])=>others.some(([id,a,b])=>
      id===blocker&&Math.hypot(x-a,(y-b)/depth)<155))
    for(const [,x,y,,,,,...others] of walk.path)for(const [id,a,b] of others)
      assert.ok(Math.hypot(x-a,(y-b)/depth)>40,'Overlapped '+id)
    assert.ok(walk.drift<(avoiding?62:2),'Sideways drift from '+walk.at)
  }
}
