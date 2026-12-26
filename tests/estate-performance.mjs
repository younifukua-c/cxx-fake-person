// Measure actual animation frames on a separate page. Never advance the
// clock by fixed steps. Sampling moves only the camera used for painting.
import {chromium} from 'playwright-core'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {W,H} from '../src/render/lens.js'
import {minEstateScale} from '../src/render/manor-camera.js'
import {perimeter} from '../src/core/property-line.js'
import {survey} from './ground-input.mjs'
import {onEstate} from '../src/core/property-space.js'
import {riverX} from '../src/core/valley-space.js'

const out=process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/Perf'
await mkdir(out,{recursive:true})
const count=Number(process.env.FRAMES||90)
const browser=await chromium.launch({headless:true,channel:process.env.CHROME_CHANNEL||'chrome'})
const viewport={width:1600,height:900}
const page=await browser.newPage({viewport,deviceScaleFactor:Number(process.env.SCALE||1)})
const errors=[]
page.setDefaultTimeout(Number(process.env.PINEVEIL_TEST_TIMEOUT||120000))
page.on('pageerror',e=>{if(!errors.length)console.error(e.message);errors.push(e.message)})
page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(-260))}})
function probe(renderer,scene,nodes){
  const bench=window.bench
  if(!bench.gpu){
    const gl=renderer.getContext()
    const ext=gl.getExtension('WEBGL_debug_renderer_info')
    bench.gpu=gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER)
  }
  if(bench.analyze){
    bench.analyze=false
    bench.list=[]
    bench.hooks=[]
    scene.traverseVisible(o=>{
      if(!o.isMesh)return
      const fn=o.onBeforeRender
      bench.hooks.push([o,fn])
      o.onBeforeRender=function(...args){
        let path='',p=this
        while(p){
          if(nodes.includes(p))path='actor/'
          else if(p.name)path=p.name+'/'+path
          p=p.parent
        }
        const tris=Math.round((this.geometry.index?.count??this.geometry.attributes.position.count)*(this.count??1)/3)
        bench.list.push([path||'misc',tris,this.material.type,this.count??1])
        return fn.apply(this,args)
      }
    })
  }
  renderer.info.autoReset=false
  renderer.info.reset()
  bench.renderStart=performance.now()
}
function report(renderer,start,frame){
  const b=window.bench
  const {calls,triangles}=renderer.info.render
  const now=performance.now()
  if(b.hooks){
    for(const [o,fn] of b.hooks)o.onBeforeRender=fn
    b.hooks=null
  }
  if(b.frames)b.frames.push({delta:start-b.last,prep:b.renderStart-start,draw:b.drawn-b.renderStart,
    x:Math.round(-frame.x/frame.scale),programs:renderer.info.programs.length,
    blit:now-b.drawn,calls,triangles,w:renderer.domElement.width,h:renderer.domElement.height})
  b.last=start
}
function summary(frames){
  const stat=(key,q=.5)=>{
    const a=frames.map(f=>f[key]).sort((a,b)=>a-b)
    return Math.round(a[Math.floor(q*a.length)]*10)/10
  }
  const ms=frames.reduce((n,f)=>n+f.delta,0)/frames.length
  return {fps:+(1000/ms).toFixed(1),median:stat('delta'),p95:stat('delta',.95),worst:stat('delta',.9999),
    over70:frames.filter(f=>f.delta>70).length,prep:stat('prep'),
    draw:stat('draw'),blit:stat('blit'),calls:stat('calls'),triangles:stat('triangles'),width:stat('w'),height:stat('h')}
}
const views={daily:null,trail:onEstate('yard',6200,860),creek:onEstate('yard',riverX(2660),958),
  wide:[1348,758],perimeter:onEstate('yard',...perimeter[1])}
