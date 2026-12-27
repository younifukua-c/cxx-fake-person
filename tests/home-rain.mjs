import assert from 'node:assert/strict'
import {W,H} from '../src/render/lens.js'
import {keyboardCheck} from './keyboard-check.mjs'
import {original} from './estate-native.mjs'
import {gearHeight} from '../src/core/coat-hooks.js'
import {depth} from '../src/core/country-space.js'
import {wildflowers} from '../src/core/wildflowers.js'

export async function homeRain(p,report,out,shot,stopAtUmbrella=false){
  const vertical=Math.sqrt(1-depth*depth)
  const wait=(fn,arg)=>p.waitForFunction(fn,arg,{timeout:26000})
  const capture=name=>p.screenshot({path:out+'/'+name+'.png'})
  async function click(x,y,zone='hall'){
    const target=await p.evaluate(([x,y,zone,w,h])=>{
      const f=farm.room.frame()[zone],stage=document.querySelector('#stage'),r=stage.getBoundingClientRect()
      const a=r.x+(f.x+x*f.scale)/w*r.width,b=r.y+(f.y+y*f.scale)/h*r.height
      return [a,b,document.elementFromPoint(a,b)?.id]
    },[x,y,zone,W,H])
    assert.equal(target[2],'stage','Target is occluded '+JSON.stringify([x,y,target]))
    await p.mouse.move(target[0],target[1])
    console.log('hit',await p.locator('#stage').getAttribute('title'))
    await p.mouse.click(target[0],target[1])
  }
  async function pick(id){
    const item=await p.evaluate(id=>farm.state().life.gear[id],id)
    await click(item.x,item.y-vertical*gearHeight(id,item.hanging),item.zone)
    await wait(id=>farm.state().life.gear[id].held,id)
  }
  try{
    report.fixtures=await p.evaluate(()=>farm.fixtures())
    assert.ok(report.fixtures.some(f=>f.candle&&!f.on))
    await capture('arrival')
    report.keyboard=await keyboardCheck(p)
    await shot('hall',120,110,1.56)
    await pick('flashlight')
    await p.keyboard.press('f')
    await wait(()=>farm.state().life.gear.flashlight.on)
    await p.waitForTimeout(520)
    await p.evaluate(()=>window.readFarm=true)
    await wait(()=>!window.readFarm)
    report.torch=await p.evaluate(()=>window.farmView.torch)
    assert.deepEqual(report.torch,{on:true,size:768,cast:true})
    await capture('light')
    await p.keyboard.press('Shift+f')
    await wait(()=>!farm.state().life.gear.flashlight.held)
    await p.waitForTimeout(760)
    await capture('dropped')
    await pick('raincoat')
    await p.waitForTimeout(550)
    await capture('dressing')
    await p.waitForTimeout(810)
    await pick('umbrella')
    const lamp=report.fixtures.find(f=>f.zone==='hall'&&f.x>980&&f.x<1230&&f.y>475&&f.y<570)
    assert.ok(lamp,'Missing front desk lamp')
    await click(lamp.u,lamp.v)
    await wait(id=>farm.state().life.switches?.[id]!=null,lamp.id)
    console.log('PASS switch, gear, drop, recover')
    const flower=wildflowers[0]
    await shot('garden',flower.x,flower.y-105,1.56)
    await click(flower.x+108,flower.y,'yard')
    await wait(()=>farm.player().zone==='yard'&&!farm.player().active&&!farm.player().walking)
    await p.keyboard.press('Shift+u')
    await wait(()=>!farm.state().life.gear.umbrella.held)
    await click(flower.x,flower.y-flower.height*vertical,'yard')
    await wait(()=>{
      const p=farm.player()
      return p.active?.homeReach&&p.phase/p.active.duration>.57
    })
    await capture('picking')
    await wait(id=>farm.state().life.wildflowers?.[id]==='picked',flower.id)
    const hero=await p.evaluate(()=>{const {x,y,heldPlant}=farm.player();return {x,y,id:heldPlant.id}})
    await click(hero.x,hero.y-90,'yard')
    await p.locator('[data-intent=dropHeld]').click()
    await wait(id=>farm.state().life.placed?.[id]?.item.id===id,hero.id)
    await pick('umbrella')
    await p.keyboard.press('u')
    await wait(()=>farm.state().life.gear.umbrella.on)
    await p.waitForTimeout(310)
    await capture('opening')
    await p.waitForTimeout(660)
    await capture('umbrella')
    if(process.argv.includes('--umbrella-print'))await original(p,out,report,'umbrella-8k')
    if(stopAtUmbrella)return
    await p.keyboard.press('u')
    await p.waitForTimeout(700)
    await p.keyboard.press('y')
    await wait(()=>!farm.state().life.gear.raincoat.on)
    await p.waitForTimeout(1320)
    await p.evaluate(()=>{farm.state().minute=1247;farm.state().weather={id:'flood'}})
    await wait(()=>farm.player().clothing.surface>.3)
    await capture('storm')
    await p.evaluate(()=>{farm.state().minute=870;delete farm.state().weather})
    await p.waitForTimeout(460)
    await capture('sun')
    report.items=await p.evaluate(()=>farm.state().life.gear)
    report.bouquet=await p.evaluate(()=>farm.state().life.cutFlowers)
    report.clothing=await p.evaluate(()=>farm.player().clothing)
    console.log('PASS picking, umbrella, wet clothes and clear weather',report.bouquet)
    if(process.argv.includes('--rooms')){
      await p.locator('[data-speed="2"]').click()
      await shot('bedroom',-500,-164,1.56)
      const wick=report.fixtures.find(f=>f.candle&&f.x<400)
      await click(wick.u,wick.v)
      await wait(id=>farm.state().life.switches?.[id]===true,wick.id)
      await shot('candle',-500,-164,1.56)
      await click(wick.u,wick.v)
      await wait(id=>farm.state().life.switches?.[id]===false,wick.id)
      console.log('PASS candle on and off')
      const plate=await p.evaluate(()=>farm.fixtures().find(f=>f.zone==='hall'&&f.switchAt&&f.u<400&&f.v<300))
      assert.ok(plate,'Missing bedside switch plate')
      await click(...plate.switchAt)
      await wait(id=>farm.state().life.switches?.[id]===true,plate.id)
      await p.waitForTimeout(420)
      await capture('switched')
      report.wallSwitch=await p.evaluate(id=>farm.fixtures().find(f=>f.id===id),plate.id)
      assert.equal(report.wallSwitch.on,true)
      console.log('PASS wall switch')
      for(const [x,y,name] of [[285,393,'main'],[1200,297,'spare']]){
        await shot(name+'-door',x-1024,y-554,1.56)
        await click(x,y)
        await wait(([x,y])=>{
          const p=farm.player()
          return p.zone==='hall'&&Math.hypot(p.x-x,p.y-y)<15
        },[x,y])
        await capture(name)
        console.log('PASS arrived in',name)
      }
    }
  }catch(error){
    await capture('stopped')
    report.stopped=await p.evaluate(()=>{
      const {x,y,zone,walking,active,goal}=farm.player()
      return {x,y,zone,walking,active:active?.task,goal,gear:farm.state().life.gear,
        hint:document.querySelector('#stage').title,toast:document.querySelector('#toast').textContent}
    })
    console.log(report.stopped)
    throw error
  }
}
