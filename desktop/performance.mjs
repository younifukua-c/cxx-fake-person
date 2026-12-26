// Run with node desktop/test.mjs <package directory> --performance.
// No engine hooks, asset substitution, forced simulation steps or screenshots
// during the measurement. Only read DOM styles already written by the game.
import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
import {join} from 'node:path'

function install(){
  const doc=document,at=selector=>doc.querySelector(selector)
  const stage=at('#stage'),opening=at('#opening'),cover=at('#cover')
  let player=at('#residents [data-person="zhou"]')
  const toast=at('#toast')
  if(!player||!stage||!toast)throw Error('Missing player or game frame')
  const data={marks:{},rows:[],resolution:{viewport:[innerWidth,innerHeight],dpr:devicePixelRatio},
    columns:['rafMs','callbackMs','worldX','radioLeftPercent','inYard'],detached:[]}
  const {marks,rows}=data
  let radio,ready,done,arrived=false,slowCount=0
  window.pineveilSample={
    room:new Promise(resolve=>ready=resolve),
    finish:new Promise(resolve=>done=resolve)
  }
  const record=name=>{marks[name]={t:performance.now(),index:rows.length}}
  const click=e=>{
    if(e.target.closest('[data-cmd=new]'))record('newGame')
    if(e.target.closest('[data-cmd=enter]'))record('enter')
    if(e.target.closest('[data-speed="4"]'))record('speed')
  }
  const key=e=>{if(e.code==='KeyK')record('key')}
  doc.addEventListener('click',click,true)
  doc.addEventListener('keydown',key,true)
  record('title')
  const frame=t=>{
    const now=performance.now()
    const i=rows.length
    if(!player?.isConnected){
      data.detached.push({i,node:'player'})
      player=at('#residents [data-person="zhou"]')
    }
    if(radio&&!radio.isConnected){
      data.detached.push({i,node:'radio'})
      radio=null
    }
    if(!radio&&cover.hidden&&opening.hidden&&stage.dataset.world==='estate'){
      radio=at('[data-appliance=radio]')
      if(radio&&!marks.room){
        record('room')
        data.resolution.canvas=[stage.width,stage.height]
      }
    }
    // The room's radio at X=1337 is fixed in the world. Its inline left
    // value tracks the camera even when offscreen. The player's 82-unit
    // button width gives the projection scale, avoiding a layout read.
    const left=radio?parseFloat(radio.style.left):NaN
    const x=radio&&player?1337+(parseFloat(player.style.left)-left)*82/parseFloat(player.style.width):NaN
    const yard=doc.body.dataset.zone==='yard'
    if(marks.room&&i===marks.room.index+120)ready(true)
    if(marks.key){
      const start=rows[marks.key.index-1]
      if(!marks.motion&&Math.abs(x-start[2])>.5)record('motion')
      if(!marks.camera&&Math.abs(left-start[3])>.01)record('camera')
      if(!marks.yard&&yard)record('yard')
      // K ends at yard X=11830, i.e. X=12854 in the continuous world.
      if(!arrived&&yard&&x>12849&&!toast.hidden&&toast.textContent.includes('长枝')){
        record('bank')
        arrived=true
      }
    }
    if(marks.room&&i>marks.room.index){
      const gap=t-rows[i-1][0]
      slowCount=gap>=975&&gap<=1050?slowCount+1:0
    }
    rows.push([t,now,x,left,yard?1:0])
    if(slowCount>=8||arrived&&i>=marks.bank.index+120||now-marks.title.t>180000){
      data.endReason=slowCount>=8?'hidden-1hz':arrived&&i>=marks.bank.index+120?'complete':'timeout'
      data.visibility=doc.visibilityState
      data.speed=at('[data-speed="4"]').getAttribute('aria-pressed')
      data.resolution.end=[stage.width,stage.height]
      data.seed=JSON.parse(localStorage.getItem('pineveil.v1.auto'))?.estate?.seed
      data.toast=toast.textContent
      doc.removeEventListener('click',click,true)
      doc.removeEventListener('keydown',key,true)
      ready(false)
      done(data)
      return
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}

const round=x=>Math.round(x*100)/100
export function intervals(rows,from,to,column=0){
  const elapsed=rows[to][column]-rows[from][column]
  const deltas=[]
  for(let i=from+1;i<=to;i++)deltas.push(rows[i][column]-rows[i-1][column])
  deltas.sort((a,b)=>a-b)
  const frames=deltas.length
  return {from,to,frames,durationMs:round(elapsed),fps:round(1000*frames/elapsed),
    meanMs:round(elapsed/frames),p95Ms:round(deltas[Math.ceil(frames*.95)-1]),
    worstMs:round(deltas.at(-1)),over50ms:deltas.filter(dt=>dt>50).length}
}

export async function measure(page,path,out){
  const cdp=await page.context().browser().newBrowserCDPSession()
  const {gpu}=await cdp.send('SystemInfo.getInfo')
  await cdp.detach()
  await page.evaluate(install)
  await page.click('[data-cmd=new]')
  await page.click('[data-cmd=enter]')
  const ready=await page.evaluate(()=>window.pineveilSample.room)
  if(ready){
    await page.click('[data-speed="4"]')
    await page.keyboard.press('k')
  }
  const sample=await page.evaluate(()=>window.pineveilSample.finish)
  const {marks,rows,resolution}=sample
  const graphics={renderer:gpu.auxAttributes.glRenderer,webGL:gpu.featureStatus.webgl}
  await writeFile(join(out,'frames.json'),JSON.stringify({path,graphics,...sample}))
  console.log('Resolution',resolution,'GPU',graphics,'marks',marks,'last',rows.at(-1))
  console.log('End',sample.endReason,'visibility',sample.visibility,'disconnected samples',sample.detached.length)
  if(sample.endReason==='hidden-1hz'){
    console.log(intervals(rows,rows.length-9,rows.length-1))
    throw Error('Hidden window throttled to 1 Hz. Not a game performance result.')
  }
  assert.ok(ready&&marks.key&&marks.motion&&marks.yard&&marks.camera&&marks.bank,'Full trip must complete')
  assert.equal(sample.speed,'true')
  assert.deepEqual(resolution.canvas,resolution.end)
  assert.ok(Math.abs(rows.at(-1)[2]-12854)<5)
  const result=summarize({path,graphics,...sample})
  await writeFile(join(out,'timing.json'),JSON.stringify(result,null,2))
  console.table(result.raf)
  assert.equal(sample.endReason,'complete')
  assert.equal(sample.detached.length,0)
  console.log('PASS packaged requestAnimationFrame sample',out)
}

export function summarize(sample){
  const {path,graphics,resolution,marks,rows}=sample
  const {room,speed,key,motion,camera,yard,bank}=marks
  const windows={
    indoor:[room.index,room.index+120],
    firstOperation:[speed.index-1,bank.index],
    fromKey:[key.index-1,bank.index],
    firstSecond:[key.index-1,rows.findIndex(row=>row[1]>=key.t+1000)],
    moving:[motion.index,bank.index],
    cameraMoving:[camera.index,bank.index],
    yardToBank:[yard.index,bank.index],
    riverside:[bank.index,Math.min(rows.length-1,bank.index+120)]
  }
  if(windows.riverside[0]===windows.riverside[1])delete windows.riverside
  const stats=column=>Object.fromEntries(Object.entries(windows).map(([name,[a,b]])=>[name,intervals(rows,a,b,column)]))
  const throttled=intervals(rows,room.index,room.index+120).meanMs>=975
  return {path,graphics,resolution,seed:sample.seed,loadingMs:round(room.t-marks.enter.t),
    hiddenWindow:true,possibleThrottling:throttled,complete:rows.length>bank.index+120,
    keyToMotionMs:round(motion.t-key.t),keyToCameraMs:round(camera.t-key.t),
    keyToBankMs:round(bank.t-key.t),raf:stats(0),callback:stats(1)}
}
