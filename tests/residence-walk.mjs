import assert from 'node:assert/strict'
import {original} from './estate-native.mjs'
import {areas} from '../src/core/grounds.js'
import {familyBasin} from '../src/core/wash-layout.js'
import {atBarn,bathroomEntry} from '../src/core/estate-layout.js'
import {barnStops,barnLocal} from '../src/core/barn-space.js'
import {W,H} from '../src/render/lens.js'

// Sight past the end of the rack. Only the starting stance and gaze are
// staged. A real click on the roll must walk to the rack and take one bundle.
export async function baleSurvey(page,shot,original){
  const start=atBarn(-110,-16),rack=barnStops.straw.at
  assert.ok(areas.yard.walkable(start)&&areas.yard.clear(start,rack))
  const before=await page.evaluate(async at=>{
    const {moveZone}=await import('/src/core/grounds.js')
    const {setEnvironment}=await import('/src/core/environment-preview.js')
    const {setDoorPosition}=await import('/src/core/doorways.js')
    const {feedStatus}=await import('/src/core/livestock.js')
    const s=farm.state()
    setEnvironment(s,'weather','clear')
    setEnvironment(s,'minute',790)
    setDoorPosition(s.life,'barn',1)
    moveZone(farm.controller,'yard',at,0)
    farm.room.eyes.connect(farm.player())
    return feedStatus(s.life,s.day)
  },start)
  assert.ok(!before.held&&before.floorHay>0)
  await page.waitForFunction(()=>!!farm.room.eyes.scene.getObjectByName('Winter hay roll'))
  await page.evaluate(async()=>{
    const {eyePosition}=await import('/src/render/eye-camera.js')
    const eye=farm.room.eyes,roll=eye.scene.getObjectByName('Winter hay roll')
    const from=eyePosition(farm.player(),eye.camera.position.clone())
    const d=roll.getWorldPosition(from.clone()).sub(from)
    const {heading,pitch}=eye.frame()
    eye.pan((Math.atan2(d.z,d.x)-heading)/.00222,(pitch-Math.atan2(d.y,Math.hypot(d.x,d.z)))/.00222)
    eye.zoom(1.5)
  })
  await page.waitForFunction(()=>farm.room.eyes.camera.zoom>=1.498)
  const hit=await page.evaluate(([x,y])=>farm.room.eyes.hit(x,y)?.names,[W/2,H/2])
  await shot('bale')
  assert.ok(hit?.includes('Winter hay roll'),'Blocked bale sightline '+JSON.stringify(hit))
  if(original){
    await page.waitForFunction(()=>{
      const roll=farm.room.eyes.scene.getObjectByName('Winter hay roll')
      const mat=roll.children.find(m=>m.material?.vertexColors).material
      return [mat.map,mat.normalMap,mat.roughnessMap].every(t=>t.image?.width===8192&&t.image.height===8192)
    },null,{timeout:20000})
    await original('bale')
  }
  const box=await page.locator('#stage').boundingBox()
  await page.mouse.click(box.x+box.width/2,box.y+box.height/2)
  await page.waitForFunction(()=>farm.player().feedCarry==='hay',null,{timeout:30000})
  const after=await page.evaluate(async()=>{
    const {feedStatus}=await import('/src/core/livestock.js')
    const s=farm.state(),{x,y,zone}=farm.player()
    return {x,y,zone,...feedStatus(s.life,s.day)}
  })
  assert.equal(after.zone,'yard')
  const [u,z]=barnLocal(after.x,after.y),[x,y]=barnLocal(...rack)
  assert.ok(Math.hypot(u-x,z-y)<5,'Did not reach hay rack')
  assert.equal(after.floorHay,before.floorHay-1)
  assert.equal(after.loftHay,before.loftHay)
  assert.equal(after.held,'hay')
  await shot('bale-held')
  return {start,hit,before,after}
}

async function ivySurvey(page,out){
  const before=await page.evaluate(async()=>{
    const {moveZone}=await import('/src/core/grounds.js')
    const {stops}=await import('/src/core/room.js')
    const {useWater,heldCup}=await import('/src/core/drinking.js')
    const {sillPlant}=await import('/src/core/step-over.js')
    const {eyePosition}=await import('/src/render/eye-camera.js')
    const s=farm.state(),p=farm.player(),eye=farm.room.eyes
    moveZone(farm.controller,'hall',stops.mother,0)
    const {cupSource}=await import('/src/core/cup-sources.js')
    const take=useWater(s,p,'take','cup1')
    if(take)throw Error(take)
    moveZone(farm.controller,'hall',cupSource('basin').at,0)
    const error=useWater(s,p,'fill','basin')
    if(error)throw Error(error)
    moveZone(farm.controller,'hall',[sillPlant.x,744],Math.PI/2)
    eye.connect(p)
    const pos=eyePosition(p,eye.camera.position.clone())
    const object=eye.scene.getObjectByName('South window ivy')
    const delta=object.getWorldPosition(pos.clone()).sub(pos)
    eye.pan(0,(eye.frame().pitch-Math.atan2(delta.y+13,delta.z))/.00222)
    return {ml:heldCup(s,p).ml,damp:object.userData.dampness}
  })
  await page.waitForFunction(()=>farm.room.eyes.hit(836,470.5)?.names.includes('South window ivy'))
  const box=await page.locator('#stage').boundingBox()
  await page.mouse.click(box.x+box.width/2,box.y+box.height/2)
  await page.waitForFunction(()=>{
    const p=farm.player()
    return p.active?.ivy&&p.active.started&&p.phase/p.active.duration>.49
  })
  await page.screenshot({path:out+'/pour.jpg',quality:94})
  await page.waitForFunction(()=>farm.state().life.windowIvy?.ml>0)
  const after=await page.evaluate(async()=>{
    const {heldCup}=await import('/src/core/drinking.js')
    const {state,room,player}=farm
    return {ml:heldCup(state(),player()).ml,damp:room.eyes.scene.getObjectByName('South window ivy').userData.dampness}
  })
  assert.ok(before.ml>after.ml&&after.ml>0&&before.damp<after.damp)
  await page.screenshot({path:out+'/damp.jpg',quality:94})
  return {before,after}
}

