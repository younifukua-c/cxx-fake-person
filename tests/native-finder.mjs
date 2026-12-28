import assert from 'node:assert/strict'

// Instrument a private page before the title. Time main-scene draws, not
// requestAnimationFrame callbacks for the loader, panels or device LCD.
function trace(){
  // The isolated runner serves a read-only build. Keep the game's own
  // encoder and stream, retaining just this test's writes in memory.
  let card
  const get=window.fetch
  window.fetch=async function(url,init){
    if(init?.method!=='POST'||!String(url).startsWith('/camera'))return get.apply(this,arguments)
    if(url==='/camera')card={meta:JSON.parse(init.body),parts:[]}
    else if(url.endsWith('/finish'))window.take={...card,done:JSON.parse(init.body)}
    else card.parts.push(init.body)
    return Response.json({id:'test'})
  }
  let current,callback,query,ext,renderer
  const clock=()=>performance.now(),frames=[],pending=[]
  const inputs=window.frameInputs=[]
  for(const type of ['click','keydown','wheel'])document.addEventListener(type,event=>{
    if(!renderer||!event.isTrusted||event.repeat)return
    const name=event.code||event.target.closest?.('[data-cam]')?.dataset.cam||event.type
    const at=clock()
    inputs.push({name,at,queue:Math.round(at-event.timeStamp)})
  },true)
  const request=window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame=fn=>request(function(t){
    const started=clock()
    callback=started
    try{return fn.call(this,t)}
    finally{if(current?.callback===started){
      current.total=clock()-started
      current.direct=renderer.domElement.isConnected&&!renderer.domElement.hidden
      for(const sample of inputs){
        if(sample.at<=started&&sample.next==null)sample.next=Math.round(clock()-sample.at)
      }
    }}
  })
  if(window.VideoFrame)window.VideoFrame=new Proxy(window.VideoFrame,{
    construct(target,args){
      const at=clock(),frame=Reflect.construct(target,args)
      if(current&&args[0]===renderer?.domElement)current.hold=clock()-at
      return frame
    }
  })
  let guards=0
  const upload=WebGL2RenderingContext.prototype.shaderSource
  WebGL2RenderingContext.prototype.shaderSource=function(shader,source){
    if(source.includes('if ( directLight.visible ) { RE_Direct('))guards++
    return upload.call(this,shader,source)
  }
  const proto=CanvasRenderingContext2D.prototype,copy=proto.drawImage
  proto.drawImage=function(...args){
    if(!current)return copy.apply(this,args)
    if(this.canvas.parentElement?.classList.contains('camScreen')){
      const before=clock(),result=copy.apply(this,args)
      current.lcd=(current.lcd||0)+clock()-before
      current.layers=(current.layers||0)+1
      return result
    }
    if(args[0]!==renderer?.domElement||this.canvas.id!=='stage')return copy.apply(this,args)
    const start=clock()
    const result=copy.apply(this,args)
    current.copy=clock()-start
    current.after=start-current.end
    return result
  }
  const isWorld=(scene,camera)=>camera?.isOrthographicCamera&&scene.children.some(x=>x.name==='FarmhouseFront')
  window.observe=Scene=>{
    const start=Scene.prototype.onBeforeRender,stop=Scene.prototype.onAfterRender
    Scene.prototype.onBeforeRender=function(r,s,c,...args){
      start.call(this,r,s,c,...args)
      if(r.getRenderTarget()||!isWorld(this,c))return
      const gl=r.getContext()
      if(!renderer){
        renderer=r
        const resolve=gl.blitFramebuffer,read=gl.readPixels
        gl.blitFramebuffer=function(...args){
          const at=clock(),v=resolve.apply(this,args)
          if(current&&args[2]===7680&&args[3]===4320&&args[6]===7680)current.resolve=clock()-at
          return v
        }
        gl.readPixels=function(...args){
          const at=clock(),v=read.apply(this,args)
          if(current&&args[2]>=448&&args[2]<=1280&&args[2]*9===args[3]*16)current.thumb=clock()-at
          return v
        }
        const shadows=r.shadowMap.render
        r.shadowMap.render=function(...args){
          const before=clock(),stats=r.info.render,[calls,tris]=[stats.calls,stats.triangles]
          const result=shadows.apply(this,args)
          if(current)Object.assign(current,{shadow:clock()-before,shadowCalls:stats.calls-calls,shadowTris:stats.triangles-tris})
          return result
        }
        for(const [method,key] of [['useProgram','uses'],['bindTexture','binds'],['texSubImage2D','uploads'],['compileShader','compiles']]){
          const fn=gl[method]
          gl[method]=function(...args){
            if(current)current[key]=(current[key]||0)+1
            return fn.apply(this,args)
          }
        }
        ext=gl.getExtension('EXT_disjoint_timer_query_webgl2')
        const debug=gl.getExtension('WEBGL_debug_renderer_info')
        window.device=[gl.getParameter(debug?debug.UNMASKED_RENDERER_WEBGL:gl.RENDERER),
          gl.getParameter(gl.SAMPLES),!!ext,gl.drawingBufferWidth,gl.drawingBufferHeight]
      }
      while(pending.length&&gl.getQueryParameter(pending[0][0],gl.QUERY_RESULT_AVAILABLE)){
        const [q,row]=pending.shift()
        if(!gl.getParameter(ext.GPU_DISJOINT_EXT))row.gpu=gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6
        gl.deleteQuery(q)
      }
      current={start:clock(),callback,pre:clock()-callback,width:gl.drawingBufferWidth,height:gl.drawingBufferHeight}
      if(ext&&pending.length<12){
        query=gl.createQuery()
        gl.beginQuery(ext.TIME_ELAPSED_EXT,query)
      }
    }
    Scene.prototype.onAfterRender=function(r,s,c,...args){
      stop.call(this,r,s,c,...args)
      if(r!==renderer||r.getRenderTarget()||!isWorld(this,c)||!current)return
      current.end=clock()
      if(query){r.getContext().endQuery(ext.TIME_ELAPSED_EXT);pending.push([query,current]);query=null}
      const {calls,triangles}=r.info.render
      Object.assign(current,{calls,triangles,submit:current.end-current.start,textures:r.info.memory.textures,
        programs:r.info.programs.length})
      frames.push(current)
      if(frames.length>5000)frames.shift()
      window.mainScene=this
      window.mainCamera=c
    }
  }
  window.samples=frames
  window.inventory=()=>{
    const scene=window.mainScene,camera=window.mainCamera
    const list=renderer.renderLists.get(scene,0)
    const bins=new Map(),textures=new Map()
    let pixels=0
    for(const {object:o,geometry:g,material:m} of [...list.opaque,...list.transmissive,...list.transparent]){
      let name=m.name||m.type
      for(let parent=o;parent;parent=parent.parent)if(parent.name){name=parent.name;break}
      const b=bins.get(name)??[0,0,name]
      b[0]++
      b[1]+=Math.round((g.index??g.attributes.position).count/3*(o.isInstancedMesh?o.count:1))
      bins.set(name,b)
      for(const map of [m.map,m.normalMap,m.roughnessMap,m.alphaMap,m.aoMap]){
        const image=map?.image
        if(!image||textures.has(map))continue
        const size=image.width*image.height
        pixels+=size
        textures.set(map,[image.width,image.height,name])
      }
    }
    const groups=[...bins.values()]
    return {guards,byTris:groups.sort((a,b)=>b[1]-a[1]).slice(0,6),byCalls:groups.sort((a,b)=>b[0]-a[0]).slice(0,5),
      maps:textures.size,mp:Math.round(pixels/1e6),large:[...textures.values()].filter(([w,h])=>Math.max(w,h)>=4096).slice(0,8)}
  }
}
function describe(label,rows){
  const dt=rows.slice(1).map((row,i)=>row.end-rows[i].end)
  const pct=(a,p=.5)=>a.length?+a.sort((x,y)=>x-y)[Math.ceil(p*a.length)-1].toFixed(2):null
  const mean=dt.reduce((s,x)=>s+x,0)/dt.length
  const summary={n:dt.length,fps:+(1000/mean).toFixed(2),ms:[pct(dt),pct(dt,.95),pct(dt,.99),pct(dt,1)],
    stalls:[50,100,250,500].map(bound=>dt.filter(x=>x>bound).length)}
  console.log('RATE',label,JSON.stringify(summary))
  const probe={}
  for(const k of ['pre','submit','gpu','after','copy','total','calls','triangles','textures','programs','lcd','hold','resolve','thumb','layers','shadow','shadowCalls','shadowTris','uses','binds','uploads','compiles']){
    const a=rows.map(r=>r[k]).filter(Number.isFinite)
    probe[k]=[pct(a),pct(a,.95)]
  }
  const {shadowCalls,shadowTris,uses,binds,uploads,compiles,resolve,thumb,...cost}=probe
  console.log('COST',label,JSON.stringify(cost))
  console.log('DRAW',label,JSON.stringify({shadowCalls,shadowTris,uses,binds,uploads,compiles,resolve,thumb}))
  console.log('PATH',label,JSON.stringify({direct:rows.filter(r=>r.direct).length,copies:rows.filter(r=>Number.isFinite(r.copy)).length,gpu:rows.filter(r=>r.gpu).length}))
  assert.ok(dt.length>0)
  assert.ok(rows.every(r=>r.width===7680&&r.height===4320&&(r.direct||Number.isFinite(r.copy))))
}

