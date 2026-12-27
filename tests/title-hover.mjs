import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const out=process.env.INSPECTION_OUTPUT
assert.match(out,/^E:/i)
Object.assign(process.env,{TEMP:out,TMP:out,TMPDIR:out})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disk-cache-dir='+out+'/cache','--disable-breakpad']})
try{
  const page=await browser.newPage({viewport:{width:1707,height:898},deviceScaleFactor:1.5})
  const client=await page.context().newCDPSession(page)
  await client.send('Performance.enable')

  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  await page.addInitScript(()=>{
   const f=window.perf={frames:[],pointers:[],long:[],errors:[],draw:[],change:[]}
   new PerformanceObserver(list=>{for(const e of list.getEntries()) f.long.push([e.startTime,e.duration])}).observe({type:'longtask',buffered:true})
   const loop=t=>{f.frames.push(performance.now()); requestAnimationFrame(loop)}
   requestAnimationFrame(loop)
   let id=''
   document.addEventListener('pointermove',e=>{
     const b=e.target.closest('.mainMenu button:enabled')
     if(!b)return
     const start=performance.now()
     const next=b.dataset.cmd
     const changed=next!==id
     id=next
     requestAnimationFrame(()=>{
       if(id===next&&!b.hasAttribute('data-selected'))f.errors.push(next)
       f.pointers.push(performance.now()-e.timeStamp)
       if(changed) f.change.push(performance.now()-start)
     })
   },true)
   const proto=WebGL2RenderingContext.prototype
   for(const fn of ['drawElements','drawArrays']){
     const orig=proto[fn]
     proto[fn]=function(...args){
       if(this.canvas.className==='keepsakes'){
         const now=performance.now()
         if(!f.draw.length||now-f.draw.at(-1)>7)f.draw.push(now)
       }
       return orig.apply(this,args)
     }
   }
  })
  await page.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/'+(process.argv[2]||''),{waitUntil:'domcontentloaded'})
  const buttons=page.locator('.mainMenu button:enabled')
  await buttons.first().waitFor()
  const points=await buttons.evaluateAll(bs=>bs.map(b=>{const {x,y,width,height}=b.getBoundingClientRect();return [x+.52*width,y+.5*height]}))
  const metrics=async()=>Object.fromEntries((await client.send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]))
  for(const name of ['cold','idle','warm']){
   const before=await metrics()
   const start=await page.evaluate(()=>performance.now())
   if(name==='idle')await page.waitForTimeout(1800)
   else for(let i=0;i<6;i++)for(const j of [0,1,2,1])await page.mouse.move(...points[j],{steps:6})
   const data=await page.evaluate(({start,name})=>{
     const f=window.perf
     function stat(values){
       const ns=values.slice().sort((a,b)=>a-b)
       return [ns.length,...[.5,.95,1].map(q=>+(ns[Math.max(0,Math.ceil(q*ns.length)-1)]||0).toFixed(1))]
     }
     function gaps(vals){return stat(vals.flatMap((v,i)=>i&&v>=start?[v-vals[i-1]]:[]))}
     const d={name,start:Math.round(start),elapsed:Math.round(performance.now()-start),frame:gaps(f.frames),draw:gaps(f.draw),move:stat(f.pointers),change:stat(f.change),long:f.long.filter(([t])=>t>=start).map(([t,v])=>Math.round(v)),miss:f.errors.length,resources:performance.getEntriesByType('resource').length}
     f.pointers=[];f.change=[]
     return d
   },{start,name})
   const after=await metrics()
   for(const k of ['LayoutCount','RecalcStyleCount','LayoutDuration','ScriptDuration','TaskDuration'])data[k]=+((after[k]-before[k])*(k.includes('Duration')?1000:1)).toFixed(1)
   console.log(JSON.stringify(data))
   assert.equal(data.miss,0)
   if(name!=='idle')assert.equal(data.change[0],24)
   if(name==='warm')assert.ok(data.draw[0]>=data.frame[0]*.75,'hover renders at half rate')

  }
  await page.mouse.move(...points[0])
  await page.mouse.down()
  await page.mouse.move(2,2)
  await page.mouse.up()
  assert.ok(await buttons.first().isVisible(),'releasing outside must not launch a game')
  await buttons.first().focus()
  await buttons.nth(1).hover()
  await page.keyboard.press('ArrowDown')
  assert.equal(await buttons.nth(2).getAttribute('data-selected'),'')
  await page.screenshot({path:out+'/menu.png'})
  assert.deepEqual(errors,[])
  console.log(await page.evaluate(()=>[document.querySelector('.keepsakes').width,getComputedStyle(document.querySelector('.glowTrack')).transition,document.querySelector('#cover').className]))
}finally{await browser.close()}