// Camera surveys pin only the weather and starting feet. They do not
// substitute for input-driven walks or change a player's local save.
export async function residenceWalk(page,out,report){
  await page.waitForFunction(()=>window.farm?.room.eyes?.scene)
  await page.waitForFunction(()=>document.querySelector('#opening')?.hidden||!document.querySelector('#opening'))
  if(process.argv.includes('--aisle')){
    const {residenceAisle}=await import('./residence-aisle.mjs')
    await residenceAisle(page,out,report)
    if(!process.argv.includes('--look'))return
  }
  if(process.argv.includes('--jump')){
    const {residenceJump}=await import('./residence-jump.mjs')
    return residenceJump(page,out,report)
  }
  if(process.argv.includes('--look')){
    const {residenceLook}=await import('./residence-look.mjs')
    return residenceLook(page,out,report)
  }
  if(process.argv.includes('--ivy')){
    report.ivy=await ivySurvey(page,out)
    console.log('Ivy',report.ivy)
    return
  }
  if(process.argv.includes('--bale')){
    const shot=name=>page.screenshot({path:out+'/'+name+'.jpg',quality:94})
    const capture=process.argv.includes('--native')?name=>original(page,out,report,name):null
    report.bale=await baleSurvey(page,shot,capture)
    console.log('Bale',report.bale)
    return
  }
  const state=()=>page.evaluate(()=>{
    const {room,player}=farm,{x,y}=player(),{camera}=room.eyes
    const hit=room.eyes.hit(836,470)
    return {x,y,angle:room.eyes.frame(),position:camera.position.toArray(),type:camera.type,names:hit?.names,id:hit?.id}
  })
  report.start=await state()
  assert.equal(report.start.type,'PerspectiveCamera')
  await page.screenshot({path:out+'/start.jpg',quality:92})
  if(process.argv.includes('--controls')){
    const {residenceInput}=await import('./residence-input.mjs')
    const finish=process.argv.includes('--video')&&await (await import('./house-replay.mjs')).record(page,out,report)
    try{return await residenceInput(page,out,report)}
    finally{if(finish)await finish()}
  }
  const native=process.argv.includes('--native')
  const rooms=[
    ['lounge',1020,674,-2.48,-.16],
    ['hearth',808,765,-2.98,-.09],
    ['west',455,649,3.02,-.04],
    ['kitchen',670,417,-1.32,-.17],
    ['bedroom',428,307,-2.36,-.23],
    ['twin',1290,246,-1.92,-.2],
    ['bath',1310,457,-1.26,-.32],
    ['suite',-42,410,-2.35,-.32],
    ['primary-mirror',...familyBasin.at,-Math.PI/2-familyBasin.yaw,-.13],
    ['shared-mirror',...bathroomEntry.mirror,-1.93,-.16],
    ['dining',846,510,-2.7,-.24],
    ['ceiling',670,417,-1.4,.6],
    ['porch',1307,662,1.16,-.09],
    ['night',670,417,-1.32,-.17,1320],
    ['lamps',670,417,-1.32,-.17,1320],
    ['entry',1307,662,1.16,-.09,1310],
    ['rain',1020,674,-2.48,-.16,800,'rain']
  ]
  report.survey={}
  for(const [name,x,y,heading,tilt,minute=790,weather='clear'] of rooms){
    assert.ok(areas.hall.walkable([x,y]),name+' is not a walkable vantage')
    await page.evaluate(async({name,x,y,heading,tilt,minute,weather})=>{
      const {setEnvironment}=await import('/src/core/environment-preview.js')
      for(const [k,v] of Object.entries({weather,minute}))setEnvironment(farm.state(),k,v)
      const p=farm.player()
      const life=farm.state().life
      life.switches??={}
      for(const light of farm.fixtures())if(light.id.startsWith('pendant:'))
        life.switches[light.id]=name==='lamps'||name==='entry'
      Object.assign(p,{x,y,heading,target:heading})
      farm.room.eyes.connect(p)
      farm.room.eyes.pan(0,(-.15-tilt)/.00222)
      if(name.endsWith('-mirror')){
        const e=farm.room.eyes,id=name==='primary-mirror'?'Family mirror':'Vanity mirror'
        const {eyePosition}=await import('/src/render/eye-camera.js')
        const origin=eyePosition(p,e.camera.position.clone())
        const delta=e.scene.getObjectByName(id).getWorldPosition(origin.clone()).sub(origin)
        e.pan((Math.atan2(delta.z,delta.x)-heading)/.00222,(tilt-Math.atan2(delta.y,Math.hypot(delta.x,delta.z)))/.00222)
      }
    },{name,x,y,heading,tilt,minute,weather})
    await page.waitForTimeout(760)
    report.survey[name]=await state()
    if(name==='bath')assert.ok(!report.survey[name].names.includes('FarmhouseFront'))
    if(name.endsWith('-mirror'))assert.ok(report.survey[name].names.includes('Mirror glass'),name)
    await page.screenshot({path:out+'/'+name+'.jpg',quality:94})
    console.log(name,report.survey[name].names)
    if(native&&['lounge','kitchen','bedroom','bath','suite','primary-mirror','ceiling','lamps'].includes(name))await original(page,out,report,name)
  }
}
