import assert from 'node:assert/strict'
import {television} from '../src/core/estate-layout.js'
import {shelfFoot} from '../src/core/cup-sources.js'
import {onEstate} from '../src/core/property-space.js'
import {W,H} from '../src/render/lens.js'

// Instrument a private page before the title. Time main-scene draws, not
// requestAnimationFrame callbacks for the loader, panels or device LCD.
function trace(){
  let current,callback,query,ext,renderer
  const clock=()=>performance.now(),frames=[],pending=[]
  const request=window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame=fn=>request(function(t){
    const started=clock()
    callback=started
    try{return fn.call(this,t)}
    finally{if(current?.callback===started){
      current.total=clock()-started
      current.direct=renderer.domElement.isConnected&&!renderer.domElement.hidden
    }}
  })
  let guards=0
  const upload=WebGL2RenderingContext.prototype.shaderSource
  WebGL2RenderingContext.prototype.shaderSource=function(shader,source){
    if(source.includes('if ( directLight.visible ) { RE_Direct('))guards++
    return upload.call(this,shader,source)
  }
  const proto=CanvasRenderingContext2D.prototype,copy=proto.drawImage
  proto.drawImage=function(...args){
    if(!current||args[0]!==renderer?.domElement||this.canvas.id!=='stage')return copy.apply(this,args)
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
  for(const k of ['pre','submit','gpu','after','copy','total','calls','triangles','textures','programs']){
    const a=rows.map(r=>r[k]).filter(Number.isFinite)
    probe[k]=[pct(a),pct(a,.95)]
  }
  console.log('COST',label,JSON.stringify(probe))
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
  const interval=async(label,work,ms=12000)=>{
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
    describe(label,rows)
  }
  async function inventory(label){
    const data=await page.evaluate(()=>window.inventory())
    for(const [k,v] of Object.entries(data))console.log('SCENE',label,k,JSON.stringify(v))
  }
  const turn=id=>page.locator('[data-do="plan-'+id+'"]').click()
  const button=id=>page.locator('#fieldCamera [data-cam='+id+']').click()
  const wait=ms=>page.waitForTimeout(ms)
  const frames=n=>page.evaluate(n=>new Promise(done=>{
    const advance=()=>--n<=0?done():requestAnimationFrame(advance)
    requestAnimationFrame(advance)
  }),n)
  async function pan(x,y){
    const box=await page.locator('#stage').boundingBox(),[u,v]=television.screen
    for(let i=0;i<10;i++){
      const [a,b,k]=await page.locator('#props [data-appliance=tv]').evaluate(el=>
        [parseFloat(el.style.left)/100,parseFloat(el.style.top)/100,Number(el.style.getPropertyValue('--size'))])
      const dx=box.width*(.5-a-(x-u)*k/W),dy=box.height*(.5-b-(y-v)*k/H)
      const cx=box.x+box.width/2,cy=box.y+box.height/2
      if(Math.hypot(dx,dy)<8)return [cx-dx,cy-dy]
      const n=Math.max(1,Math.ceil(Math.max(Math.abs(dx)/box.width,Math.abs(dy)/box.height)*2))
      const start=await page.evaluate(pts=>pts.find(([x,y])=>document.elementFromPoint(x,y)?.id==='stage'),
        [0,-.16,.16,-.24,.24].map(d=>[cx-dx/(2*n),cy-dy/(2*n)+d*box.height]))
      assert.ok(start)
      await page.mouse.move(...start)
      await page.mouse.down({button:'right'})
      await page.mouse.move(start[0]+dx/n,start[1]+dy/n,{steps:3})
      await page.mouse.up({button:'right'})
      await frames(2)
    }
    throw Error('pan '+[x,y])
  }
  try{
    await page.addInitScript(trace)
    const at=clock()
    await page.goto('http://127.0.0.1:'+port+'/?campaign=0&stats=edit&lang=zh-CN')
    const title=page.locator('#cover [data-cmd=new]')
    await title.waitFor({timeout:300000})
    await page.evaluate(async path=>window.observe((await import(path)).Scene),'/three/three.module.js')
    const click=clock()
    await title.click()
    await page.waitForSelector('body[data-view=room][data-zone] #opening[hidden]',{state:'attached',timeout:420000})
    await frames(3)
    const stage=await page.locator('#stage').evaluate(c=>[c.width,c.height])
    console.log('OPEN',click-at,clock()-click,stage,await page.evaluate(()=>window.device))
    assert.deepEqual(stage,[width,height])
    await interval('hall')
    await inventory('hall')
    const layers=await page.evaluate(()=>[...document.querySelectorAll('canvas.estateSurface, #stage')]
      .map(c=>[c.width,c.height,c.id||'surface']))
    console.log('LAYERS',JSON.stringify(layers))
    await screenshot('hall')
    await interval('walk',async()=>{
      await page.keyboard.down('ArrowRight')
      try{await wait(2000)}finally{await page.keyboard.up('ArrowRight')}
    })
    await interval('zoom',async()=>{
      await page.mouse.move(width*.53,height*.46)
      for(const delta of [-210,-210,-210,-210,210,210,210,210]){
        await page.mouse.wheel(0,delta)
        await frames(2)
      }
    })
    await interval('turn',async()=>{await turn('turnRight');await frames(5);await turn('turnRight')})
    await interval('angle')
    await inventory('angle')
    await screenshot('angle')
    await page.keyboard.press('Home')
    await frames(3)
    await interval('camera',async()=>{await button('open');await frames(6);await button('close')})
    await page.keyboard.press('Home')
    await page.mouse.move(width/2,height/2)
    await page.mouse.wheel(0,1200)
    await frames(4)
    const aisle=await pan(659,417)
    await page.mouse.click(...aisle)
    await page.waitForFunction(()=>{const p=JSON.parse(localStorage.getItem('pineveil.v1.auto')).hero
      return Math.hypot(p.x-659,p.y-417)<130})
    const [x,y]=shelfFoot(0)
    const target=await pan(x,y-6)
    await page.mouse.move(...target)
    await page.mouse.wheel(0,-480)
    await frames(4)
    const xy=await pan(x,y-6)
    await page.mouse.move(1,1)
    await frames(2)
    await page.mouse.move(...xy)
    await page.locator('#actionBubbles [data-action="cup-take-cup1"]').waitFor({timeout:17000})
    await interval('cup',async()=>{
      await page.mouse.click(...xy)
      await page.waitForFunction(()=>JSON.parse(localStorage.getItem('pineveil.v1.auto')).estate.life.drinking.cups[0].holder==='zhou')
    })
    await screenshot('cup')
    await page.keyboard.press('Home')
    await page.mouse.move(width/2,height/2)
    await page.mouse.wheel(0,1200)
    await frames(4)
    const exit=await pan(...onEstate('yard',488,443))
    await interval('threshold',async()=>{
      await page.mouse.click(...exit)
      await page.waitForSelector('body[data-zone=yard]',{timeout:110000})
    })
    await page.keyboard.press('Home')
    await interval('yard')
    await inventory('yard')
    await screenshot('yard')
    const panel=page.locator('#estateParameters')
    await panel.locator('.trigger').click()
    await panel.locator('[data-tab=sky]').click()
    await panel.locator('#field-weather').selectOption('storm')
    for(const [k,v] of [['minute','11:15'],['wetness','92']]){
      const field=panel.locator('#field-'+k)
      await field.fill(v)
      await field.press('Tab')
      assert.equal(await field.inputValue(),v)
    }
    await panel.locator('.close').click()
    await interval('rain')
    await inventory('rain')
    await screenshot('rain')
    // Same weather and camera. Isolate presentation cost using the real
    // single-canvas export path, with identical programs and textures.
    await page.locator('#stage').evaluate(c=>c.dataset.capture='export')
    await frames(3)
    await interval('rain-export')
    await page.locator('#stage').evaluate(c=>delete c.dataset.capture)
    await frames(3)
    await interval('rain-return')
    await interval('gust',async()=>{
      await turn('turnRight')
      await page.keyboard.down('ArrowDown')
      try{await wait(3000)}finally{await page.keyboard.up('ArrowDown')}
    })
    assert.deepEqual(errors,[])
    console.log('PASS native route')
  }catch(e){
    console.error('stage failure',String(e).slice(0,260),errors.slice(0,2))
    console.log('LAST',await page.evaluate(()=>{const s=JSON.parse(localStorage.getItem('pineveil.v1.auto')||'{}')
      return [s.hero?.x,s.hero?.y,s.hero?.zone,document.body.dataset.view,document.querySelector('#actionBubbles')?.innerText]}))
    await screenshot('failed')
    throw e
  }finally{await page.close()}
}
if(globalThis.headless){
  const browser=await globalThis.headless.launch()
  try{await measure(browser,process.env.PORT,process.env.INSPECTION_OUTPUT)}
  finally{await browser.close()}
}
