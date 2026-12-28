import assert from 'node:assert/strict'

// The inspection pass warms shaders with an extra render on entry. Count
// only perspective frames actually shown, layered or copied. The live
// orthographic inset, shadow map, loader, and UI refreshes are separate.
async function trace(path){
  const {Scene}=await import(path)
  const after=Scene.prototype.onAfterRender
  const proto=CanvasRenderingContext2D.prototype,draw=proto.drawImage
  const main=document.getElementById('stage'),rows=[],inputs=[]
  const clock=()=>performance.now()
  const read=()=>{
    const d=document.querySelector('#inspectionBearing canvas')?.dataset??{}
    return {x:Number(d.keeperX),y:Number(d.keeperY),following:d.following==='true',
      feet:[Number(d.feetX),Number(d.feetY)],subject:[Number(d.subjectX),Number(d.subjectY)]}
  }
  let pending,small=0
  function painted(end,copy){
    const {size,calls}=pending
    pending=null
    rows.push({end,copy,size,calls,small,actor:main.dataset.sculpt})
    small=0
    const input=inputs.at(-1)
    if(input?.changed!=null)input.painted??=end-input.at
  }
  Scene.prototype.onAfterRender=function(r,s,c,...args){
    after.call(this,r,s,c,...args)
    if(insetAt&&c.isOrthographicCamera&&!r.getRenderTarget()&&r.domElement.width<=1344){
      small+=clock()-insetAt
      insetAt=undefined
    }
    if(!c.isPerspectiveCamera||r.getRenderTarget()||!main.dataset.sculpt)return
    const gl=r.getContext()
    pending={canvas:r.domElement,size:[gl.drawingBufferWidth,gl.drawingBufferHeight],calls:r.info.render.calls}
    const submitted=pending
    queueMicrotask(()=>{
      if(pending===submitted&&submitted.canvas.isConnected&&submitted.canvas.nextElementSibling===main&&
        submitted.canvas.classList.contains('watchSurface'))painted(clock(),0)
    })
  }
  proto.drawImage=function(...args){
    if(!pending||this.canvas!==main||args[0]!==pending.canvas)return draw.apply(this,args)
    const start=clock(),result=draw.apply(this,args),end=clock()
    painted(end,end-start)
    return result
  }
  const finish=Scene.prototype.onBeforeRender
  let insetAt
  Scene.prototype.onBeforeRender=function(r,s,c,...args){
    if(c.isOrthographicCamera&&!r.getRenderTarget()&&r.getContext() instanceof WebGL2RenderingContext&&
      r.domElement.width<=1344&&main.dataset.sculpt)insetAt=clock()
    return finish.call(this,r,s,c,...args)
  }
  function listen(e){
    if(!e.isTrusted||e.repeat)return
    const control=e.target.closest?.('#watchPad,#inspectionBearing canvas,[data-action=watch]')
    if(!control&&!e.code)return
    inputs.push({name:e.code||control.id||control.tagName,at:clock(),queue:clock()-e.timeStamp,from:read()})
  }
  document.addEventListener('pointerdown',listen,true)
  document.addEventListener('keydown',listen,true)
  new MutationObserver(()=>{
    const event=inputs.at(-1)
    if(!event||event.changed!=null)return
    const p=read(),dist=Math.hypot(p.x-event.from.x,p.y-event.from.y)
    if(event.name==='CANVAS'?p.following:dist>.25){
      event.changed=clock()-event.at
      event.to=p
    }
  }).observe(document.getElementById('game'),{subtree:true,attributes:true,
    attributeFilter:['data-keeper-x','data-keeper-y','data-following']})
  window.watchProbe={read,rows,inputs}
}
function rates(label,rows){
  assert.ok(rows.length>=3,label+' needs at least 3 actual inspection frames')
  const dt=rows.slice(1).map((r,i)=>r.end-rows[i].end)
  const sorted=a=>a.slice().sort((a,b)=>a-b)
  const intervals=sorted(dt),copy=sorted(rows.map(r=>r.copy))
  const pct=(a,p)=>+a[Math.ceil(p*a.length)-1].toFixed(2)
  const ms=dt.reduce((sum,x)=>sum+x,0)
  console.log('RATE',label,JSON.stringify({frames:rows.length,intervals:dt.length,ms:Math.round(ms),
    fps:+(1000*dt.length/ms).toFixed(2),p50:pct(intervals,.5),p95:pct(intervals,.95),p99:pct(intervals,.99),
    max:pct(intervals,1),slow250:dt.filter(n=>n>250).length,copyMedian:pct(copy,.5),
    insetSubmit:pct(sorted(rows.map(r=>r.small)),.5),size:rows[0].size}))
  assert.ok(rows.every(r=>r.size[0]===7680&&r.size[1]===4320&&r.calls>0&&r.actor==='MH_ZhouJianshan'),
    'each sample must be a native inspection render of the father')
}

