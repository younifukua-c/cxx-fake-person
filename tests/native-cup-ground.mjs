import assert from 'node:assert/strict'
import {cupSize,cupSource,shelfFoot} from '../src/core/cup-sources.js'
import {depth} from '../src/core/country-space.js'
import {onEstate} from '../src/core/property-space.js'
import {leafBed} from '../src/core/yard-tracks.js'
import {yardLevel} from '../src/render/estate-grade.js'

// Read the rendered camera and actual draw list. Observe the mesh lifecycle
// before the click, including events which may occur during a screenshot.
async function observe([source,depth]){
  const {Scene,Vector3}=await import(source)
  const after=Scene.prototype.onAfterRender
  let camera,slot,mark,previous
  const proof={samples:0,removed:0,geometry:0,material:0}
  window.observeMug=i=>{slot=i}
  window.groundPixel=([x,y])=>{
    const q=new Vector3(x,0,y/depth).project(camera)
    const b=document.getElementById('stage').getBoundingClientRect()
    return [b.x+(q.x+1)*b.width/2,b.y+(1-q.y)*b.height/2]
  }
  window.cupProof=proof
  Scene.prototype.onAfterRender=function(r,s,c,...rest){
    after.call(this,r,s,c,...rest)
    if(r.getRenderTarget()||!c.isOrthographicCamera||!this.children.some(o=>o.name==='FarmhouseFront'))return
    camera=c
    const gl=r.getContext()
    proof.size=[gl.drawingBufferWidth,gl.drawingBufferHeight]
    if(slot==null)return
    const list=r.renderLists.get(this,0)
    let mug,pool,water=false,splash=false
    for(const pass of [list.opaque,list.transmissive,list.transparent]){
      for(const {object} of pass??[]){
        if(object.name.startsWith('CupSpill_'))pool=object
        if(object.name==='Cup splash'&&object.count)splash=true
        if(object.parent?.name==='Mug_'+slot){
          mug=object.parent
          if(object.geometry.type==='CircleGeometry')water=true
        }
      }
    }
    proof.mug=mug&&{pos:mug.position.toArray(),tilt:mug.rotation.x,water}
    proof.pool=pool?.name
    if(pool&&!mark){
      mark=pool.name
      proof.id=mark
      proof.at=pool.position.toArray()
      pool.addEventListener('removed',()=>proof.removed++)
      pool.geometry.addEventListener('dispose',()=>proof.geometry++)
      pool.material.addEventListener('dispose',()=>proof.material++)
    }
    if(mark)proof.attached=this.children.some(node=>node.name===mark)
    if(!pool||splash||!mug||Math.abs(mug.rotation.x-Math.PI/2)>.01)return
    const sample={alpha:pool.material.opacity,scale:pool.scale.x}
    if(previous&&(previous.alpha<sample.alpha-1e-5||previous.scale<sample.scale-1e-5))proof.grew=true
    proof.first??=sample
    proof.last=previous=sample
    proof.samples++
  }
}

const frames=(p,n=2)=>p.evaluate(n=>new Promise(done=>{
  const step=()=>--n<=0?done():requestAnimationFrame(step)
  requestAnimationFrame(step)
}),n)

// Pan by dragging bare floor. At a zero bearing, a level point projected
// through the current main camera gives the same pixel as the plan pointer.
async function aim(p,at,zoom=false){
  const box=await p.locator('#stage').boundingBox()
  const cx=box.x+box.width/2,cy=box.y+box.height/2
  const pixel=()=>p.evaluate(xy=>window.groundPixel(xy),at)
  for(let i=0;i<12;i++){
    const [u,v]=await pixel()
    const dx=cx-u,dy=cy-v
    if(Math.abs(dx)<box.width*(zoom?.015:.29)&&Math.abs(dy)<box.height*(zoom?.015:.28)){
      if(!zoom)return [u,v]
      await p.mouse.move(u,v)
      await p.mouse.wheel(0,-760)
      await frames(p,3)
      return pixel()
    }
    const n=Math.ceil(Math.max(Math.abs(dx)/box.width,Math.abs(dy)/box.height)*2)
    const start=await p.evaluate(list=>list.find(([x,y])=>document.elementFromPoint(x,y)?.id==='stage'),
      [0,-.14,.14,-.23,.23].map(d=>[cx-dx/(2*n),cy-dy/(2*n)+d*box.height]))
    assert.ok(start,'exposed floor to drag')
    await p.mouse.move(...start)
    await p.mouse.down({button:'right'})
    await p.mouse.move(start[0]+dx/n,start[1]+dy/n,{steps:3})
    await p.mouse.up({button:'right'})
    await frames(p)
  }
  throw Error('unreachable screen point '+at)
}

