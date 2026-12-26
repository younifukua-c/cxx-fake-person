import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {chromium} from 'playwright-core'
import {riverX} from '../src/core/valley-space.js'

// Reuse the running game server, with only the blank test page intercepted.
const out=process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/ManorLight/ridge'
const tmp=join(out,'temp')
await mkdir(tmp,{recursive:true})
process.env.TEMP=process.env.TMP=tmp
const viewport={width:1600,height:900}
const views=[
  ['valley',riverX(2550),1080],
  ['trail',6200,1050],
  ['gate',2150,985],
  ['landing',riverX(2650),870,1220]
]
const browser=await chromium.launch({headless:true,channel:process.env.CHROME_CHANNEL||'chrome'})
try{
  const page=await browser.newPage({viewport,deviceScaleFactor:1})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.stack||e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())})
  const url='http://127.0.0.1:'+(process.env.PORT||2050)+'/landscape-check'
  await page.route(url,r=>r.fulfill({contentType:'text/html',
    body:'<!doctype html><style>body{margin:0}canvas{display:block}</style><link rel="icon" href="data:,">'}))
  await page.goto(url)
  const render=await page.evaluateHandle(async viewport=>{
    const T=await import('/three/three.module.js')
    const {createEstate}=await import('/src/render/estate-view.js')
    const {depth,vertical}=await import('/src/render/estate-craft.js')
    const {onEstate}=await import('/src/core/property-space.js')
    const {gardenState}=await import('/src/core/garden.js')
    const loaded=new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>reject(Error('Landscape assets timed out')),90000)
      T.DefaultLoadingManager.onLoad=()=>{clearTimeout(timeout);resolve()}
      T.DefaultLoadingManager.onError=id=>{clearTimeout(timeout);reject(Error('Missing asset '+id))}
    })
    const world=createEstate()
    const run={day:1,minute:1080,life:{plan:{chores:{}},riverBucket:false}}
    gardenState(run)
    const step=()=>world.step(2.4,[],{life:run.life,box:{lid:0,taken:false,phase:0}},.4)
    step()
    await loaded
    step()
    if(!world.scene.getObjectByName('River pail')?.visible)throw Error('Missing river pail')
    const camera=new T.OrthographicCamera(0,1,0,-1,1,8500)
    camera.position.set(0,5000*depth,5000*vertical)
    camera.lookAt(0,0,0)
    const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance',preserveDrawingBuffer:true})
    renderer.setSize(viewport.width,viewport.height)
    renderer.shadowMap.enabled=true
    renderer.shadowMap.type=T.PCFShadowMap
    document.body.append(renderer.domElement)
    return ([,u,v,width=2696])=>{
      const [x,y]=onEstate('yard',u,v)
      const height=width===2696?1517:width*viewport.height/viewport.width
      world.sunlight(x,y)
      Object.assign(camera,{left:x-width/2,right:x+width/2,top:-y+height/2,bottom:-y-height/2})
      camera.updateProjectionMatrix()
      renderer.render(world.scene,camera)
      if(renderer.getContext().isContextLost())throw Error('Lost landscape WebGL context')
      const {calls,triangles}=renderer.info.render
      return {calls,triangles}
    }
  },viewport)
  for(const view of views){
    const stats=await render.evaluate((draw,view)=>draw(view),view)
    assert(stats.triangles>0)
    await page.screenshot({path:join(out,view[0]+'.jpg'),quality:96})
    console.log(view[0],stats)
  }
  assert.deepEqual(errors,[])
}finally{
  await browser.close()
}
