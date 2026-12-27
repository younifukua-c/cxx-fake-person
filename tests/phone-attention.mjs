import {walkToGate} from './gate-input.mjs'
import {chromium} from 'playwright-core'
import {bedside} from './place-input.mjs'
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'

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
async function orbit(dx,dy=0){
  await p.mouse.move(690,407)
  await p.mouse.down()
  await p.mouse.move(690+dx,407+dy,{steps:dy?4:12})
  await p.mouse.up()
}
// Measure the live camera and actual glass, including where the projected
// phone lands at full length. Never steer the camera from the render hook.
async function monitor(){
  await p.evaluate(async()=>{
    const {Scene,Vector3}=await import('/three/three.module.js')
    const render=Scene.prototype.onBeforeRender
    Scene.prototype.onBeforeRender=function(renderer,scene,camera,...args){
      if(!camera.isPerspectiveCamera)return render.call(this,renderer,scene,camera,...args)
      window.phoneCamera=Math.atan2(camera.position.x,camera.position.z)
      this.traverseVisible(obj=>{
        if(obj.userData.part!=='phone')return
        const centre=new Vector3().setFromMatrixPosition(obj.matrixWorld)
        const glass=new Vector3(0,0,1).transformDirection(obj.matrixWorld)
        const point=centre.clone().project(camera)
        window.offerPose={x:centre.x,yaw:Math.atan2(glass.x,glass.z),
          u:(1+point.x)/2,v:(1-point.y)/2,
          facing:glass.dot(camera.position.clone().sub(centre).normalize())}
      })
      return render.call(this,renderer,scene,camera,...args)
    }
  })
}
// Give the real orbit and offer animation room on both sides in the yard.
// Keep this pass independent of the closed-door pointer checks below.
async function follow(seed,side){
  const poses=await p.evaluate(async seed=>{
    const {inspectionStage}=await import('/src/render/inspection-stage.js')
    const {newHousehold}=await import('/src/core/household.js')
    const {inspectionBearing}=await import('/src/core/inspection-bearing.js')
    const {moveZone}=await import('/src/core/grounds.js')
    const {stepPhone}=await import('/src/core/phone-actions.js')
    const world=newHousehold(seed,true),guest=world.people.gu
    const subject=guest.person,viewer=world.player.person
    subject.memory.state.asked.add('sign')
    if(!world.admit())throw Error('yard setup failed')
    moveZone(guest,'yard',[1000,500],0)
    moveZone(world.player,'yard',[1100,500],Math.PI)
    const bearing=inspectionBearing(viewer,subject)
    if(!bearing.visible||bearing.min>-.63||bearing.max<.63)throw Error('no clear arc')
    const canvas=document.createElement('canvas')
    canvas.width=1280;canvas.height=720
    const stage=inspectionStage(canvas)
    const model=subject.profile.appearance.model
    await stage.show(model,false,undefined,{height:viewer.height,subjectHeight:subject.height,
      hand:subject.phoneHand,bearing,outdoor:true})
    subject.gesture='phone'
    let t=0
    for(let i=0;i<144;i++){stepPhone(subject,1/24);t+=1/24}
    if(subject.phonePose.phase!=='present')throw Error('phone was not presented')
    const poses=[]
    for(const dx of [-126,126,126]){
      stage.lens.rotate(dx,0)
      window.offerPose=null
      for(let i=0;i<16;i++){
        stepPhone(subject,.1)
        stage.paint(subject,t+=.1,0,false,0)
      }
      const view=stage.phoneView()
      if(!window.offerPose||!view||view.focus==='away')throw Error('lost the offered phone')
      poses.push({...window.offerPose,camera:window.phoneCamera,hand:subject.phoneHand,
        shot:canvas.toDataURL('image/jpeg',.96).split(',')[1]})
    }
    stage.cancel()
    return poses
  },seed)
  for(const [index,pose] of poses.entries()){
    assert.equal(pose.hand,side)
    assert.ok(Math.abs(pose.camera-(index-1)*.63)<.001,'yard camera reached each side')
    await writeFile(output+'/normal-'+side+'-follow-'+index+'.jpg',Buffer.from(pose.shot,'base64'))
  }
  console.log(side,poses.map(s=>[Math.round(s.x),s.yaw.toFixed(2),s.facing.toFixed(2)]))
  for(let i=1;i<poses.length;i++){
    const d=poses[i].x-poses[i-1].x
    assert.ok(d>25&&d<99,'hand moves a little towards the player')
    assert.ok(poses[i].yaw-poses[i-1].yaw>.20,'glass turns towards player')
  }
  assert.ok(poses.every(s=>s.facing>.79),'visible from both sides')
}
async function checkDoor(){
  await visible('#stage[data-full]')
  await p.waitForFunction(()=>Number.isFinite(window.phoneCamera))
  const initial=await p.evaluate(()=>window.phoneCamera)
  assert.ok(Math.abs(initial)<.3,'visitor starts facing the keeper')
  for(const dx of [392,-405]){
    await orbit(dx)
    await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
    const yaw=await p.evaluate(()=>window.phoneCamera)
    assert.ok(Math.abs(yaw-initial)<.02,'the closed door prevents a drag to the far side')
  }
}
async function lookAway(){
  await orbit(0,-305)
  await p.waitForFunction(()=>window.offerPose?.v<0)
}
const save=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('pineveil.v1.auto')).estate)
const waitLine=part=>p.waitForFunction(text=>{
  const line=document.querySelector('#line')
  return !line.hidden&&line.textContent.includes(text)
},part)
async function enter(seed,side,working=false){
  await p.goto(url+'?seed='+seed+'&inspect=gu&demo=phone'+(working?'&device=working':''))
  await visible('body[data-view=close][data-gesture=phone][data-orbit=true] #stage[data-sculpt]')
  await monitor()
  if(!working)await checkDoor()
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
  await p.goto(url)
  await monitor()
  await follow(17262352,'left')
  await follow(16,'right')
  await enter(17262352,'left')
  await lookAway()
  await p.waitForTimeout(920)
  await key('r')
  await p.waitForTimeout(10300)
  assert.equal(await p.getAttribute('body','data-gesture'),'phone')
  assert.doesNotMatch(await p.locator('#line').textContent(),/不看看吗|收起来吧/)
  await lookAway()
  await waitLine('你不看看吗')
  await waitLine('收起来吧')
  await visible('[data-do=show-again]')
  await key('r')
  await p.waitForTimeout(2900)
  await snap('stowed')
  await action('show-again')
  await visible('body[data-gesture=phone]')
  await p.waitForTimeout(5950)
  const box=await p.locator('#stage').boundingBox()
  const {u,v}=await p.evaluate(()=>window.offerPose)
  assert.ok(u>0&&u<1&&v>0&&v<1,'phone visible before zoom')
  await p.mouse.move(box.x+u*box.width,box.y+v*box.height)
  // From full length (.37) move into reading range (>1.05).
  await p.mouse.wheel(0,-660)
  await visible('#stage:not([data-full])')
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
  await lookAway()
  await visible('[data-do=show-again]')
  await key('e')
  await visible('body[data-view=room]')
  await enter(17262352,'left',true)
  await action('lower')
  await enter(16,'right')
  await action('lower')
  await p.locator('#storyEntry').click()
  await visible('body[data-view=title]')
  await p.locator('[data-cmd=new]').click()
  await visible('body[data-view=room]')
  assert.ok(Object.values((await save()).people).every(p=>p.traits.length===0))
  await walkToGate(p)
  await visible('#verbs:visible')
  await key('e')
  await visible('body[data-orbit=true][data-view=close]')
  await key('e')
  await visible('body[data-view=room]')
  await key('q')
  await action('refuse')
  await bedside(p)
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
