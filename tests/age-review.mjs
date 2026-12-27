import assert from 'node:assert/strict'
import {greyFraction} from '../src/core/aging.js'
import {skinWear} from '../src/render/skin-years.js'

// Read the live uniforms of the rendered material, not just the age on
// the parameter sheet. The close camera is levelled for the portrait.
async function monitor(p,actor){
  await p.evaluate(async ([source,actor])=>{
    const {Scene,Box3,Vector3}=await import(source)
    const proto=Scene.prototype,before=proto.onBeforeRender,after=proto.onAfterRender
    const plan=actor==='room'
    // The studio morphs a common head topology. Its mesh keeps the base
    // name, while the game records the applied identity on the stage.
    const target=plan?'Plan resident dad':'MH_GuWeidong'
    window.ageProbe={target}
    proto.onBeforeRender=function(renderer,scene,camera,...args){
      before.call(this,renderer,scene,camera,...args)
      if(plan||!camera.isPerspectiveCamera||renderer.getRenderTarget())return
      const face=scene.getObjectByName(target)
      if(!face)return
      const centre=new Box3().setFromObject(face).getCenter(new Vector3())
      camera.position.copy(centre).add(new Vector3(0,0,2400))
      camera.lookAt(centre)
      camera.fov=10
      camera.clearViewOffset()
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
    }
    proto.onAfterRender=function(renderer,scene,camera,...args){
      after.call(this,renderer,scene,camera,...args)
      if(renderer.getRenderTarget())return
      const gl=renderer.getContext()
      window.ageProbe.size=[gl.drawingBufferWidth,gl.drawingBufferHeight]
      if(gl.drawingBufferWidth!==7680)return
      const model=scene.getObjectByName(target)
      if(!model||!model.visible)return
      const list=renderer.renderLists.get(scene,0)
      const drawn=new Set([...list.opaque,...list.transparent].map(r=>r.object))
      const head=plan?model:scene
      const grey=[],wear=[]
      head.traverse(n=>{
        if(!drawn.has(n)||!n.material)return
        const u=renderer.properties.get(n.material).uniforms
        if(u?.hairGrey)grey.push(u.hairGrey.value)
        if(u?.skinWear)wear.push(u.skinWear.value)
      })
      if(grey.length||wear.length)
        window.ageFrame={grey:[...new Set(grey)],wear:[...new Set(wear)],size:[gl.drawingBufferWidth,gl.drawingBufferHeight]}
    }
  },['/three/three.module.js',actor])
}
export async function reviewAge(browser,id,port=process.env.PORT,out=process.env.INSPECTION_OUTPUT){
  const p=await browser.newPage({viewport:{width:1440,height:810}})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,600))})
  p.setDefaultTimeout(360000)
  const room=id==='room'
  try{
    const url='http://127.0.0.1:'+port+'/'
    await p.goto(url+(room?'?campaign=0&new=1&stats=edit':'?seed=1&inspect='+id))
    await p.locator(room?'body[data-view=room][data-zone] #opening[hidden]':'body[data-orbit=true] #stage[data-sculpt]').waitFor({state:'attached'})
    if(!room)assert.equal(await p.locator('#stage').getAttribute('data-sculpt'),id==='dad'?'MH_ZhouJianshan':'MH_ShenLan')
    await monitor(p,id)
    await p.setViewportSize({width:7680,height:4320})
    for(const age of room?[45,60,65,80]:[45]){
      if(room&&age!==45){
        await p.keyboard.press('p')
        await p.locator('#naturePanel [data-actor=dad]').click()
        await p.locator('#naturePanel [data-field=age]').fill(String(age))
        await p.locator('#naturePanel [data-sheet=close]').click()
      }
      await p.waitForFunction(wear=>window.ageFrame?.size[0]===7680&&
        window.ageFrame.wear.some(value=>Math.abs(value-wear)<1e-6),skinWear(age),{timeout:90000})
      const frame=await p.evaluate(()=>window.ageFrame)
      console.log(id,age,JSON.stringify(frame))
      assert.deepEqual(frame.size,[7680,4320])
      await p.screenshot({path:out+'/'+id+'-'+age+'.jpg',quality:96})
      for(const [values,goal] of [[frame.grey,greyFraction(age)],[frame.wear,skinWear(age)]]){
        assert.ok(values.length&&values.every(value=>Math.abs(value-goal)<1e-6),JSON.stringify({values,goal}))
      }
    }
    assert.deepEqual(errors,[])
  }catch(e){
    console.log('frame',JSON.stringify(await p.evaluate(()=>{
      const stage=document.querySelector('#stage')
      return [stage.width,stage.height,stage.dataset.sculpt,window.ageProbe,window.ageFrame]
    })))
    throw e
  }finally{
    if(errors.length)console.error(errors.slice(0,3))
    await p.close()
  }
}
if(globalThis.headless){
  const browser=await globalThis.headless.launch()
  try{
    for(const id of ['dad','mom','room'])await reviewAge(browser,id)
  }finally{await browser.close()}
}
