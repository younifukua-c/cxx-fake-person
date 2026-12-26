// Prepare a stand point in an isolated run, then use real pointer events.
// Do not grant items, force marker visibility, or invoke action handlers.
import assert from 'node:assert/strict'
import {enterBarn,useFarm} from './place-input.mjs'

export async function markerAudit(p,report){
  const ids=await p.evaluate(()=>[...document.querySelectorAll('#places [aria-controls="placeMenu"]')].map(el=>el.dataset.item??el.dataset.site))
  report.farmCommands=await p.locator('#places [data-do^="life-farm-"]').evaluateAll(nodes=>nodes.map(n=>n.dataset.do))
  if(process.argv.includes('--farm-marks'))return checkFarm(p,report)
  if(!ids.length)throw Error('No room markers')
  const marks=report.marks=[]
  for(const id of ids){
    const target=p.locator('#places .placeMark:is([data-item="'+id+'"],[data-site="'+id+'"])')
    const position=await p.evaluate(async id=>{
      const {placePoint,placeZone}=await import('/src/core/interaction-range.js')
      const {moveZone}=await import('/src/core/grounds.js')
      const zone=placeZone(id),at=placePoint(id)
      farm.dismiss()
      // A waiting guest replaces the gate menu with direct conversation.
      // Exercise the gate's ordinary actions once that guest has left.
      if(id==='gate'){
        const {decision}=await import('/src/core/estate.js')
        decision(farm.state(),'leave')
      }
      moveZone(farm.controller,zone,at,0)
      farm.room.homestead()
      const camera=farm.room.frame()[zone]
      farm.room.pan(836-camera.x-at[0]*camera.scale,570-camera.y-at[1]*camera.scale)
      for(let i=0;i<4;i++)await new Promise(requestAnimationFrame)
      return {zone,at,guest:farm.state().guest}
    },id)
    const row={id,...position}
    marks.push(row)
    if(!await target.isVisible()){row.status='hidden';continue}
    const box=await target.boundingBox()
    const x=box.x+box.width/2,y=box.y+box.height/2
    row.top=await p.evaluate(([x,y])=>document.elementFromPoint(x,y)?.closest('button')?.outerHTML.slice(0,126),[x,y])
    await p.mouse.click(x,y)
    await p.evaluate(()=>new Promise(requestAnimationFrame))
    row.expanded=await target.getAttribute('aria-expanded')
    row.options=await p.locator('#placeMenu:visible [data-do^="life-choose-"],#placeMenu:visible [data-do^="life-group-"]').allTextContents()
    row.status=row.expanded==='true'&&row.options.length?'opened':'check'
  }
  console.log('markers',marks.length,'opened',marks.filter(row=>row.status==='opened').length)
  console.log('unconfirmed',marks.filter(row=>row.status!=='opened').map(row=>row.id+' '+row.status))
  if(marks.some(row=>row.status!=='opened'))throw Error('Unconfirmed place menus')
}

async function checkFarm(p,report){
  const log=report.checked=[]
  p.setDefaultTimeout(32000)
  const wait=async(id,done,arg)=>{
    await p.waitForFunction(done,arg,{timeout:60000})
    log.push(id)
    console.log('checked',id)
  }
  const speed=()=>p.locator('[data-speed="4"]').click()
  if(process.argv.includes('--patrol')){
    await speed()
    await p.locator('[data-cue=bell]').dblclick()
    await p.locator('[data-do=sign]').click()
    await p.waitForSelector('body[data-gesture=write]')
    await p.keyboard.press('Escape')
    await p.keyboard.press('q')
    await p.locator('[data-do=admit]').click()
    await p.mouse.move(450,410)
    await p.mouse.wheel(0,650)
    await wait('admitted',()=>JSON.parse(localStorage.getItem('pineveil.v1.auto')).activities.gu.zone==='hall')
    await enterBarn(p)
    await p.locator('[data-do=life-farm-patrol]').click()
    return wait('patrol',()=>document.querySelector('body[data-view=patrol][data-orbit=true]'))
  }
  await speed()
  for(const id of ['gate','barn']){
    // Use the same open-door preparation as the parameter panel. Exercise
    // the close itself with the real marker and the door's normal sweep.
    const opened=await p.evaluate(async id=>{
      const {doorStand,setDoorPosition}=await import('/src/core/doorways.js')
      const {moveZone,sites}=await import('/src/core/grounds.js')
      const {barnStops}=await import('/src/core/barn-space.js')
      const [x,y]=(id==='gate'?sites.gate:barnStops.entry).at
      const {at}=doorStand({zone:'yard',x,y},id)
      moveZone(farm.controller,'yard',at,0)
      farm.room.homestead()
      return setDoorPosition(farm.state().life,id,1)
    },id)
    assert.ok(opened,id)
    await p.locator('[data-do=life-farm-'+id+']').click()
    await wait(id,key=>!farm.state().life.doors[key]&&!farm.player().doorAction,id)
  }
  const wood=await p.evaluate(()=>farm.state().stock.wood)
  await useFarm(p,'straw')
  await wait('straw',()=>farm.player().feedCarry==='hay')
  await useFarm(p,'straw')
  await wait('return',()=>!farm.player().feedCarry&&!farm.player().active)
  await useFarm(p,'wood')
  await wait('wood',n=>farm.state().stock.wood===n+1,wood)
  await useFarm(p,'fieldaxe')
  await wait('fieldaxe',()=>farm.state().life.timber?.axe)
  await useFarm(p,'fieldaxe')
  await wait('rack',()=>!farm.state().life.timber.axe)
  await useFarm(p,'stores')
  await wait('stores',()=>document.querySelectorAll('#aside:not([hidden]) [data-do^=life-open-]').length>=2)
  await p.keyboard.press('Escape')
  await p.waitForSelector('#aside',{state:'hidden'})
  await useFarm(p,'parcel')
  await wait('parcel',()=>document.querySelector('#toast:not([hidden])')?.textContent.includes('包裹'))
}