export async function measure(browser,port,out){
  const width=7680,height=4320
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{
    if(m.type()==='error'&&/Shader Error|VALIDATE_STATUS|GL_INVALID_OPERATION|CONTEXT_LOST_WEBGL/i.test(m.text()))
      errors.push(m.text().slice(0,180))
  })
  page.setDefaultTimeout(85000)
  const clock=()=>Date.now()
  const screenshot=name=>page.screenshot({path:out+'/'+name+'.jpg',quality:93,timeout:100000})
  const diag=await browser.newBrowserCDPSession()
  const {gpu}=await diag.send('SystemInfo.getInfo')
  for(const k of ['gpu_compositing','2d_canvas','webgl','rasterization'])console.log('DRIVER',k,gpu.featureStatus?.[k])
  async function cpu(){
    const {processInfo}=await diag.send('SystemInfo.getProcessInfo')
    return new Map(processInfo.map(p=>[p.id,p]))
  }
  // Reserve enough of the actual in-game pack for a lit exposure.
  // Only shorten idle holds. Never change the clock, charge or frame size.
  const interval=async(label,work,ms=6500)=>{
    const prior=await cpu()
    const mark=await page.evaluate(()=>performance.now())
    const start=clock()
    console.log("START",label,start)
    if(work)await work()
    const elapsed=clock()-start
    await page.waitForTimeout(Math.max(900,ms-elapsed))
    const rows=await page.evaluate(mark=>window.samples.filter(r=>r.callback>=mark&&r.total),mark)
    const used={}
    const wall=clock()-start
    for(const [id,{type,cpuTime}] of await cpu())if(prior.has(id)){
      const seconds=cpuTime-prior.get(id).cpuTime
      used[type]=(used[type]??0)+Math.round(100000*seconds/wall)
    }
    console.log('CPU',label,JSON.stringify(used))
    console.log('INPUT',label,work?elapsed:0,'span',clock()-start)
    const events=await page.evaluate(mark=>window.frameInputs.filter(e=>e.at>=mark),mark)
    for(const {name,queue,next} of events)console.log('RESPONSE',label,name,queue,next??'pending')
    describe(label,rows)
  }
  async function inventory(label){
    const data=await page.evaluate(()=>window.inventory())
    for(const [k,v] of Object.entries(data))console.log('SCENE',label,k,JSON.stringify(v))
  }
  const compass=()=>page.locator('#planCompass button').evaluateAll(els=>els.map(el=>{
    const r=el.getBoundingClientRect(),at=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
    return el.contains(at)?'visible':at?.outerHTML.slice(0,60)
  }))
  const button=id=>page.locator('#fieldCamera [data-cam='+id+']').click()
  const wait=ms=>page.waitForTimeout(ms)
  const frames=n=>page.evaluate(n=>new Promise(done=>{
    const advance=()=>--n<=0?done():requestAnimationFrame(advance)
    requestAnimationFrame(advance)
  }),n)
  async function encoded(ext){
    await page.waitForFunction(ext=>window.take?.meta.ext===ext,ext,{timeout:90000})
    const media=await page.evaluate(async()=>{
      const {meta,parts,done}=window.take
      const img=meta.ext==='jpg'
      const file=new Blob(parts,{type:img?'image/jpeg':'video/webm'})
      const url=URL.createObjectURL(file)
      try{
        const source=img?await createImageBitmap(file):document.createElement('video')
        if(!img){
          source.src=url
          await new Promise((resolve,reject)=>{
            source.onloadeddata=resolve
            source.onerror=()=>reject(Error('WebM decode'))
          })
        }
        const canvas=document.createElement('canvas')
        canvas.width=144;canvas.height=81
        const ctx=canvas.getContext('2d')
        const samples=[]
        function sample(){
          ctx.drawImage(source,0,0,144,81)
          const pixels=ctx.getImageData(0,0,144,81).data
          const lit=pixels.filter((v,i)=>i%4===1&&v>=20).length
          samples.push([Math.round((source.currentTime||0)*1000),lit,pixels.reduce((n,v)=>n+v,0)])
        }
        sample()
        if(!img){
          source.muted=true
          await source.play()
          for(let i=0;i<3;i++){
            await new Promise(done=>setTimeout(done,1300))
            sample()
          }
          source.pause()
        }
        const size=img?[source.width,source.height]:[source.videoWidth,source.videoHeight]
        if(img)source.close()
        return {meta,size,samples,bytes:file.size,done}
      }finally{URL.revokeObjectURL(url);delete window.take}
    })
    console.log('MEDIA',ext,JSON.stringify(media))
    const frames=media.samples.filter(([t])=>ext==='jpg'||t>0)
    assert.ok(frames.length&&frames.every(([,lit])=>lit>500))
    if(ext==='webm')assert.ok(new Set(frames.map(([,lit,sum])=>sum)).size>1)
    assert.deepEqual(media.size,[width,height])
    return media.meta
  }
  try{
    await page.addInitScript(trace)
    const at=clock()
    const main=page.waitForResponse(r=>r.url().endsWith('/src/vigil.js'))
    await page.goto('http://127.0.0.1:'+port+'/?campaign=0&lang=zh-CN')
    assert.equal((await main).status(),200,'game bundle')
    const title=page.locator('#cover [data-cmd=new]')
    await title.waitFor({timeout:300000})
    await page.evaluate(async path=>window.observe((await import(path)).Scene),'/three/three.module.js')
    const click=clock()
    await title.click()
    await page.waitForSelector('body[data-view=room][data-zone] #opening[hidden]',{state:'attached',timeout:900000})
    await frames(3)
    const stage=await page.locator('#stage').evaluate(c=>[c.width,c.height])
    console.log('OPEN',click-at,clock()-click,stage,await page.evaluate(()=>window.device))
    assert.deepEqual(stage,[width,height])
    // Slow transfer of the optional floor master must not silently turn
    // a cold-cache comparison into a lower-material-cost benchmark.
    const waitAt=clock()
    const resident=await page.waitForFunction(()=>window.inventory().large.filter(
      ([w,h,name])=>name==='Oak floor'&&w===8192&&h===8192).length>=3,null,
      {polling:2000,timeout:180000}).then(()=>true,error=>{
        if(error.name!=='TimeoutError')throw error
        return false
      })
    console.log('FLOOR 8192 x 3',resident,'wait',clock()-waitAt)
    await interval('room')
    await inventory('room')
    await interval('open',async()=>{await button('open');await frames(6)})
    await interval('finder',null,9800)
    await screenshot('lcd')
    await interval('walk',async()=>{
      await page.keyboard.down('ArrowRight')
      try{await wait(2000)}finally{await page.keyboard.up('ArrowRight')}
    })
    await interval('look',async()=>{
      await page.mouse.move(width*.53,height*.46)
      for(const delta of [-210,-210,210,210]){
        await page.mouse.wheel(0,delta)
        await frames(2)
      }
      console.log('COMPASS',await compass())
      await page.keyboard.press('BracketRight')
      await page.waitForSelector('#planCompass[data-turned]')
    })
    await interval('angle')
    await inventory('angle')
    await screenshot('lcd-angle')
    await page.keyboard.press('Home')
    await frames(4)
    const exposure=clock()
    await button('photo')
    assert.equal((await encoded('jpg')).light,false)
    console.log('JPEG through decode',clock()-exposure)
    await interval('film',async()=>{
      const status=()=>page.locator('#fieldCamera').evaluate(el=>el.className)
      console.log('FILM before',await status())
      await button('video')
      await frames(2)
      await page.mouse.move(width*.48,height*.51)
      await page.mouse.wheel(0,-210)
      await frames(4)
      console.log('FILM moving',await status())
      if(await page.locator('#fieldCamera.recording').count())await button('video')
    })
    await encoded('webm')
    await page.mouse.wheel(0,210)
    await interval('lamp',async()=>{await button('light');await frames(3)},3600)
    await interval('steady-lamp')
    // Compare against this exact composed frame, after the timed samples.
    // Rendering the small view with a separate filter can shift edge pixels.
    const preview=await page.evaluate(()=>{
      const camera=document.querySelector('#fieldCamera')
      const screen=camera.querySelector('.camScreen canvas')
      const power=camera.querySelector('.camReadout i').textContent
      if(!camera.classList.contains('lit')||camera.classList.contains('flat'))throw Error('Lamp inactive at '+power)
      const stage=document.querySelector('#stage')
      const w=screen.width,h=screen.height
      const off=document.createElement('canvas')
      off.width=w;off.height=h
      const ctx=off.getContext('2d')
      ctx.drawImage(stage,0,0,w,h)
      const a=ctx.getImageData(0,0,w,h).data,b=screen.getContext('2d').getImageData(0,0,w,h).data
      let diff=0,light=0,visible=0
      for(let i=0;i<a.length;i+=4){
        diff+=Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])
        light+=a[i+1]
        visible+=b[i+1]
      }
      return {w,h,power,mean:diff/(3*w*h),stage:light/(w*h),lcd:visible/(w*h)}
    })
    console.log('LIGHT PREVIEW',preview)
    assert.ok(preview.lcd>1&&preview.stage>1&&preview.mean<14,'lit LCD must match the live stage')
    await button('photo')
    assert.equal((await encoded('jpg')).light,true)
    // A flat pack shuts off the lamp and disables its switch. Never ask
    // the browser to click an inactive switch while waiting for a recharge.
    const lamp=page.locator('#fieldCamera [data-cam=light]')
    if(await lamp.getAttribute('aria-pressed')==='true')await page.keyboard.press('h')
    else assert.ok(await page.locator('#fieldCamera.flat').count(),'only a depleted pack can cut the lamp')
    assert.equal(await lamp.getAttribute('aria-pressed'),'false')
    console.log('LIGHT OFF',await page.locator('#fieldCamera .camReadout i').textContent())
    await interval('close',async()=>{await button('close');await frames(3)})
    await button('open')
    await frames(5)
    assert.deepEqual(await compass(),['visible','visible','visible'])
    await page.locator('[data-do="plan-turnRight"]').click()
    await page.waitForSelector('#planCompass[data-turned]')
    await page.locator('[data-do="plan-turnLeft"]').click()
    await page.waitForSelector('#planCompass[data-turned]',{state:'detached'})
    await page.locator('[data-do="plan-turnLeft"]').click()
    await page.waitForSelector('#planCompass[data-turned]')
    await page.locator('[data-do="plan-north"]').click()
    await page.waitForSelector('#planCompass[data-turned]',{state:'detached'})
    await button('close')
    assert.deepEqual(errors,[])
    console.log('PASS native camera')
  }catch(error){
    console.error('CAM FAILURE',String(error).slice(0,420),errors)
    await screenshot('failed')
    throw error
  }finally{await page.close()}
}
if(globalThis.headless){
  const browser=await globalThis.headless.launch()
  try{await measure(browser,process.env.PORT,process.env.INSPECTION_OUTPUT)}
  finally{await browser.close()}
}
