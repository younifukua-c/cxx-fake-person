import {campaignReady} from './gate-input.mjs'
// Isolated campaign, same orthographic positions before and after the move.
import {chromium} from 'playwright-core'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdir,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {W,H} from '../src/render/lens.js'
import {woodlandPlay,woodlandPerformance} from './woodland-play.mjs'
import {hayBarn} from '../src/core/estate-layout.js'
import {enterBarn,useFarm} from './place-input.mjs'
import {homeRain} from './home-rain.mjs'
import {nativeHook,nativeAlbum,followRun} from './estate-native.mjs'
import {census,sweep} from './estate-sweep.mjs'
import {survey} from './ground-input.mjs'
import {riverX} from '../src/core/valley-space.js'
import {minEstateScale} from '../src/render/manor-camera.js'
import {orchardReview} from './orchard-review.mjs'

const tag=process.argv[2]
assert.match(tag,/^[a-z0-9-]+$/)
const living=process.argv.includes('--living')
const work=process.argv.includes('--barn-work')
const family=process.argv.includes('--family-fit')
const batch=process.env.PINEVEIL_CAPTURE_BATCH??''
if(batch)assert.match(batch,/^[a-z0-9-]+$/)
const base='E:/temp/Pineveil/'+(living?'LivingEstate':'Farmstead')+(batch?'/'+batch:'')
const out=base+'/'+tag
const full=process.argv.includes('--8k')
const still=process.argv.includes('--still')
const orchard=process.argv.includes('--orchard')
const wind=process.argv.includes('--wind-proof')
const materials=process.argv.includes('--leaf-skin')
const fieldStudy=process.argv.includes('--field-study')
const returns=process.argv.includes('--return-scenes')
const replay=process.argv.includes('--house-replay')
const drinking=process.argv.includes('--pen-drink')
const eyes=process.argv.includes('--eyes')
const auditing=process.argv.includes('--sweep')
const fieldCPU=fieldStudy&&process.argv.includes('--software')
const diagnostic=wind&&process.argv.includes('--software')
const album=process.argv.includes('--native-set'),run=process.argv.includes('--follow-run')
assert.ok(!still||!full,'Warm up the still at the regular resolution')
const viewport=full?{width:7680,height:4320}:diagnostic?{width:W/2,height:Math.round(H/2)}:{width:W,height:H}
await mkdir(base,{recursive:true})
await mkdir(out)
Object.assign(process.env,{TEMP:out,TMP:out,TMPDIR:out,PORT:'2184'})
const server=spawn(process.execPath,['server.mjs'],{windowsHide:true,stdio:['ignore','pipe','inherit']})
const end=once(server,'exit')
const url='http://127.0.0.1:2184/'
const report={tag,viewport,hayBarn,frames:{},errors:[]}
let browser
try{
  const ready=await Promise.race([once(server.stdout,'data').then(([chunk])=>String(chunk)),end.then(()=>null)])
  assert.ok(ready?.includes(url),'Test server port unavailable')
  const software=diagnostic||fieldCPU||(auditing||eyes)&&process.argv.includes('--software')?['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-gpu']:[]
  browser=await chromium.launch({channel:'chrome',headless:true,args:['--disk-cache-dir='+out+'/cache','--disable-breakpad',...software]})
  const p=await browser.newPage({viewport})
  if(fieldStudy||returns)p.on('console',m=>{
    if(m.type()==='warning'&&/Estate detail|Flower detail/.test(m.text()))console.warn(m.text())
  })
  p.setDefaultTimeout(diagnostic?320000:160000)
  p.on('console',m=>{if(m.type()==='error'&&report.errors.length<16)report.errors.push(m.text().slice(0,wind||materials?2200:400))})
  p.on('pageerror',e=>{if(report.errors.length<4)console.error(e.stack);report.errors.push(e.message)})
  await p.addInitScript(()=>{
    for(const type of ['webglcontextlost','webglcontextrestored']){
      document.addEventListener(type,e=>console.warn(type,e.target.id,e.statusMessage),true)
    }
  })
  p.on('console',m=>{if(/webglcontext|CONTEXT_LOST/i.test(m.text()))console.warn(m.text())})
  p.on('response',r=>{if(r.status()>=400)report.errors.push(r.url())})
  async function instrument(file,fn){
    await p.route('**/src/'+file+'.js*',async r=>{
      const response=await r.fetch()
      const body=fn((await response.text()).replaceAll('\r\n','\n'))
      await r.fulfill({response,body})
    })
  }
  if(process.argv.includes('--survey-detail')){
    await instrument('render/estate-detail',s=>s.replace('active.get(scene).draw(',
      'window.detailProbe={renderer,scene,camera,visibleSet,T}; active.get(scene).draw('))
  }
  if(diagnostic){
    // Render the game at half scale on CPU, without warming distant routes.
    report.diagnostic='software, half resolution, skip route warmup'
    await instrument('render/illustration',s=>s.replace('clamp(rect.width*devicePixelRatio/W,1,1.85)','.5'))
    await instrument('render/estate-warmup',s=>s.replace('    primeRoute(renderer,scene,camera,canvas)',''))
  }
  if(wind)p.on('requestfailed',r=>report.errors.push([r.url(),r.failure()?.errorText]))
  if(fieldCPU)report.diagnostic='SwiftShader, no approach renders, native stills only'
  if(returns)await instrument('render/flower-surface',s=>s.replace('rayReady.value=1',
    'rayReady.value=1;window.rayMap=[bitmap.width,bitmap.height]'))
  if(fieldStudy)await instrument('render/leaf-surface',s=>s.replace(
    '  mat.onBeforeCompile=shader=>{',
    `  const visible=mat.onBeforeRender
    mat.onBeforeRender=renderer=>{
      visible(renderer)
      if(atlas!=='orchard')return
      const dimensions=map=>map.value?[map.value.image.width,map.value.image.height]:null
      window.orchardDraw={weight:detail.weight.value,veins:dimensions(detail.veins),
        width:renderer.domElement.width,sheet:master.sheetActive.value,
        colour:dimensions(master.bladeColour),normal:dimensions(master.bladeNormal),
        wet:controls?.leafWater?.value,close:controls?.leafDetail?.value}
    }
    mat.onBeforeCompile=shader=>{`))
  await instrument('vigil',s=>{
    if(auditing)s=s.replace('function tick(now){',
      `function tick(now){
        if(window.capturedNative||window.studying){
          then=now
          requestAnimationFrame(tick)
          if(!window.capturedNative&&!window.cooling&&(window.sampling||!window.sampleTime||now-window.sampleTime>(window.takeNative?1800:500))){
            window.sampleTime=now
            renderFrame(0)
          }
          return
        }`)
    if(fieldStudy)s=s.replace('function tick(now){',
      `function tick(now){
        if(window.cooling){
          then=now
          requestAnimationFrame(tick)
          // An idle renderer retires the close-up atlas after 8 s. Keep the
          // visible view alive at low frequency with simulation time held.
          if(!window.holdDraw||now-window.holdDraw>1200){window.holdDraw=now;renderFrame(0)}
          return
        }`)
    if(materials)s=s.replace('function tick(now){',
      'function tick(now){if(window.study&&!window.capturedNative){then=now;requestAnimationFrame(tick);elapsed=window.study;if(!window.cooling)renderFrame(0);return}')
    if(drinking)s=s.replace('function tick(now){',`function tick(now){
      if(window.sipTrace){
        const life=run.life,t=life.penSips?.time??0
        if(t&&t>=window.stopSip){
          then=now
          requestAnimationFrame(tick)
          if(!window.capturedNative)renderFrame(0)
          return
        }
        window.sipTrace.push([t,life.penWater.tub,life.animals.cow.thirst])
      }`)
    if(eyes||drinking||replay||returns||fieldStudy||materials||still||album||run||orchard||work||process.argv.includes('--parameters')||process.argv.includes('--umbrella-print'))s=s.replace('function tick(now){',
      'function tick(now){if(window.capturedNative){then=now;requestAnimationFrame(tick);return}')
    return s+'\nwindow.farm={room,state:()=>run,player:()=>actor.person,fixtures:()=>props.fixtures,day:()=>{run.minute=870}}'+
      (eyes?';farm.controller=actor;farm.world=world;farm.visit=visit;farm.life=life':'')+
      (['--markers','--valve','--care'].some(arg=>process.argv.includes(arg))?';farm.controller=actor;farm.dismiss=()=>life.menu.close()':'')
  })
  await instrument('render/estate-view',s=>(auditing?"import {leafSheet} from './leaf-master.js'\n":"")+s.replace('renderer.render(world.scene,camera)',`
    ${fieldCPU?'if(!window.drawFoliage)return;':''}
    renderer.render(world.scene,camera)
    ${replay?'window.traceHouse?.(hero,world.scene,people,t)':''}
    ${process.argv.includes('--frame-cost')?'window.audit?.(renderer,camera)':''}
    ${wind?'window.sky={...props.heat?.canopy,rain:props.heat?.air?.intensity,time:t}':''}
    if(window.listenDraws&&!window.draws){
      const actual=renderer.renderBufferDirect
      const events=window.draws=[]
      renderer.renderBufferDirect=function(...args){
        const [camera,,geo,mat,obj]=args
        const n=renderer.info.programs.length,t=performance.now()
        const result=actual.apply(this,args)
        const ms=performance.now()-t
        if(ms>8||renderer.info.programs.length>n){
          const names=[]
          for(let o=obj;o;o=o.parent)if(o.name)names.push(o.name)
          events.push({ms,n,name:names.join('/'),kind:mat.type,material:mat.name,
            map:mat.map?.image?.src?.split('/').at(-1)?.slice(-75),added:renderer.info.programs.length-n,
            wind:mat.userData.windKind,color:!!obj.instanceColor,id:obj.id,at:camera.left})
        }
        return result
      }
    }
    if(window.readFarm&&(!window.takeNative||c.canvas.width===7680)){
      const gl=renderer.getContext()
      const ext=gl.getExtension('WEBGL_debug_renderer_info')
      window.farmView={canvas:[c.canvas.width,c.canvas.height],size:[gl.drawingBufferWidth,gl.drawingBufferHeight],viewport:Array.from(gl.getParameter(gl.VIEWPORT)),camera:camera.type,darkness,frame:{x:frame.x,y:frame.y,scale:frame.scale},adapter:gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER),draws:renderer.info.render.calls,triangles:renderer.info.render.triangles,memory:{...renderer.info.memory},heap:performance.memory?.usedJSHeapSize}
      const beam=world.scene.getObjectByName('field torch beam')
      if(beam)window.farmView.torch={on:beam.intensity>0,size:beam.shadow.map?.width,cast:beam.castShadow}
      ${materials?`if(window.takeNative){
        const loaded=window.farmView.materials={}
        world.scene.traverseVisible(o=>{
          if(!o.isMesh)return
          const m=o.material
          const key=o.name==='daily-face-zhou'?'face':m.userData?.dailyTailoring?'garment':
            m.userData?.deciduous||(m.userData?.windKind==='leaf'&&m.isMeshStandardMaterial?'understory':'')
          if(!key||loaded[key])return
          const dims=t=>t?.image?[t.image.width,t.image.height]:null
          loaded[key]={type:m.type,colour:dims(m.map),normal:dims(m.normalMap),
            receive:o.receiveShadow,wet:m.userData.damp?.value,triangles:o.geometry.index?.count/3}
        })
      }`:''}
      window.readFarm=false
    }
    ${auditing?`if(window.takeNative&&c.canvas.width===7680){
      const list=renderer.renderLists.get(world.scene,0)
      const ready=list.opaque.concat(list.transparent).some(({material:m})=>leafSheet(m)?.bladeNormal.value?.image?.width===8192||
        m.map?.image?.width===8192&&(m.map===m.bumpMap||m.normalMap?.image?.width===8192&&m.roughnessMap?.image?.width===8192&&
          (!m.displacementMap||m.displacementMap.image?.width===8192)))
      window.readFarm=true
      if(!window.sweepStart)window.sweepStart=performance.now()
      const elapsed=performance.now()-window.sweepStart
      if(window.sampling||ready&&elapsed>3500||elapsed>${process.argv.includes('--software')?115000:22000}){
        window.sampling=!!window.nativeDraw
        window.readFarm=true
        ${nativeHook}
        if(window.capturedNative){
          window.sweepDraw=(${census.toString()})(renderer,world.scene,camera,leafSheet)
          window.sweepStart=0
          window.sampling=false
        }
      }
    }`:nativeHook}`))
  if(!family){
    await p.goto(url+'?campaign=0&new=1'+(eyes?'&view=eyes':'')+(full?'&resolution=8k':'')+(work||process.argv.includes('--parameters')||process.argv.includes('--storm')||process.argv.includes('--look')?'&stats=edit':''))
    await p.waitForSelector('canvas[data-world=estate],.entryStatus [role=alert]')
    if(report.errors.length)console.log(await p.evaluate(()=>Array.from(document.querySelectorAll('path[d="undefined"]'),o=>o.parentElement.parentElement.outerHTML.slice(0,340))))
    assert.deepEqual(report.errors,[])
    if(!eyes)await campaignReady(p)
    await p.waitForLoadState('networkidle')
  }
  async function shot(name,x,y,k){
    await p.evaluate(([x,y,k,w,h])=>{
      const {room}=farm
      room.homestead()
      room.zoom(k/room.frame().scale,0,0)
      const f=room.frame().yard
      room.pan(w/2-f.x-x*f.scale,h/2-f.y-y*f.scale)
      window.readFarm=true
    },[x,y,Math.max(k,minEstateScale),W,H])
    await p.waitForFunction(()=>window.readFarm===false)
    await p.waitForTimeout(520)
    const data=report.frames[name]=await p.evaluate(()=>window.farmView)
    assert.deepEqual(data.canvas,[viewport.width,viewport.height])
    assert.deepEqual(data.size,data.canvas)
    assert.deepEqual(data.viewport,[0,0,...data.size])
    assert.equal(data.camera,'OrthographicCamera')
    const bytes=await p.screenshot({path:out+'/'+name+'.png',type:'png'})
    assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],data.size)
    data.sha256=createHash('sha256').update(bytes).digest('hex')
    console.log(name,data.size,data.darkness)
  }
  const measure=async()=>p.evaluate(async()=>{
    const times=[]
    let t=await new Promise(requestAnimationFrame)
    while(times.length<90){
      const now=await new Promise(requestAnimationFrame)
      times.push(now-t)
      t=now
    }
    times.sort((a,b)=>a-b)
    return {frames:times.length,avgFPS:1000*times.length/times.reduce((a,b)=>a+b),p95ms:times[Math.ceil(.95*times.length)-1]}
  })
  if(family)await (await import('./family-fit.mjs')).familyFit(p,url,out,report)
  else if(eyes)await (await import('./residence-walk.mjs')).residenceWalk(p,out,report)
  else if(replay)await (await import('./house-replay.mjs')).houseReplay(p,out,report)
  else if(drinking)await (await import('./pen-drink.mjs')).penDrink(p,out,report)
  else if(returns)await (await import('./return-scenes.mjs')).returnScenes(p,out,report)
  else if(process.argv.includes('--markers'))await (await import('./estate-markers.mjs')).markerAudit(p,report)
  else if(auditing)await sweep(p,out,report,measure)
  else if(process.argv.includes('--frame-cost'))await (await import('./estate-frame-cost.mjs')).frameCost(p,report)
  else if(work)await (await import('./barn-work.mjs')).barnWork(p,out,report)
  else if(fieldStudy)await (await import('./field-study.mjs')).studyField(p,out,report,measure)
  else if(process.argv.includes('--parameters'))await (await import('./parameters.mjs')).parameters(p,out,report)
  else if(process.argv.includes('--shaders')){
    await p.evaluate(()=>window.listenDraws=true)
    await survey(p,'yard',[riverX(2430),1096])
    await p.waitForTimeout(300)
    report.drawEvents=await p.evaluate(()=>window.draws)
    console.log(report.drawEvents.length,'draw events')
  }
  else if(materials)await (await import('./orchard-review.mjs')).leafSkin(p,out,report,measure)
  else if(wind)await (await import('./wind-proof.mjs')).windProof(p,out,report,shot,measure)
  else if(orchard)await orchardReview(p,out,report,measure)
  else if(album)await nativeAlbum(p,out,report)
  else if(run)await followRun(p,out,report)
  else if(still){
    // Check a normal session first. Freeze only this page after the actual
    // renderer has drawn its first full-resolution frame, before the next tick.
    await homeRain(p,report,out,shot,true)
    report.timing={umbrella:await measure()}
    await p.evaluate(()=>{
      document.querySelector('#stage').dataset.capture='export'
      window.takeNative=window.readFarm=true
    })
    await p.setViewportSize({width:7690,height:4340})
    await p.waitForFunction(()=>window.capturedNative,undefined,{timeout:15000})
    const data=report.frames.native=await p.evaluate(()=>window.farmView)
    assert.deepEqual(data.canvas,[7680,4320])
    assert.deepEqual(data.size,data.canvas)
    assert.deepEqual(data.viewport,[0,0,...data.size])
    const png=await p.evaluate(()=>document.querySelector('#stage').toDataURL('image/png'))
    const bytes=Buffer.from(png.split(',')[1],'base64')
    assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],data.size)
    data.sha256=createHash('sha256').update(bytes).digest('hex')
    await writeFile(out+'/daily-8k.png',bytes)
    console.log(report.timing,data)
  }
  else if(process.argv.includes('--home-rain'))await homeRain(p,report,out,shot)
  else if(process.argv.includes('--trees'))await woodlandPlay(p,report,out)
  else if(process.argv.includes('--woods-perf'))await woodlandPerformance(p,report)
  else if(living){
    await p.evaluate(()=>farm.day())
    if(process.argv.includes('--clear')){
      await p.evaluate(()=>{farm.state().day=2;farm.state().life.plan.day=2})
      report.conditions='Second day afternoon, test clock'
    }
    await shot('house',-528,-12,1.37)
    await shot('orchard',-269,1090,1.03)
    await shot('fuji',-703,867,2.52)
    await shot('garden',135,670,1.88)
    await shot('byre',4060,-89,1.19)
    await shot('ridge',12650,81,.76)
    await shot('woods',-1488,21,1.04)
  }else if(process.argv.includes('--walk')){
    await p.locator('[data-speed="4"]').click()
    report.work=[]
    for(const [place,job] of [['barn','straw'],['pen','feed']]){
      try{
        if(place==='barn')await enterBarn(p)
        await useFarm(p,job==='straw'?'straw':'manger')
        await p.waitForFunction(id=>JSON.parse(localStorage.getItem('pineveil.v1.auto')).estate.life.plan.chores?.[id],job)
        const state=await p.evaluate(()=>JSON.parse(localStorage.getItem('pineveil.v1.auto')).estate.life.plan.chores)
        report.work.push({place,job,state})
        console.log(place,job,state)
        await p.screenshot({path:out+'/'+job+'.png'})
        await p.keyboard.press('Escape')
        await p.keyboard.press('Escape')
        await p.locator('#placeMenu').waitFor({state:'hidden'})
      }catch(e){
        await p.screenshot({path:out+'/failed-'+job+'.png'})
        console.log(await p.evaluate(()=>({frame:farm.room.frame().yard,menu:document.querySelector('#placeMenu')?.innerText})))
        throw e
      }
    }
    await p.locator('[data-speed="1"]').click()
    report.timing={}
    // Repeat the wide shot after the close-up to separate camera cost
    // from a temporary host load during the first sample.
    for(const [name,x,y,k] of [['wide',2710,-293,.48],['pen',3610,30,1.54],['return',2710,-293,.48]]){
      await shot(name,x,y,k)
      await p.waitForTimeout(800)
      report.timing[name]=await measure()
      console.log(name,report.frames[name].adapter,report.timing[name])
    }
  }else{
    await shot('estate',1150,180,.48)
    await shot('facade',hayBarn.x,hayBarn.y-hayBarn.eaves*.7,hayBarn.width<500?1.25:.88)
    await p.evaluate(()=>farm.day())
    await shot('meadow',2710,-293,.48)
    if(process.argv.includes('--visit')){
      await p.locator('[data-speed="4"]').click()
      await enterBarn(p)
      await p.keyboard.press('Escape')
      await p.locator('[data-speed="1"]').click()
      await shot('arrival',hayBarn.x,hayBarn.y-352,.79)
    }
  }
  assert.deepEqual(report.errors,[])
}finally{
  await writeFile(out+'/frames.json',JSON.stringify(report,null,2))
  await browser?.close()
  if(server.exitCode===null)server.kill()
  await end
}