export async function groundRun(browser,port,out){
  const size=[7680,4320],errors=[]
  const p=await browser.newPage({viewport:{width:size[0],height:size[1]},deviceScaleFactor:1})
  p.setDefaultTimeout(105000)
  p.on('pageerror',e=>errors.push(e.message))
  let step='title',slot
  const proof=()=>p.evaluate(()=>window.cupProof)
  async function checkYard(){
    const pixels=await p.evaluate(()=>{
      const stage=document.getElementById('stage')
      if(!stage.previousElementSibling?.classList.contains('estateSurface'))return null
      const sample=document.createElement('canvas')
      sample.width=256;sample.height=144
      const pen=sample.getContext('2d')
      pen.drawImage(stage,0,0,256,144)
      return pen.getImageData(0,0,256,144).data.filter((v,i)=>i%4===3&&v>0).length
    })
    console.log('YARD overlay',pixels)
    assert.equal(pixels,0,'no lingering steam, prints or clock over the driveway')
  }
  const read=()=>p.evaluate(i=>{
    const {hero,estate:s}=JSON.parse(localStorage.getItem('pineveil.v1.auto'))
    const {cups,spills=[]}=s.life.drinking
    return {minute:s.minute,day:s.day,at:[hero.x,hero.y],cup:cups[i],water:s.stock.water,spills}
  },slot)
  async function shot(name){
    const sample=await proof()
    assert.deepEqual(sample.size,size)
    assert.deepEqual(await p.locator('#stage').evaluate(c=>[c.width,c.height]),size)
    await p.screenshot({path:out+'/'+name+'.jpg',quality:95})
    console.log('GROUND',name,JSON.stringify(sample),JSON.stringify(await read()))
    return sample
  }
  async function use(key,point){
    step=key
    const xy=await aim(p,point)
    await p.mouse.move(1,1)
    await frames(p)
    await p.mouse.move(...xy)
    const button=p.locator('#actionBubbles [data-action="'+key+'"]')
    await button.waitFor({state:'visible',timeout:24000})
    assert.equal((await button.innerText()).trim(),'')
    assert.equal(await button.locator('svg').count(),1)
    await button.click({timeout:18000})
  }
  async function held(ml){
    await p.waitForFunction(([i,n])=>{
      const c=JSON.parse(localStorage.getItem('pineveil.v1.auto')).estate.life.drinking.cups[i]
      return c.place==='hand'&&c.holder==='zhou'&&c.ml===n
    },[slot,ml])
    console.log('HELD',JSON.stringify(await read()))
  }
  try{
    const main=p.waitForResponse(r=>r.url().endsWith('/src/vigil.js'))
    await p.goto('http://127.0.0.1:'+port+'/?campaign=0&lang=zh-CN')
    assert.equal((await main).status(),200,'game bundle')
    const title=p.locator('#cover [data-cmd=new]')
    await title.waitFor({timeout:300000})
    await p.evaluate(observe,['/three/three.module.js',depth])
    await title.click()
    await p.waitForSelector('body[data-view=room][data-zone=hall] #opening[hidden]',{state:'attached',timeout:420000})
    await frames(p,3)
    assert.deepEqual((await proof()).size,size)
    step='kitchen'
    await p.mouse.click(...await aim(p,[659,417]))
    await p.waitForFunction(()=>{
      const {hero}=JSON.parse(localStorage.getItem('pineveil.v1.auto'))
      return Math.hypot(hero.x-659,hero.y-417)<130
    })
    slot=await p.evaluate(()=>JSON.parse(localStorage.getItem('pineveil.v1.auto')).estate.life.drinking.cups
      .findIndex(c=>c.place==='kitchen'&&!c.ml&&!c.dirty))
    assert.ok(slot>=0)
    const [x,y]=shelfFoot(slot)
    await use('cup-take-cup'+(slot+1),[x,y-6])
    await held(0)
    const before=await read()
    const {point:[u,v],height}=cupSource('basin')
    await use('cup-fill-basin',[u,v-height*Math.sqrt(1-depth*depth)-14])
    await held(cupSize)
    assert.equal((await read()).water,before.water-1)
    // The front knob starts an actual walk to the door and onto the porch.
    await use('openDoor',[1420,735])
    await p.waitForSelector('body[data-zone=yard]')
    await p.waitForFunction(()=>{
      const {hero}=JSON.parse(localStorage.getItem('pineveil.v1.auto'))
      return Math.hypot(hero.x-488,hero.y-443)<14
    })
    await held(cupSize)
    await shot('yard-carry')
    await checkYard()
    step='driveway'
    const landing=[455,576]
    const target=await aim(p,onEstate('yard',...landing),true)
    await p.mouse.click(...target,{button:'right'})
    const toss=p.locator('#fieldIntent [data-intent=throwItem]')
    await toss.waitFor({timeout:24000})
    assert.equal((await toss.innerText()).trim(),'')
    await p.evaluate(i=>window.observeMug(i),slot)
    await toss.click()
    await p.mouse.move(1,1)
    await p.waitForFunction(()=>window.cupProof.samples>0)
    const wet=await read()
    assert.equal(wet.spills.length,1)
    const [spill]=wet.spills,cup=wet.cup
    assert.deepEqual([cup.id,cup.zone,cup.place,cup.holder,cup.ml,cup.dirty],
      [before.cup.id,'yard','floor',null,0,true])
    assert.deepEqual([spill.cupId,spill.zone,spill.ml,spill.source,spill.waterKind],
      [cup.id,'yard',cupSize,'basin','tap'])
    assert.ok(Math.hypot(cup.x-landing[0],cup.y-landing[1])<4)
    assert.ok(Math.hypot(spill.x-cup.x,spill.y-cup.y)<1)
    const damp=await shot('yard-wet')
    assert.equal(damp.pool,'CupSpill_'+spill.id)
    assert.equal(damp.mug.water,false)
    assert.ok(Math.hypot(damp.mug.pos[0]-damp.at[0],damp.mug.pos[2]-damp.at[2])<8)
    assert.ok(Math.abs(damp.at[1]-yardLevel-leafBed(cup.x,cup.y,0)-.64)<.05)
    step='drying'
    // No further input. Wait on the natural clock and the actual release,
    // then allow the next automatic save to catch up without forcing it.
    await p.waitForFunction(()=>window.cupProof.removed>0,null,{timeout:90000})
    await p.waitForFunction(()=>!JSON.parse(localStorage.getItem('pineveil.v1.auto')).estate.life.drinking.spills?.length)
    const dry=await shot('yard-dry')
    await checkYard()
    const end=await read()
    const minutes=(end.day-spill.day)*1440+end.minute-spill.minute
    assert.ok(minutes>=32)
    assert.deepEqual([dry.removed,dry.geometry,dry.material,dry.attached],[1,1,1,false])
    assert.ok(!dry.pool&&dry.mug&&!dry.mug.water)
    assert.ok(dry.samples>1&&!dry.grew&&dry.first.alpha>dry.last.alpha&&dry.first.scale>dry.last.scale)
    assert.deepEqual(dry.mug.pos,damp.mug.pos)
    assert.deepEqual(end.at,wet.at)
    assert.deepEqual(errors,[])
    console.log('PASS outdoor mug, fading spill and disposal. Auto-save elapsed minutes',minutes)
  }catch(error){
    console.error('GROUND FAILURE',step,String(error).slice(0,340),errors.slice(0,3))
    await p.screenshot({path:out+'/failed.jpg',quality:94}).catch(()=>{})
    throw error
  }finally{await p.close()}
}
if(globalThis.headless){
  const browser=await globalThis.headless.launch()
  try{await groundRun(browser,process.env.PORT,process.env.INSPECTION_OUTPUT)}
  finally{await browser.close()}
}
