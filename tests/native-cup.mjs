import assert from 'node:assert/strict'
import {television} from '../src/core/estate-layout.js'
import {cupSource,cupSize,shelfFoot} from '../src/core/cup-sources.js'
import {depth} from '../src/core/country-space.js'
import {W,H} from '../src/render/lens.js'
import {diningTable} from '../src/render/dining-layout.js'

// Observe the existing renderer only. No model, save, input or game clock
// is supplied by the test. A submitted mesh alone does not prove visibility.
async function watch(source){
  if(window.cupFrame)return
  const {Scene}=await import(source)
  const after=Scene.prototype.onAfterRender
  let renderer,scene,camera
  Scene.prototype.onAfterRender=function(r,s,c,...args){
    after.call(this,r,s,c,...args)
    if(!r.getRenderTarget()&&c.isOrthographicCamera&&this.children.some(o=>o.name==='FarmhouseFront')){
      renderer=r;scene=this;camera=c
    }
  }
  window.cupFrame=slot=>{
    if(!scene)return null
    const list=renderer.renderLists.get(scene,0),gl=renderer.getContext()
    const result={size:[gl.drawingBufferWidth,gl.drawingBufferHeight],view:camera.quaternion.toArray(),
      mug:0,water:false,wet:0,grips:[]}
    for(const pass of [list.opaque,list.transmissive,list.transparent]){
      for(const {object} of pass??[]){
        if(object.userData.wallRadius&&!object.parent.name.startsWith('Mug_')){
          const root=object.parent
          result.grips.push({at:root.matrixWorld.elements.slice(12,15),water:root.children.some(
            n=>n.visible&&n.geometry?.type==='CircleGeometry')})
        }
        for(let node=object;node;node=node.parent){
          if(node.name==='Mug_'+slot){
            result.mug++
            result.water||=object.geometry?.type==='CircleGeometry'
            result.position=node.position.toArray()
            result.tilt=node.rotation.x
            break
          }
          if(node.name.startsWith('CupSpill_')){
            result.wet++
            result.mark=node.name
            result.markAt=node.position.toArray()
            break
          }
        }
      }
    }
    return result
  }
}

function sameSpill(previous,current){
  assert.equal(current.length,1)
  const [{wet=1,...initial}]=previous,[{wet:later=1,...observed}]=current
  assert.deepEqual(observed,initial)
  assert.ok(later>0&&later<=wet)
}

const frames=(p,n)=>p.evaluate(n=>new Promise(done=>{
  const step=()=>--n<=0?done():requestAnimationFrame(step)
  requestAnimationFrame(step)
}),n)

// Read a fixed landmark in the unrotated room and drag an exposed patch
// of floor. Never choose a game coordinate by writing a camera transform.
async function aim(p,x,y,zoom=true){
  const box=await p.locator('#stage').boundingBox()
  const cx=box.x+box.width/2,cy=box.y+box.height/2
  const [u,v]=television.screen
  // Leave the kitchen in view between adjacent actions. This is important
  // while water dries in game time and people move past the sink.
  if(zoom){
    const [a,b,k]=await p.locator('#props [data-appliance=tv]').evaluate(el=>
      [parseFloat(el.style.left)/100,parseFloat(el.style.top)/100,Number(el.style.getPropertyValue('--size'))])
    const dx=box.width*(.5-a-(x-u)*k/W),dy=box.height*(.5-b-(y-v)*k/H)
    if(k>=1.45&&Math.abs(dx)<box.width*.32&&Math.abs(dy)<box.height*.28)return [cx-dx,cy-dy]
  }
  await p.keyboard.press('Home')
  await p.mouse.move(cx,cy)
  await p.mouse.wheel(0,1200)
  await frames(p,3)
  for(let step=0;step<14;step++){
    const [a,b,k]=await p.locator('#props [data-appliance=tv]').evaluate(el=>
      [parseFloat(el.style.left)/100,parseFloat(el.style.top)/100,Number(el.style.getPropertyValue('--size'))])
    const dx=box.width*(.5-a-(x-u)*k/W),dy=box.height*(.5-b-(y-v)*k/H)
    if(Math.hypot(dx,dy)<8){
      if(!zoom)return [cx-dx,cy-dy]
      await p.mouse.move(cx-dx,cy-dy)
      await p.mouse.wheel(0,-480)
      await frames(p,3)
      zoom=false
      continue
    }
    const n=Math.max(1,Math.ceil(Math.max(Math.abs(dx)/box.width,Math.abs(dy)/box.height)*2))
    const at=await p.evaluate(points=>points.find(([x,y])=>document.elementFromPoint(x,y)?.id==='stage'),
      [0,-.15,.15,-.22,.22].map(d=>[cx-dx/(2*n),cy-dy/(2*n)+d*box.height]))
    assert.ok(at,'exposed floor')
    await p.mouse.move(...at)
    await p.mouse.down({button:'right'})
    await p.mouse.move(at[0]+dx/n,at[1]+dy/n,{steps:3})
    await p.mouse.up({button:'right'})
    await frames(p,2)
  }
  throw Error('pan '+[x,y])
}

