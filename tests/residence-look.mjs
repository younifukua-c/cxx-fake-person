import assert from 'node:assert/strict'

// The estate is letterboxed in this viewport. All gestures go through the
// browser, including moves completely outside the canvas and onto the HUD.
export async function residenceLook(page,out,report){
  const viewport=page.viewportSize(),wide={width:1280,height:540}
  const stage=page.locator('#stage'),trigger=page.locator('#estateParameters .trigger')
  const sample=report.look={}
  const shot=name=>page.screenshot({path:out+'/look-'+name+'.jpg',quality:92})
  const heading=()=>page.evaluate(()=>farm.room.eyes.frame().heading)
  const delta=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a))
  // Unwrap every frame. A slow machine can rotate through ±π between samples.
  const drift=()=>page.evaluate(async()=>{
    const read=()=>farm.room.eyes.frame().heading
    let last=read(),total=0
    for(let i=0;i<8;i++){
      await new Promise(requestAnimationFrame)
      const next=read()
      total+=Math.atan2(Math.sin(next-last),Math.cos(next-last))
      last=next
    }
    return total
  })
  async function wheel(amount){
    const before=await page.evaluate(()=>farm.room.eyes.camera.zoom)
    await page.mouse.wheel(0,amount)
    await page.waitForFunction(([zoom,sign])=>
      (zoom-farm.room.eyes.camera.zoom)*sign>.1,[before,Math.sign(amount)],{timeout:9000})
    return page.evaluate(async()=>{
      const camera=farm.room.eyes.camera
      let stable=0,previous=camera.zoom
      for(let i=0;i<180&&stable<3;i++){
        await new Promise(requestAnimationFrame)
        stable=Math.abs(previous-camera.zoom)<.0001?stable+1:0
        previous=camera.zoom
      }
      return camera.zoom
    })
  }
  try{
    await page.setViewportSize(wide)
    await trigger.waitFor({state:'visible',timeout:10000})
    const box=sample.box=await stage.boundingBox()
    assert.ok(box.x>40&&box.x+box.width<wide.width-40,'Expected two side margins')
    const move=(u,v=.5,steps=1)=>page.mouse.move(box.x+box.width*u,box.y+box.height*v,{steps})
    for(const [key,u,sign] of [['left',.24,-1],['right',.76,1]]){
      await move(.5)
      const start=await heading()
      await move(u,.5,5)
      const turn=sample[key]=delta(start,await heading())
      // The former low gain produced only 0.46 radians on this sweep.
      assert.ok(turn*sign>.65,key+' free look '+turn)
    }
    sample.cursor=await stage.evaluate(el=>getComputedStyle(el).cursor)
    assert.equal(sample.cursor,'default')
    await shot('wide')

    // A fixed ray through the actual pointer must stay on that pixel during
    // both wheel directions. A centre-only test would pass with broken zoom.
    const x=Math.round(box.x+box.width*.68),y=Math.round(box.y+box.height*.37)
    await page.mouse.move(x,y)
    const ray=await page.evaluate(async({box,x,y})=>{
      await new Promise(requestAnimationFrame)
      await new Promise(requestAnimationFrame)
      const cam=farm.room.eyes.camera
      return cam.position.clone().set(2*(x-box.x)/box.width-1,1-2*(y-box.y)/box.height,.5)
        .unproject(cam).sub(cam.position).normalize().toArray()
    },{box,x,y})
    for(const [key,amount] of [['in',-460],['out',460]]){
      const zoom=await wheel(amount)
      const error=await page.evaluate(({box,x,y,ray})=>{
        const cam=farm.room.eyes.camera
        const pos=cam.position.clone().fromArray(ray).multiplyScalar(200).add(cam.position).project(cam)
        return Math.hypot(box.x+(pos.x+1)*box.width/2-x,box.y+(1-pos.y)*box.height/2-y)
      },{box,x,y,ray})
      sample[key]={zoom,error}
      assert.ok(error<3,key+' wheel drifted '+error+' CSS pixels')
      if(key==='in')await shot('zoom')
    }
    assert.ok(sample.in.zoom>1.5&&Math.abs(sample.out.zoom-1)<.01)
    for(const [key,edge,sign] of [['east',wide.width-2,1],['west',2,-1]]){
      await move(sign>0?.99:.01,.34)
      await page.mouse.move(edge,wide.height*.34)
      const turns=sample[key]=[await drift(),await drift()]
      assert.ok(turns.every(v=>v*sign>.04),key+' stopped in the side margin '+turns)
    }
    await trigger.hover()
    assert.ok(await trigger.evaluate(el=>el.matches(':hover')))
    sample.hud=await drift()
    assert.ok(Math.abs(sample.hud)<.001,'Kept turning over the parameter button')
    await move(.99,.42)
    assert.ok(await drift()>.04,'Right edge did not resume')
    await wheel(-220)
    sample.brake=await drift()
    assert.ok(Math.abs(sample.brake)<.001,'Wheel did not stop the edge turn')
    await move(.5)
    await page.mouse.down({button:'right'})
    await move(.01,.42,5)
    sample.drag=await drift()
    await page.mouse.up({button:'right'})
    assert.ok(sample.drag<-.035,'Drag stopped turning at the left edge')
    sample.release=await drift()
    assert.ok(Math.abs(sample.release)<.001,'Turning continued after the button was released')

    const gaze=()=>page.evaluate(()=>farm.room.eyes.frame())
    const camera=page.locator('#fieldCamera [data-cam=open]')
    await move(.52,.45)
    const before=await gaze()
    await move(.62,.96)
    await page.mouse.wheel(0,-250)
    await move(.995,.975,8)
    await page.mouse.move(wide.width-1,wide.height*.98)
    await drift()
    assert.deepEqual(await gaze(),before,'View moved over the bottom row')
    await move(.5)
    assert.deepEqual(await gaze(),before,'View jumped when leaving the bottom row')
    await page.mouse.down({button:'right'})
    await move(.99,.97)
    await drift()
    await move(.45,.44)
    await page.mouse.up({button:'right'})
    assert.deepEqual(await gaze(),before,'Captured drag turned through the toolbar')
    await camera.hover()
    await drift()
    await camera.click()
    await page.locator('#fieldCamera.open [data-cam=close]').waitFor({state:'visible',timeout:8000})
    sample.camera=await gaze()
    assert.deepEqual(sample.camera,before,'Opening the camera changed the view')
    await page.locator('#fieldCamera [data-cam=close]').click()
  }catch(error){
    await shot('failed')
    throw error
  }finally{
    console.log('look',JSON.stringify(sample))
    await page.mouse.move(wide.width/2,wide.height/2)
    await page.setViewportSize(viewport)
  }
}