// Same exposed upper-body selection as the plan-turn player test, using
// the live projection. A shift in camera position never becomes a hardcoded click.
async function selectDad(page){
  const watch=page.locator('#actionBubbles[data-target="person:dad"] [data-action=watch]')
  for(const t of [.34,.25,.45,.57,.62,.34,.25,.45]){
    const hit=await page.waitForFunction(t=>{
      const el=document.querySelector('#residents [data-person=dad]:not([hidden])')
      if(!el)return
      const r=el.getBoundingClientRect(),x=r.x+r.width/2
      const y=r.y+r.height*t
      return document.elementFromPoint(x,y)?.id==='stage'?[x,y]:[]
    },t)
    const point=await hit.jsonValue()
    if(!point.length)continue
    await page.mouse.move(...point)
    try{await watch.click({timeout:4200})}
    catch(e){if(e.name==='TimeoutError')continue;throw e}
    console.log('RESIDENT',point)
    return
  }
  throw Error('No visible watch action over father')
}
export async function measureWatch(browser,port,out){
  const width=7680,height=4320,timeout=900000
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1})
  page.setDefaultTimeout(90000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{
    if(m.type()==='error'&&/Shader Error|VALIDATE_STATUS|GL_INVALID_OPERATION|CONTEXT_LOST_WEBGL/i.test(m.text()))
      errors.push(m.text().slice(0,180))
  })
  const shot=name=>page.screenshot({path:out+'/watch-'+name+'.jpg',quality:93,timeout:120000})
  const stage=page.locator('#stage'),inset=page.locator('#inspectionBearing canvas')
  const pad=page.locator('#watchPad')
  const count=()=>page.evaluate(()=>window.watchProbe.rows.length)
  const rows=index=>page.evaluate(i=>window.watchProbe.rows.slice(i),index)
  const frames=async n=>page.waitForFunction(i=>window.watchProbe.rows.length>=i,(await count())+n)
  const input=()=>page.evaluate(()=>window.watchProbe.inputs.at(-1))
  const state=()=>page.evaluate(()=>window.watchProbe.read())
  const live='body[data-orbit=true] #stage[data-sculpt=MH_ZhouJianshan]'
  const room='body[data-view=room][data-zone] #opening[hidden]'
  async function hold(name,key,axis){
    const before=await count()
    if(key)await page.keyboard.down(key)
    else{
      const b=await pad.boundingBox()
      assert.ok(b?.width>0,'walking pad is visible')
      await page.mouse.move(b.x+b.width*(.5+axis[0]*.34),b.y+b.height*(.5+axis[1]*.34))
      await page.mouse.down()
    }
    try{
      if(!key)assert.ok(await pad.locator('.grip').getAttribute('transform'),'pad received pointer')
      await frames(4)
    }finally{
      if(key)await page.keyboard.up(key)
      else await page.mouse.up()
    }
    if(!key)assert.equal(await pad.locator('.grip').getAttribute('transform'),null)
    await frames(2)
    const event=await input()
    console.log('INPUT',name,JSON.stringify({key:event.name,queue:event.queue,changed:event.changed,painted:event.painted,
      from:[event.from.x,event.from.y],to:[event.to?.x,event.to?.y]}))
    assert.equal(event.name,key?'Key'+key.toUpperCase():'watchPad')
    assert.ok(await page.locator(live).count(),'observation stays open while walking')
    const batch=await rows(before)
    rates(name,batch)
    return event.changed!=null&&event.painted!=null
  }
  try{
    const at=Date.now()
    await page.goto('http://127.0.0.1:'+port+'/?campaign=0&lang=zh-CN',{timeout})
    const title=page.locator('#cover [data-cmd=new]')
    await title.waitFor({timeout})
    await page.evaluate(trace,'/three/three.module.js')
    const click=Date.now()
    await title.click()
    await page.waitForSelector(room,{state:'attached',timeout})
    const size=()=>stage.evaluate(c=>[c.width,c.height])
    assert.deepEqual(await size(),[width,height])
    console.log('OPEN',click-at,Date.now()-click)
    const opened=Date.now()
    await selectDad(page)
    await page.waitForSelector(live,{timeout})
    await inset.waitFor({timeout})
    await pad.waitFor({timeout})
    await page.waitForFunction(()=>window.watchProbe.rows.length>0&&
      Number.isFinite(window.watchProbe.read().x)&&Number.isFinite(window.watchProbe.read().y),null,{timeout:60000})
    assert.deepEqual(await size(),[width,height])
    console.log('OBSERVE',Date.now()-opened,JSON.stringify(await state()))
    const idle=await count()
    await page.waitForTimeout(10000)
    await frames(3)
    rates('observe',await rows(idle))
    await shot('dad')
    const start=await count()
    // A person can be up against a cabinet. Let the opposite direction
    // establish movement if the first push met a solid obstacle.
    const right=await hold('walk-d','d')
    const left=await hold('walk-a','a')
    assert.ok(right||left,'WASD must move the keeper')
    const padRight=await hold('pad-right',null,[1,0])
    const padLeft=await hold('pad-left',null,[-1,0])
    assert.ok(padRight||padLeft,'pad must move the keeper')
    const padUp=await hold('pad-up',null,[0,-1])
    const padDown=await hold('pad-down',null,[0,1])
    assert.ok(padUp||padDown,'walking must not lose sight beside the dining table')
    rates('walk-and-pad',await rows(start))
    const [u,v]=(await state()).subject
    assert.ok([u,v].every(n=>n>0&&n<1),'target on live inset')
    const b=await inset.boundingBox()
    assert.equal((await state()).following,false)
    await page.mouse.click(b.x+b.width*u,b.y+b.height*v)
    await page.waitForFunction(()=>window.watchProbe.read().following)
    await frames(4)
    const follow=await input()
    console.log('FOLLOW',JSON.stringify({queue:follow.queue,changed:follow.changed,painted:follow.painted}),JSON.stringify(await state()))
    assert.equal(follow.name,'CANVAS')
    assert.ok(follow.changed!=null&&follow.painted!=null,'follow state visible in subsequent inspection draw')
    await shot('follow')
    const exit=Date.now()
    await page.keyboard.press('Escape')
    await page.waitForSelector(room,{state:'attached'})
    await pad.waitFor({state:'hidden'})
    await inset.waitFor({state:'hidden'})
    assert.equal(await stage.getAttribute('data-sculpt'),null)
    await page.keyboard.press('BracketRight')
    await page.waitForSelector('#planCompass[data-turned]')
    console.log('EXIT and free turn',Date.now()-exit)
    assert.deepEqual(errors,[])
    console.log('PASS native watch movement')
  }catch(error){
    console.error('WATCH FAILURE',String(error).slice(0,440),errors,
      await page.evaluate(()=>[document.body?.dataset.view,document.body?.dataset.orbit,
        document.querySelector('#verbs strong')?.textContent,window.watchProbe?.read(),window.watchProbe?.rows.length]))
    await shot('failed')
    throw error
  }finally{await page.close()}
}
if(globalThis.headless){
  const browser=await globalThis.headless.launch()
  try{await measureWatch(browser,process.env.PORT,process.env.INSPECTION_OUTPUT)}
  finally{await browser.close()}
}