export async function cupRun(browser,port,out){
  const size=[7680,4320],viewport={width:size[0],height:size[1]}
  const p=await browser.newPage({viewport,deviceScaleFactor:1})
  p.setDefaultTimeout(105000)
  const errors=[]
  p.on('pageerror',error=>errors.push(error.message))
  let slot=0,step='title'
  const read=(save='auto')=>p.evaluate(([i,save])=>{
    const {estate,hero}=JSON.parse(localStorage.getItem('pineveil.v1.'+save))
    const {cups,spills=[]}=estate.life.drinking
    return {cup:cups[i],spills,ids:cups.map(c=>c.id),water:estate.stock.water,
      player:[hero.x,hero.y],minute:estate.minute,held:cups.filter(c=>c.holder==='zhou').length}
  },[slot,save])
  const picture=()=>p.evaluate(i=>window.cupFrame(i),slot)
  async function shot(name){
    const view=await picture()
    assert.deepEqual(view?.size,size)
    assert.deepEqual(await p.locator('#stage').evaluate(c=>[c.width,c.height]),size)
    await p.screenshot({path:out+'/'+name+'.jpg',quality:95,timeout:105000})
    console.log('CUP',name,JSON.stringify(view),JSON.stringify(await read()))
    return view
  }
  async function enter(cmd){
    step=cmd
    const title=p.locator('#cover [data-cmd='+cmd+']')
    await title.waitFor({timeout:300000})
    await p.evaluate(watch,'/three/three.module.js')
    await title.click()
    await p.waitForSelector('body[data-view=room][data-zone=hall] #opening[hidden]',{state:'attached',timeout:420000})
    await frames(p,3)
    assert.deepEqual((await picture()).size,size)
  }
  async function expect(place,ml){
    await p.waitForFunction(([i,place,ml])=>{
      const c=JSON.parse(localStorage.getItem('pineveil.v1.auto')).estate.life.drinking.cups[i]
      return c.place===place&&c.ml===ml
    },[slot,place,ml])
    await frames(p,2)
    const state=await read(),{cup:c}=state
    assert.equal(state.ids.length,new Set(state.ids).size)
    assert.equal(c.id,'cup'+(slot+1))
    assert.equal(c.holder,place==='hand'?'zhou':null)
    assert.equal(state.held,Number(place==='hand'))
    if(ml)assert.deepEqual([c.source,c.waterKind],['basin','tap'])
    console.log('ACTION',step,c.place,c.ml,c.dirty,state.water,state.spills.length,c.x,c.y,c.height)
    return state
  }
  async function icon(button){
    await button.waitFor({state:'visible',timeout:24000})
    assert.equal((await button.innerText()).trim(),'')
    assert.equal(await button.locator('svg').count(),1)
    assert.ok(await button.getAttribute('aria-label'))
  }
  async function action(key,x,y){
    step=key
    const xy=await aim(p,x,y)
    await p.mouse.move(1,1)
    await frames(p,2)
    await p.mouse.move(...xy)
    const button=p.locator('#actionBubbles [data-action="cup-'+key+'"]')
    await icon(button)
    if(key.startsWith('pick-'))await p.mouse.click(...xy)
    else await button.click({timeout:12000})
  }
  async function take(){
    const [x,y]=shelfFoot(slot)
    await action('take-cup'+(slot+1),x,y-6)
    return expect('hand',0)
  }
  async function tap(wash){
    const {point:[x,y],height}=cupSource('basin')
    await action(wash?'wash':'fill-basin',x,y-height*Math.sqrt(1-depth*depth)-14)
    return wash?expect('kitchen',0):expect('hand',cupSize)
  }
  async function ground(toss,full,table=false){
    step=(toss?'throw':table?'table':'place')+(full?'-full':'-empty')
    const [x,y]=toss?[666,297]:table?[778,269]:[668,230]
    await p.mouse.click(...await aim(p,x,y),{button:'right'})
    const button=p.locator('#fieldIntent [data-intent='+(toss?'throwItem':'dropHeld')+']')
    await icon(button)
    await button.click()
    const {cup,spills}=await expect('floor',full&&!toss?cupSize:0)
    assert.equal(cup.zone,'hall')
    assert.equal(cup.dirty,!table)
    assert.equal(cup.height||0,table?diningTable.height:0)
    assert.ok(Math.hypot(cup.x-x,cup.y-y)<4)
    assert.equal(spills.length,Number(toss&&full))
    if(toss&&full){
      const [spill]=spills
      assert.deepEqual([spill.cupId,spill.zone,spill.ml,spill.source,spill.waterKind],
        [cup.id,cup.zone,cupSize,'basin','tap'])
      assert.ok(Math.hypot(spill.x-cup.x,spill.y-cup.y)<1)
      assert.ok(!cup.source&&!cup.waterKind)
    }
    if(toss)await p.waitForFunction(i=>{
      const view=window.cupFrame(i)
      return view.mug>0&&Math.abs(view.tilt-Math.PI/2)<.01
    },slot)
    await aim(p,cup.x,cup.y-6)
    await p.mouse.move(1,1)
    await frames(p,2)
    const view=await shot(step)
    assert.ok(view.mug>0)
    assert.ok(Math.abs(view.tilt-(toss?Math.PI/2:0))<.01)
    assert.equal(view.water,cup.ml>0)
    assert.equal(view.wet>0,!!spills.length)
    if(view.wet){
      assert.equal(view.mark,'CupSpill_'+spills[0].id)
      assert.ok(Math.hypot(view.position[0]-view.markAt[0],view.position[2]-view.markAt[2])<8)
    }
    return cup
  }
  async function pick(c){
    if(c.fallenYaw!=null){
      step='pick-'+c.id
      const xy=await aim(p,c.x,c.y-6)
      await p.mouse.move(...xy)
      await icon(p.locator('#actionBubbles [data-action="cup-'+step+'"]'))
      await p.mouse.click(...xy)
    }else await action('pick-'+c.id,c.x,c.y-6)
    return expect('hand',c.ml)
  }
  try{
    await p.goto('http://127.0.0.1:'+port+'/?campaign=0&lang=zh-CN')
    await enter('new')
    step='walk'
    await p.mouse.click(...await aim(p,659,417,false))
    await p.waitForFunction(()=>{
      const {hero}=JSON.parse(localStorage.getItem('pineveil.v1.auto'))
      return Math.hypot(hero.x-659,hero.y-417)<130
    })
    slot=await p.evaluate(()=>JSON.parse(localStorage.getItem('pineveil.v1.auto')).estate.life.drinking.cups
      .findIndex(c=>c.place==='kitchen'&&!c.ml&&!c.dirty))
    assert.ok(slot>=0)
    const before=await read()
    assert.equal((await take()).water,before.water)
    assert.ok((await shot('empty-hand')).grips.some(g=>!g.water))
    await pick(await ground(false,false,true))
    await pick(await ground(false,false))
    await pick(await ground(true,false))
    assert.equal((await tap(true)).cup.dirty,false)
    const clean=await take()
    assert.equal((await tap(false)).water,clean.water-1)
    assert.ok((await shot('filled-hand')).grips.some(g=>g.water))
    await pick(await ground(false,true,true))
    await pick(await ground(false,true))
    const thrown=await ground(true,true)
    const after=await pick(thrown)
    assert.equal(after.spills.length,1)
    await aim(p,thrown.x,thrown.y-6)
    const returned=await shot('recovered')
    assert.equal(returned.mug,0)
    assert.ok(returned.wet)
    step='save'
    await p.locator('#tools [data-do=pause]').click()
    const nav=p.locator('#folio[data-page=pause] .pauseNav')
    await nav.locator('[data-cmd=save]').click()
    await p.waitForFunction(()=>!!localStorage.getItem('pineveil.v1.manual'))
    const manual=await read('manual')
    assert.equal(manual.cup.holder,'zhou')
    sameSpill(after.spills,manual.spills)
    await nav.locator('[data-cmd=home]').click()
    await p.locator('body[data-view=title] #cover [data-cmd=continue]').waitFor()
    const saved=await read()
    await enter('continue')
    const resumed=await expect('hand',0)
    assert.deepEqual(resumed.cup,saved.cup)
    sameSpill(saved.spills,resumed.spills)
    assert.deepEqual(await read('manual'),manual)
    await aim(p,thrown.x,thrown.y-6)
    const loaded=await shot('reload')
    assert.ok(loaded.wet&&!loaded.mug)
    step='turn'
    await p.locator('[data-do=plan-turnRight]').click()
    await frames(p,12)
    const angle=await shot('turn')
    assert.notDeepEqual(angle.view,loaded.view)
    assert.ok(angle.wet&&!angle.mug)
    assert.deepEqual(errors,[])
    console.log('PASS kitchen cup, dry and full placement, throw, recovery, wet floor, save, continue and turn')
  }catch(error){
    console.log('STOP',step,JSON.stringify(await read().catch(()=>null)))
    console.error('CUP FAILURE',step,String(error).slice(0,340),errors.slice(0,3))
    await p.screenshot({path:out+'/failed.jpg',quality:94}).catch(()=>{})
    throw error
  }finally{await p.close()}
}

if(globalThis.headless){
  const browser=await globalThis.headless.launch()
  try{await cupRun(browser,process.env.PORT,process.env.INSPECTION_OUTPUT)}
  finally{await browser.close()}
}