try{
  await page.addInitScript(()=>{
    const bench=window.bench={slow:[],inputs:[]}
    for(const type of ['pointerdown','click','keydown']){
      document.addEventListener(type,()=>bench.inputs.push([type,performance.now()]),{capture:true})
    }
    if(PerformanceObserver.supportedEntryTypes.includes('long-animation-frame')){
      new PerformanceObserver(list=>{
        for(const entry of list.getEntries()){
          if(!bench.from||entry.startTime+entry.duration<bench.from)continue
          const scripts=entry.scripts.map(s=>[s.invoker,s.sourceFunctionName,s.duration])
          bench.slow.push({start:entry.startTime,duration:entry.duration,scripts})
        }
      }).observe({type:'long-animation-frame'})
    }
  })
  await page.route('**/src/render/estate-view.js*',async r=>{
    const response=await r.fetch()
    const body=(await response.text()).replaceAll('\r\n','\n')
      .replace('const {x,y,scale}=frame','const started=performance.now();const {x,y,scale}=window.bench.frame??frame')
      .replace('renderer.render(world.scene,camera)',';('+probe+')(renderer,world.scene,nodes);renderer.render(world.scene,camera);window.bench.drawn=performance.now()')
      .replace('c.restore()', 'c.restore();('+report+')(renderer,started,frame)')
    assert.ok(body.includes('bench.drawn')&&body.includes('b.last=start'))
    await r.fulfill({response,body})
  })
  const title=process.env.FROM_TITLE==='1'
  const begin=Date.now()
  await page.goto('http://127.0.0.1:'+(process.env.PORT||2050)+(title?'/':'/?campaign=0&new=1'))
  if(title){
    await page.click('[data-cmd=new]')
  }
  await page.waitForFunction(()=>window.bench.last>0&&document.querySelector('#opening').hidden&&document.querySelector('#cover').hidden)
  console.log('GPU',await page.evaluate(()=>window.bench.gpu),'start',Date.now()-begin)
  await page.waitForLoadState('networkidle')
  for(const name of (process.env.VIEWS||'daily,trail,creek,wide').split(',')){
    if(name==='walk'){
      await page.click('[data-speed="4"]')
      const landing=await survey(page,'yard',[riverX(2430),1096])
      await page.mouse.click(...landing)
      await page.keyboard.press('r')
      await page.evaluate(()=>{Object.assign(window.bench,{frame:null,frames:[],from:window.bench.last})})
      await page.waitForSelector('body[data-zone=yard]')
      await page.waitForFunction(x=>window.bench.frames.at(-1)?.x>x,riverX(1740))
      const frames=await page.evaluate(()=>window.bench.frames)
      console.log(name,JSON.stringify(summary(frames)))
      const moving=frames.findIndex(f=>f.x>frames[0].x)
      assert.ok(moving>0,'The camera followed the player along the trail')
      console.log('moving',JSON.stringify(summary(frames.slice(moving))))
      const timing=await page.evaluate(()=>{
        const {from,inputs,slow}=window.bench
        return {from,inputs,slow}
      })
      await writeFile(out+'/walk.json',JSON.stringify({summary:summary(frames),frames,timing}))
      continue
    }
    const view=views[name.split('-')[0]]
    const scale=minEstateScale
    const frame=view?{x:W/2-view[0]*scale,y:H/2-view[1]*scale,scale}:null
    await page.evaluate(frame=>Object.assign(window.bench,{frame,frames:[]}),frame)
    await page.waitForFunction(()=>window.bench.frames.length>=10)
    await page.evaluate(()=>window.bench.frames=[])
    await page.waitForFunction(n=>window.bench.frames.length>=n,count)
    const frames=await page.evaluate(()=>{const b=window.bench,a=b.frames;b.frames=null;b.analyze=true;return a})
    console.log(name,JSON.stringify(summary(frames)))
    await page.waitForFunction(()=>!window.bench.analyze)
    const list=await page.evaluate(()=>window.bench.list)
    await writeFile(out+'/'+name+'.json',JSON.stringify({summary:summary(frames),frames,list}))
    if(!name.includes('-'))await page.screenshot({path:out+'/'+name+'.jpg',quality:94})
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}
