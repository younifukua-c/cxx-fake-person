import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'

const output=process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/Studio/inspection'
const url='http://127.0.0.1:'+(process.env.PORT||2050)+'/'
await mkdir(output,{recursive:true})
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
const p=await browser.newPage({viewport:{width:1440,height:810}})
const faults=[]
p.on('pageerror',error=>faults.push(error.message))
p.on('response',r=>{if(r.status()>=400)faults.push(r.url())})
const action=id=>p.locator('[data-do="'+id+'"]:visible').first().click()
const snap=name=>p.screenshot({path:output+'/normal-'+name+'.jpg',quality:96})
const visible=selector=>p.locator(selector).first().waitFor()
const key=name=>p.keyboard.press(name)
async function orbit(dx){
  await p.mouse.move(690,407)
  await p.mouse.down()
  await p.mouse.move(690+dx,407,{steps:12})
  await p.mouse.up()
}
async function follow(side){
  await p.evaluate(async()=>{
    const {Scene,Vector3}=await import('/three/three.module.js')
    const render=Scene.prototype.onBeforeRender
    Scene.prototype.onBeforeRender=function(renderer,scene,camera,...args){
      if(camera.isPerspectiveCamera)this.traverseVisible(obj=>{
        if(obj.userData.part!=='phone')return
        const centre=new Vector3().setFromMatrixPosition(obj.matrixWorld)
        const glass=new Vector3(0,0,1).transformDirection(obj.matrixWorld)
        window.offerPose={x:centre.x,yaw:Math.atan2(glass.x,glass.z),
          facing:glass.dot(camera.position.clone().sub(centre).normalize())}
      })
      return render.call(this,renderer,scene,camera,...args)
    }
  })
  await key('r')
  const poses=[]
  for(const [index,dx] of [-108,108,108].entries()){
    await orbit(dx)
    await p.waitForTimeout(1480)
    poses.push(await p.evaluate(()=>window.offerPose))
    await snap(side+'-follow-'+index)
  }
  console.log(side,poses.map(s=>[Math.round(s.x),s.yaw.toFixed(2),s.facing.toFixed(2)]))
  for(let i=1;i<poses.length;i++){
    const d=poses[i].x-poses[i-1].x
    assert.ok(d>25&&d<99,'hand moves a little towards the player')
    assert.ok(poses[i].yaw-poses[i-1].yaw>.20,'glass turns towards player')
  }
  assert.ok(poses.every(s=>s.facing>.79),'visible from both sides')
  await key('r')
}
const save=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('pineveil.v1.auto')).estate)
const waitLine=part=>p.waitForFunction(text=>{
  const line=document.querySelector('#line')
  return !line.hidden&&line.textContent.includes(text)
},part)
async function enter(seed,side,working=false){
  await p.goto(url+'?seed='+seed+'&inspect=gu&demo=phone'+(working?'&device=working':''))
  await visible('body[data-view=close][data-gesture=phone][data-orbit=true] #stage[data-sculpt]')
  const cast=await p.evaluate(async seed=>{
    const {newHousehold}=await import('/src/core/household.js')
    return newHousehold(seed,true).all.map(p=>[p.id,p.phoneHand,p.traits])
  },seed)
  assert.ok(cast.every(([, ,traits])=>traits.length===0))
  assert.equal(cast.find(([id])=>id==='gu')[1],side)
  await p.waitForTimeout(6150)
  assert.equal(await p.getAttribute('#storyEntry','data-preview'),working?'完好手机演示':null)
  await snap(side+(working?'-album':''))
}
try{
  await enter(17262352,'left')
  await follow('left')
  await orbit(392)
  await p.waitForTimeout(920)
  await key('r')
  await p.waitForTimeout(10300)
  assert.equal(await p.getAttribute('body','data-gesture'),'phone')
  assert.doesNotMatch(await p.locator('#line').textContent(),/不看看吗|收起来吧/)
  await orbit(392)
  await waitLine('你不看看吗')
  await waitLine('收起来吧')
  await visible('[data-do=show-again]')
  await p.waitForTimeout(2900)
  await snap('stowed')
  await action('show-again')
  await visible('body[data-gesture=phone]')
  await p.waitForTimeout(5950)
  await p.mouse.move(920,410)
  await p.mouse.wheel(0,-440)
  await p.waitForTimeout(1200)
  await snap('detail')
  await p.mouse.move(530,424)
  await p.mouse.down()
  await p.mouse.move(886,424,{steps:12})
  await p.mouse.up()
  await p.waitForTimeout(1200)
  await snap('side')
  await p.waitForTimeout(8100)
  assert.equal(await p.getAttribute('body','data-gesture'),'phone')
  await key('r')
  await p.waitForTimeout(3400)
  assert.equal(await p.getAttribute('body','data-gesture'),'phone')
  await orbit(-405)
  await visible('[data-do=show-again]')
  await key('e')
  await visible('body[data-view=room]')
  await enter(17262352,'left',true)
  await action('lower')
  await enter(16,'right')
  await follow('right')
  await action('lower')
  await p.locator('#storyEntry').click()
  await visible('body[data-view=title]')
  await p.locator('[data-cmd=new]').click()
  await p.locator('[data-cmd=enter]').click()
  await visible('body[data-view=room]')
  assert.ok(Object.values((await save()).people).every(p=>p.traits.length===0))
  await p.locator('[data-cue=bell]').dblclick()
  await visible('#verbs:visible')
  await key('e')
  await visible('body[data-orbit=true][data-view=close]')
  await key('e')
  await visible('body[data-view=room]')
  await key('q')
  await action('refuse')
  await key('n')
  await p.locator('[data-cmd=sleep]').click()
  await visible('#folio[data-page=morning]')
  assert.equal((await save()).cases[0].outcome,'quiet')
  assert.deepEqual(faults,[])
  console.log('PASS normal-only preview left/right, prompt, stow, repeat, active inspection, look away, title, fresh game and quiet night')
}catch(error){
  await snap('failure')
  console.log(faults,(await p.locator('body').innerText()).slice(-240))
  throw error
}finally{await browser.close()}
