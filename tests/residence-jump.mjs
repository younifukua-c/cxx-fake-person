import assert from 'node:assert/strict'

// Start in a normal new game. Only read the scene to verify the input.
export async function residenceJump(page,out,report){
  const check=report.jump={}
  const button=cmd=>page.locator('[data-cmd="'+cmd+'"]:visible').last()
  const slider=page.locator('[data-look-speed]:visible')
  const shot=name=>page.screenshot({path:out+'/'+name+'.jpg',quality:94})
  const turn=async()=>{
    const box=await page.locator('#stage').boundingBox()
    const x=box.x+box.width*.5,y=box.y+box.height*.5
    await page.mouse.move(x,y)
    const yaw=()=>page.evaluate(()=>farm.room.eyes.frame().heading)
    const start=await yaw()
    await page.mouse.move(x+box.width*.1,y,{steps:4})
    const d=await yaw()-start
    return Math.atan2(Math.sin(d),Math.cos(d))
  }
  try{
    check.normal=await turn()
    await page.keyboard.press('Escape')
    await button('page settings').click()
    assert.equal(await slider.inputValue(),'100')
    await slider.focus()
    await page.keyboard.press('Home')
    for(let i=0;i<5;i++)await page.keyboard.press('ArrowRight')
    assert.equal(await slider.inputValue(),'50')
    await shot('in-game-settings')
    await button('page pause').click()
    await button('close').click()
    await page.locator('#folio').waitFor({state:'hidden'})
    check.half=await turn()
    assert.ok(Math.abs(check.half/check.normal-.5)<.01)
    await page.evaluate(()=>{
      const camera=farm.room.eyes.camera
      const y=camera.position.y,values=window.jumpSamples=[]
      requestAnimationFrame(function inspect(){
        const j=farm.player().jump
        values.push([j?.phase??-1,j?.height??0,camera.position.y-y])
        if(values.length<150)requestAnimationFrame(inspect)
      })
    })
    await page.keyboard.down('Space')
    await page.waitForFunction(()=>jumpSamples.some(([t,h])=>t>0&&h>5))
    await page.waitForFunction(()=>!farm.player().jump)
    await page.keyboard.down('Space')
    await page.keyboard.up('Space')
    const frames=await page.evaluate(()=>jumpSamples)
    check.height=Math.max(...frames.map(f=>f[1]))
    check.eyeRise=Math.max(...frames.map(f=>f[2]))
    assert.ok(check.height>8&&check.eyeRise>8)
    assert.equal(await page.evaluate(()=>!!farm.player().jump),false)
    assert.ok(!await page.locator('#folio').isVisible())
    await page.keyboard.press('Escape')
    await button('home').click()
    await button('settings').click()
    assert.equal(await slider.inputValue(),'50')
    await shot('title-settings')
    await slider.focus()
    await page.keyboard.press('End')
    assert.equal(await slider.inputValue(),'250')
    assert.equal(await page.evaluate(()=>localStorage.getItem('pineveil.lookSpeed')),'250')
    check.title=true
  }catch(error){
    await shot('failed')
    throw error
  }finally{console.log('jump & sensitivity',JSON.stringify(check))}
}
