import assert from 'node:assert/strict'
import {fruitTrees,fruitStage,fruitPoint} from '../src/core/orchard.js'
import {axeRack,estateTrees} from '../src/core/woodland.js'
import {W,H} from '../src/render/lens.js'
import {minEstateScale} from '../src/render/manor-camera.js'

async function moveCamera(p,x,y,k){
  await p.evaluate(([x,y,k,w,h])=>{
    const {room}=farm
    room.zoom(k/room.frame().scale,0,0)
    const f=room.frame().yard
    room.pan(w/2-f.x-x*f.scale,h/2-f.y-y*f.scale)
  },[x,y,k,W,H])
  await p.waitForTimeout(230)
}
export async function woodlandPlay(p,report,out){
  const tree=fruitTrees[0],ripe=tree.fruit.filter(f=>fruitStage({},1,f)==='ripe')
  const low=ripe.find(f=>f.height<200),high=ripe.find(f=>f.height>300)
  const log=report.actions=[]
  async function focus(x,y,k=2){
    await moveCamera(p,x,y,k)
    const stage=await p.locator('#stage').boundingBox()
    const at=[stage.x+stage.width/2,stage.y+stage.height/2]
    await p.mouse.move(...at)
    return at
  }
  async function choose(id,action,x,y,k){
    await focus(x,y,k)
    const bubble=p.locator('#actionBubbles[data-target^="tree:'+id+':"]')
    await bubble.locator('[data-action="'+action+'"]').click()
  }
  const speed=n=>p.locator('[data-speed="'+n+'"]').click()
  try{
    await speed(1)
    for(const fruit of [low,high]){
      await choose(fruit.id,'harvest',...fruitPoint(fruit),2.35)
      await p.waitForFunction(id=>farm.player().active?.treePick?.fruitId===id&&
        farm.player().phase/farm.player().active.duration>.35,fruit.id,{timeout:68000})
      const lift=await p.evaluate(()=>farm.player().active?.treePick?.lift)
      await p.screenshot({path:out+(fruit===low?'/reach.png':'/climb.png')})
      assert.equal(lift>0,fruit===high)
      await p.waitForFunction(id=>farm.state().life.orchard?.picked?.[id]===1,fruit.id,{timeout:10000})
      const held=await p.evaluate(()=>farm.player().heldPlant)
      assert.equal(held.sourceId,fruit.id)
      await p.mouse.click(...await focus(tree.x+(fruit===low?150:190),tree.y+52),{button:'right'})
      await p.locator('#fieldIntent [data-intent=dropHeld]').click()
      await p.waitForFunction(id=>!farm.player().heldPlant&&farm.state().life.placed?.[id]?.item?.id===id,
        held.id,{timeout:18000})
      log.push({fruit:fruit.id,lift,placed:held.id})
    }
    await speed(4)
    await choose('rack','takeAxe',axeRack[0],axeRack[1]-47)
    await p.waitForFunction(()=>farm.state().life.timber?.axe,null,{timeout:48000})
    const target=estateTrees.find(t=>t.kind==='elm')
    await choose(target.id,'fell',target.x,target.y-49,1.55)
    await p.waitForFunction(id=>farm.player().active?.tree?.id===id,target.id,{timeout:32000})
    await speed(1)
    await p.waitForTimeout(850)
    await p.screenshot({path:out+'/cut.png'})
    await p.waitForFunction(id=>farm.state().life.timber?.cuts?.[id]===1,target.id,{timeout:9000})
    const saved=await p.evaluate(()=>JSON.parse(localStorage.getItem('pineveil.v1.auto')).estate.life)
    for(const {fruit,placed} of log){
      assert.equal(saved.orchard.picked[fruit],1)
      assert.equal(saved.placed[placed].item.sourceId,fruit)
    }
    assert.equal(saved.timber.cuts[target.id],1)
    log.push({timber:saved.timber,apples:log.length})
    console.log(log)
    await p.waitForTimeout(850)
    await p.screenshot({path:out+'/fall.png'})
    await p.waitForTimeout(1600)
    await p.screenshot({path:out+'/stump.png'})
    if(process.argv.includes('--hike')){
      const pine=estateTrees.find(t=>t.kind==='pine'&&t.altitude>200&&t.x>11500&&!t.stump)
      await speed(4)
      await choose(pine.id,'fell',pine.x,pine.y-17,minEstateScale)
      await p.waitForFunction(id=>farm.player().active?.tree?.id===id,pine.id,{timeout:100000})
      await speed(1)
      await p.waitForTimeout(550)
      await p.screenshot({path:out+'/mountain.png'})
      await p.waitForFunction(id=>farm.state().life.timber.cuts[id]===1,pine.id,{timeout:12000})
      log.push({mountain:pine.id,altitude:pine.altitude})
      console.log('ridge',pine.id,pine.altitude)
    }
  }catch(e){
    console.log(await p.evaluate(()=>{
      const {x,y,zone,goal,walking,task}=farm.player()
      return {x,y,zone,goal,walking,task,message:document.querySelector('#toast')?.textContent}
    }))
    await p.screenshot({path:out+'/failure.png'})
    throw e
  }
}

export async function woodlandPerformance(p,report){
  report.framesPerView={}
  for(const [view,x,y] of [['orchard',-270,1100],['woods',-1420,430],['wide',-180,195],
    ['trail',7815,900],['ridge',12650,145],['outer',39530,6890],['horizon',116780,-17300],['return',-270,1100]]){
    await moveCamera(p,x,y,minEstateScale)
    await p.waitForTimeout(570)
    const sample=await p.evaluate(async()=>{
      const dist=[]
      let t=await new Promise(requestAnimationFrame)
      window.readFarm=true
      while(dist.length<90){
        const n=await new Promise(requestAnimationFrame)
        dist.push(n-t);t=n
      }
      dist.sort((a,b)=>a-b)
      const {heap,memory,triangles,draws}=window.farmView
      return {fps:+(1000*dist.length/dist.reduce((a,b)=>a+b)).toFixed(1),p95:+dist[85].toFixed(1),heap,memory,triangles,draws}
    })
    report.framesPerView[view]=sample
    console.log(view,sample.fps,sample.p95,sample.memory)
  }
  // Pan through fresh cells at running speed, then rapidly revisit the same
  // regions. Capture frame intervals during movement, not after settling.
  await moveCamera(p,34200,9800,minEstateScale)
  report.streaming=await p.evaluate(async()=>{
    const spans=[]
    for(let pass=0;pass<3;pass++){
      const dist=[]
      let t=await new Promise(requestAnimationFrame)
      for(let i=0;i<180;i++){
        farm.room.pan(pass===1?86:-86,Math.sin(i*.06)*16)
        const n=await new Promise(requestAnimationFrame)
        dist.push(n-t);t=n
      }
      window.readFarm=true
      while(window.readFarm)await new Promise(requestAnimationFrame)
      dist.sort((a,b)=>a-b)
      spans.push({fps:+(1000*dist.length/dist.reduce((a,b)=>a+b)).toFixed(1),
        p95:+dist[170].toFixed(1),max:+dist.at(-1).toFixed(1),
        ...window.farmView.memory,heap:window.farmView.heap})
    }
    return spans
  })
  console.log('pan',report.streaming)
}
