import assert from 'node:assert/strict'
import {survey} from './ground-input.mjs'
import {clickArt,useFarm} from './place-input.mjs'
import {original} from './estate-native.mjs'
import {barnStops} from '../src/core/barn-space.js'

export async function barnWork(p,out,report){
  const speed=n=>p.locator('[data-speed="'+n+'"]').click()
  const snapshot=()=>p.evaluate(()=>{
    const q=farm.player(),life=farm.state().life
    return {zone:q.zone,at:[q.x,q.y],goal:q.goal,walk:q.walking,job:q.active?.chore,
      door:q.doorAction?.id,doors:life.doors,loft:q.onLoft,held:q.feedCarry,meal:life.livestock,
      message:document.querySelector('#toast')?.textContent}
  })
  const confirm=async(name,fn,arg)=>{
    await p.waitForFunction(fn,arg,{timeout:35000})
    const state=report[name]=await snapshot()
    console.log(name,state.zone,state.at,state.held)
    assert.equal(await p.locator('#placeMenu').isVisible(),false)
  }
  const photo=name=>p.screenshot({path:out+'/'+name+'.png'})
  try{
    await p.evaluate(()=>farm.day())
    // Adjust the habit through the same drawer as the user. An unworried
    // keeper leaves the door open, even with somebody ringing at the gate.
    const board=p.locator('#estateParameters')
    await board.locator('.trigger').click()
    await board.locator('[data-tab=person]').click()
    const caution=board.locator('[data-param=caution] input[type=number]')
    await caution.fill('20')
    await caution.press('Enter')
    await board.locator('.close').click()
    assert.equal(await p.evaluate(()=>farm.player().nature.caution),20)
    await speed(4)
    await p.mouse.click(...await survey(p,'yard',[488,443]))
    await confirm('exit',()=>farm.player().zone==='yard'&&!farm.player().walking)
    assert.equal(report.exit.doors.front,1)
    await p.mouse.move(...await survey(p,'hall',[1451,671]))
    await p.locator('#actionBubbles[data-target="door:front"] [data-action=closeDoor]').click({timeout:6000})
    await confirm('shut',()=>!farm.state().life.doors.front&&!farm.player().doorAction)
    await clickArt(p,'barn')
    const entered=([x,y])=>Math.hypot(farm.player().x-x,farm.player().y-y)<5&&!farm.player().walking
    await confirm('enter',entered,barnStops.entry.at)
    await survey(p,'yard',barnStops.ladder.at)
    await photo('inside')
    if(process.argv.includes('--print'))await original(p,out,report,'barn')
    await useFarm(p,'ladder')
    await confirm('climbing',()=>!!farm.player().active?.ladder)
    await photo('climb')
    await confirm('above',()=>farm.player().onLoft===true)
    await useFarm(p,'loft')
    await confirm('hay',()=>farm.player().feedCarry==='hay')
    assert.ok(Math.hypot(...report.hay.at.map((v,i)=>v-barnStops.loft.at[i]))<5)
    assert.ok(Math.hypot(...report.hay.at.map((v,i)=>v-report.above.at[i]))>45)
    assert.equal(report.hay.meal.loftHay,1)
    assert.equal(report.hay.meal.stock.hay-report.hay.meal.loftHay,2)
    await photo('carry')
    if(process.argv.includes('--print'))await original(p,out,report,'loft')
    await useFarm(p,'ladder')
    await confirm('down',()=>!farm.player().onLoft&&!farm.player().active)
    await useFarm(p,'manger')
    await confirm('cow',()=>farm.state().life.livestock?.hayTime!=null)
    assert.equal(report.cow.meal.loftHay,1)
    await speed(1)
    await survey(p,'yard',barnStops.entry.at)
    await speed(4)
    await clickArt(p,'barn')
    await confirm('reenter',entered,barnStops.entry.at)
    // The last bale is lower. Carry it clear of the shelf, then put it
    // back on the same deck before fetching grain for the birds.
    await useFarm(p,'ladder')
    await confirm('again',()=>farm.player().onLoft===true)
    await useFarm(p,'loft')
    await confirm('lastBale',()=>farm.player().feedCarry==='hay')
    assert.equal(report.lastBale.meal.loftHay,0)
    assert.equal(report.lastBale.meal.stock.hay,2)
    await useFarm(p,'loft')
    await confirm('returned',()=>!farm.player().feedCarry&&!farm.player().active)
    assert.equal(report.returned.meal.loftHay,1)
    assert.equal(report.returned.meal.stock.hay,3)
    await useFarm(p,'ladder')
    await confirm('unloaded',()=>!farm.player().onLoft&&!farm.player().active)
    await useFarm(p,'grain')
    await confirm('grain',()=>farm.player().feedCarry==='grain')
    await useFarm(p,'scatter')
    await confirm('birds',()=>farm.state().life.livestock?.grainTime!=null)
    await speed(1)
    await p.keyboard.press('Home')
    await p.waitForTimeout(1300)
    await photo('meal')
    await useFarm(p,'eggs')
    await confirm('eggs',()=>!!farm.state().life.plan.chores?.eggs)
    assert.deepEqual(report.eggs.meal.stock,{hay:3,grain:3})
  }catch(e){
    console.log(await snapshot())
    await photo('stopped')
    throw e
  }
}
