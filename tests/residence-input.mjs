import assert from 'node:assert/strict'

// Only place the test subject between cases. Navigation, zoom and all actions
// go through real keyboard and pointer events on the campaign canvas.
export async function residenceInput(page,out,report){
  const stage=page.locator('#stage')
  const box=await stage.boundingBox()
  const shot=name=>page.screenshot({path:out+'/'+name+'.jpg',quality:92})
  const wait=(fn,arg)=>page.waitForFunction(fn,arg,{timeout:24000})
  const read=()=>page.evaluate(()=>{
    const {room,visit}=farm,p=farm.player(),eyes=room.eyes,hit=eyes.hit(836,470.5)
    const {x,y,task,heading,seat,seatTask,daily,walking}=visit.focus.person
    return {x:p.x,y:p.y,zone:p.zone,task:p.task,heading:eyes.frame().heading,
      pose:{x,y,task,heading,seat,seatTask,daily,walking},
      zoom:eyes.camera.zoom,id:hit?.id,names:hit?.names,light:hit?.lightId,
      view:visit.focus.view,subject:visit.focus.subject,entry:farm.state().life.switches?.['pendant:entry']}
  })
  const track=report.controls={}
  async function record(label){
    const result=track[label]=await read()
    console.log(label,JSON.stringify(result))
    return result
  }
  async function stand(x,y,heading,tilt){
    await page.evaluate(({x,y,heading,tilt})=>{
      farm.controller.stop()
      const p=farm.player()
      Object.assign(p,{x,y,heading,target:heading})
      farm.room.eyes.connect(p)
      farm.room.eyes.pan(0,(-.15-tilt)/.00222)
    },{x,y,heading,tilt})
    await page.waitForTimeout(900)
  }
  async function resident(){
    // Look towards the actual walker, without selecting him in JavaScript.
    const scan=()=>page.evaluate(async()=>{
      const {eyePosition}=await import('/src/render/eye-camera.js')
      const eye=farm.room.eyes
      const misses=[]
      for(const name of ['dad','mom']){
        const p=farm.world.people[name].person
        const pos=eyePosition(p,eye.camera.position.clone()).sub(eye.camera.position)
        const {heading,pitch}=eye.frame()
        eye.pan((Math.atan2(pos.z,pos.x)-heading)/.00222,
          (pitch-Math.atan2(pos.y-58,Math.hypot(pos.x,pos.z)))/.00222)
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
        if(eye.sighted()===name)return {name}
        misses.push({name,actor:[p.x,p.y,p.task,p.zone],hit:eye.hit(836,470)?.names,nodes:[...eye.nodes.keys()]})
      }
      return {misses}
    })
    let pick=await scan()
    if(!pick.name){
      console.log('lounge',JSON.stringify(pick))
      await stand(670,417,-1.32,-.17)
      pick=await scan()
    }
    console.log('subject',JSON.stringify(pick))
    const found=pick.name
    assert.ok(found,'No sightline from lounge or kitchen')
    await page.keyboard.press('e')
    await record('pressed')
    await page.waitForFunction(name=>farm.visit.focus.view==='close'&&farm.room.eyes.detail?.id===name,found,{timeout:45000})
    await page.waitForTimeout(1150)
    const near=await record('near')
    assert.equal(near.subject,found)
    assert.equal(near.view,'close','人物仍在视野内时不应退出近看')
    assert.equal(await page.evaluate(()=>farm.room.eyes.detail?.root.parent===farm.room.eyes.scene),true)
    await shot('near')
    await page.keyboard.press('Escape')
    await wait(()=>farm.visit.focus.view==='room'&&!farm.room.eyes.detail)
    await record('back')
  }
  try{
    const origin=await record('origin')
    await page.keyboard.down('w')
    await wait(({x,y})=>Math.hypot(farm.player().x-x,farm.player().y-y)>18,origin)
    await page.keyboard.up('w')
    const stop=await record('walk')
    assert.ok(stop.x<origin.x)
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2)
    await page.mouse.wheel(0,-2000)
    await wait(()=>farm.room.eyes.camera.zoom>11.9)
    await record('zoom')
    await page.keyboard.press('r')
    await wait(()=>farm.room.eyes.camera.zoom<1.01)
    await page.mouse.down({button:'right'})
    await page.mouse.move(box.x+box.width*.63,box.y+box.height/2,{steps:4})
    await page.mouse.up({button:'right'})
    const turn=await record('turn')
    assert.ok(Math.abs(turn.heading-stop.heading)>.25)
    await stand(1020,674,-2.48,-.15)
    await resident()
    await stand(1307,662,1.16,-.09)
    const at=await page.evaluate(()=>{
      const e=farm.room.eyes
      const plate=e.scene.getObjectByName('Switch pendant:entry')
      const point=plate.getWorldPosition(e.camera.position.clone()).project(e.camera)
      const x=(1+point.x)/2,y=(1-point.y)/2
      const hit=e.hit(1672*x,941*y)
      return {x,y,light:hit?.lightId,names:hit?.names}
    })
    console.log('plate',at)
    assert.equal(at.light,'pendant:entry')
    await page.mouse.move(box.x+box.width*at.x,box.y+box.height*at.y)
    for(const on of [true,false]){
      if(on)await page.mouse.click(box.x+box.width*at.x,box.y+box.height*at.y)
      else await page.mouse.click(box.x+box.width/2,box.y+box.height/2)
      if(on){
        await wait(()=>farm.player().active?.homeReach)
        await shot('reach')
      }
      await wait(on=>farm.state().life.switches?.['pendant:entry']===on,on)
      const result=await record('entry-'+on)
      await shot('entry-'+on)
      assert.equal(result.light,'pendant:entry')
    }
    await stand(1307,662,1.16,-.09)
    await page.keyboard.press('e')
    await page.waitForTimeout(350)
    assert.equal((await record('solid')).view,'room')
    await page.mouse.click(box.x+box.width*.5,box.y+box.height*.5)
    await wait(()=>farm.player().zone==='yard')
    await shot('outside')
    await record('outside')
  }catch(error){
    console.log(report.errors,await page.evaluate(()=>document.body.innerText.slice(-280)))
    await record('failed')
    await shot('failed')
    throw error
  }
}
