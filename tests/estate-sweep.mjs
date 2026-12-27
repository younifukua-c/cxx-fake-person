import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {W,H} from '../src/render/lens.js'
import {casks,siloHatch,woodRack} from '../src/core/farm-fixtures.js'
import {depth} from '../src/core/country-space.js'
import {survey} from './ground-input.mjs'
import {original} from './estate-native.mjs'
import {atPen} from '../src/core/estate-layout.js'
import {penValve,drinkingTub} from '../src/core/pen-water.js'
import {channel} from '../src/core/pen-sips.js'

// Serialize just the draw list for this frame. Static scene inventories
// include invisible attachments, occluded rooms and unloaded LODs.
export function census(renderer,scene,camera,leafSheet){
  const list=renderer.renderLists.get(scene,0)
  const lamps=[],draws=[]
  const image=t=>t?{file:t.name||t.image?.src?.slice(0,110),width:t.image?.width,height:t.image?.height,
    canvas:!!t.isCanvasTexture}:null
  const path=o=>{const ids=[];for(;o;o=o.parent)if(o.name)ids.unshift(o.name);return ids.join('/')}
  for(const group of [list.opaque,list.transmissive,list.transparent])for(const {material:m,object:o,geometry:g} of group){
    const sheet=leafSheet(m)
    draws.push({name:path(o),id:o.id,kind:o.type,vertices:g?.attributes?.position?.count,instances:o.count,
      material:m.name,type:m.type,albedo:image(sheet?.bladeColour.value??m.map),
      normal:image(sheet?.bladeNormal.value??m.normalMap),roughness:image(m.roughnessMap),dye:image(m.userData.dyePattern),
      displacement:image(m.displacementMap),mask:image(m.alphaMap??(sheet?sheet.bladeColour.value??m.map:null)),
      ao:image(m.aoMap),metal:image(m.metalnessMap),
      cast:o.castShadow,receive:o.receiveShadow,intensity:m.emissiveIntensity})
  }
  // The estate keeps inactive bulbs for placement. Only lights on the
  // camera's layers (including the pooled point lights) can shade this pass.
  scene.traverseVisible(o=>{if(o.isLight&&o.layers.test(camera.layers))lamps.push({name:path(o),kind:o.type,shadow:o.castShadow,intensity:o.intensity,
    at:o.matrixWorld.elements.slice(12,15),
    range:o.distance,color:o.color.getHexString(),map:o.shadow?.map?.width})})
  return {draws,lamps,cameraLayers:camera.layers.mask,exposure:renderer.toneMappingExposure,toneMapping:renderer.toneMapping,
    shadows:renderer.shadowMap.enabled}
}

export async function sweep(p,out,report,measure){
  if(process.argv.includes('--storm')){
    const panel=p.locator('#estateParameters')
    await panel.locator('.trigger').click()
    await panel.locator('[data-param="weather"] select').selectOption('storm')
    const clock=panel.locator('input[type=time]')
    await clock.fill('21:35')
    await clock.press('Enter')
    await p.waitForFunction(()=>document.querySelector('time').textContent==='21:35',null,{timeout:5000})
    assert.equal(await panel.locator('[data-param="rain"] input[type=range]').inputValue(),'100')
    await panel.locator('.close').click({timeout:5000})
    await p.waitForTimeout(900)
  }else await p.evaluate(()=>farm.day())
  if(process.argv.includes('--care')){
    const {pasturePlay}=await import('./pasture-play.mjs')
    try{await pasturePlay(p,report)}
    catch(error){
      console.log(await p.evaluate(()=>{
        const h=farm.player(),life=farm.state().life
        return {at:[h.zone,h.x,h.y],goal:h.goal,held:h.feedCarry,action:h.active?.chore,
          animals:life.animals,cup:h.cupId,toast:document.querySelector('#toast')?.textContent}
      }))
      throw error
    }
  }
  if(process.argv.includes('--porch-light')||process.argv.includes('--exterior')){
    await p.locator('[data-speed="4"]').click()
    await p.mouse.click(...await survey(p,'yard',[612,492]))
    await p.waitForFunction(()=>farm.player().zone==='yard'&&!farm.player().walking,null,{timeout:30000})
  }
  if(process.argv.includes('--porch-light')){
    const light=await p.evaluate(()=>farm.fixtures().find(f=>f.porch&&(!f.hidden||f.switchAt)))
    assert.ok(light&&!light.on,'An unlit porch light must be available')
    const xy=await survey(p,'hall',light.switchAt??[light.u,light.v])
    await p.mouse.move(...xy)
    console.log('porch switch',light.id,await p.locator('#stage').getAttribute('title'))
    await p.mouse.click(...xy)
    await p.waitForFunction(id=>farm.state().life.switches?.[id]&&farm.fixtures().find(f=>f.id===id)?.on,
      light.id,{timeout:30000})
    report.porchSwitch=light.id
  }
  if(process.argv.includes('--survey-detail')){
    const {surveyDetail}=await import('./estate-detail-survey.mjs')
    return surveyDetail(p,report)
  }
  if(process.argv.includes('--valve')){
    // Let the new clock take effect before measuring flow. Otherwise the
    // noon drink can consume 4.5 L between the first two samples.
    await p.waitForFunction(()=>{
      const life=farm.state().life
      return life.penRound>=2&&!life.penSips&&Object.values(life.animals).every(a=>!a.thirst)
    },null,{timeout:50000})
    await p.evaluate(async stand=>{
      const {moveZone}=await import('/src/core/grounds.js')
      farm.dismiss()
      moveZone(farm.controller,'yard',stand,0)
      farm.room.homestead()
      farm.state().life.penWater={tank:42,tub:5,open:false}
    },atPen(403,18))
    const [x,y]=atPen(drinkingTub.x,drinkingTub.z)
    const read=()=>p.evaluate(()=>({...farm.state().life.penWater,at:[farm.player().x,farm.player().y]}))
    report.valve=[await read()]
    const vertical=Math.sqrt(1-depth*depth)
    for(const [u,v,open] of [[x,y-21,true],[penValve.x,penValve.y-vertical*penValve.height,false]]){
      const xy=await survey(p,'yard',[u,v])
      await p.mouse.move(...xy)
      console.log('valve',open,await p.locator('#stage').getAttribute('title'))
      await p.mouse.click(...xy)
      await p.waitForFunction(value=>farm.state().life.penWater.open===value,open,{timeout:20000})
      await p.waitForTimeout(550)
      report.valve.push(await read())
    }
    const [start,run,stop]=report.valve
    assert.ok(run.tub>start.tub&&stop.tub>run.tub&&stop.tank<run.tank)
    if(!process.argv.includes('--storm')){
      for(const sample of [run,stop]){
        assert.ok(Math.abs(sample.tank+sample.tub-start.tank-start.tub)<.001,'Water lost during transfer')
      }
    }
    assert.ok(Math.hypot(stop.at[0]-penValve.stand[0],(stop.at[1]-penValve.stand[1])/depth)<36)
    if(process.argv.includes('--channel')){
      const [u,v]=atPen(channel.x,channel.z)
      const xy=await survey(p,'yard',[u,v-vertical*channel.level])
      await p.mouse.click(...xy)
      await p.waitForFunction(()=>farm.state().life.penWater.open,null,{timeout:12000})
      report.channelOpened=await read()
      await p.mouse.click(...await survey(p,'yard',[penValve.x,penValve.y-vertical*penValve.height]))
      await p.waitForFunction(()=>!farm.state().life.penWater.open,null,{timeout:12000})
    }
    console.log(report.valve)
    if(process.argv.includes('--fill')){
      await p.mouse.click(...await survey(p,'yard',[penValve.x,penValve.y-vertical*penValve.height]))
      await p.waitForFunction(volume=>farm.state().life.penWater.open&&farm.state().life.penWater.tub>volume+.7,
        stop.tub,{timeout:18000})
    }
  }
  p.on('console',m=>{if(m.text().startsWith('Estate detail'))report.errors.push(m.text())})
  p.on('response',r=>{if(r.url().includes('/art/estate/detail/'))console.log(r.status(),r.url().split('/').at(-1))})
  if(process.argv.includes('--clicks')){
    const inspect=()=>p.evaluate(()=>{
      const h=farm.player(),s=farm.state()
      return {player:[h.zone,h.x,h.y],goal:h.goal,action:h.active?.farmFixture,
        held:h.feedCarry,wood:s.stock.wood,bundles:s.life.porchBundles,clean:s.people[h.id].cleanliness,
        water:s.life.caskLitres,toast:document.querySelector('#toast')?.textContent}
    })
    async function click(item,done){
      const xy=await survey(p,'yard',[item.x,item.y-item.height*Math.sqrt(1-depth*depth)])
      await p.mouse.move(...xy)
      const hint=await p.locator('#stage').getAttribute('title')
      console.log(item.id,hint)
      await p.mouse.click(...xy)
      try{await p.waitForFunction(done,null,{timeout:42000})}
      catch(e){console.log(await inspect());throw e}
      report.actions.push({id:item.id,hint,result:await inspect()})
    }
    report.actions=[]
    await p.evaluate(()=>{
      const s=farm.state()
      s.people[farm.player().id].cleanliness=48
      s.life.caskLitres={porchWater:30,wellWater:30,barnWater:30}
    })
    await p.locator('[data-speed="4"]').click()
    await click(casks[0],()=>farm.state().people[farm.player().id].cleanliness>54)
    await click(woodRack,()=>farm.state().life.porchBundles===2)
    await click(casks[1],()=>farm.state().people[farm.player().id].cleanliness>63)
    await click(siloHatch,()=>farm.player().feedCarry==='grain')
    await click(siloHatch,()=>!farm.player().feedCarry)
    await click(casks[2],()=>farm.state().people[farm.player().id].cleanliness>70)
    await p.locator('[data-speed="1"]').click()
    report.timing=await measure()
    return
  }
  const slots=[
    ['porch',385,298,2.35],['hall',-90,46,2.1],['kitchen',-142,-160,2.65],['orchard',130,694,2.5],
    ['barn',2960,-260,2.12],['silo',2390,-261,2.35],['pen',3890,-16,2.25],['woods',-1488,21,2.1],
    ['cask',casks[0].x,casks[0].y-45,4.7],['ridge',12650,81,2.2],['door',431,355,3.6],['leaves',118,695,4.85],
    ['rug',-374,157,2.8],['latch',2448,-250,4.7],
    ['chair',-455,-35,3.9],['hearth',-644,-7,3.45],['table',-108,-143,3.5],
    ['gable',-490,274,2.9],['steps',442,471,2.1],['plaster',-649,-149,3.55],
    ['floor',-16,-186,3.35],['mantel',-569,-130,4.05],
    ['brick',-412,158,3.85],['entry',426,278,1.99],
    ['sidewall',-440,-153,4.4],['apple',-202,-171,5.1],
    ['linen',-736,309,4.75],['logs',-600,53,4.65],['roof',-1118,119,5.35],
    ['stones',479,790,4.7],['reed',2720,-20,4.75],['trail',4540,1120,3.8],
    ['grassland',4691,853,3.6],['earth',417,775,5.6],['pearwood',-200,870,4.9],
    ['trough',4080,63,4.1],['paddock',3978,141,4.1],
    ['carpet',-388,236,4.5],['pine',4239,718,5],['floorleaves',-817,601,4.8],
    ['pinestand',-1638,-308,4.95],['apron',682,277,4.9],['drain',736,264,5],
    ['peachwood',204,866,4.9],['litter',-1140,120,4.7],['pear',-132,1001,5.2],
    ['oakwood',-962,494,5.1],['sprays',4290,576,5.4]
  ]
  const only=process.argv.find(x=>x.startsWith('--areas='))?.slice(8).split(',')
  const visits=only?only.map(k=>slots.find(s=>s[0]===k)):slots
  if(report.porchSwitch&&only?.includes('porch'))visits.push(['unlit',...slots[0].slice(1)])
  for(const [name,x,y,k] of visits){
    if(name==='unlit'){
      const at=await p.evaluate(()=>{
        window.studying=false
        return farm.fixtures().find(f=>f.porch).switchAt
      })
      assert.ok(at,'The operator must still see the switch at the column')
      const xy=await survey(p,'hall',at)
      await p.mouse.click(...xy)
      await p.waitForFunction(id=>farm.state().life.switches?.[id]===false,report.porchSwitch,{timeout:15000})
      await p.waitForTimeout(600)
    }
    await p.evaluate(([x,y,k,w,h])=>{
      const {room}=farm
      room.homestead()
      room.zoom(k/room.frame().scale,0,0)
      const f=room.frame().yard
      room.pan(w/2-f.x-x*f.scale,h/2-f.y-y*f.scale)
      window.studying=true
    },[x,y,k,W,H])
    await p.waitForTimeout(650)
    await original(p,out,report,name,process.argv.includes('--timed')?30:0)
    const audit=await p.evaluate(()=>window.sweepDraw)
    const conditions=await p.evaluate(()=>({storyMinute:farm.state().minute,sceneTime:document.querySelector('time')?.textContent,
      wetness:farm.state().life.soilWater,leafWater:farm.state().life.leafWater,penWater:farm.state().life.penWater,
      porch:farm.fixtures().find(f=>f.porch)?.on}))
    if(name==='trough'&&process.argv.includes('--fill')){
      assert.ok(conditions.penWater.open)
      assert.ok(audit.draws.some(d=>d.name.endsWith('/Trough inlet')))
    }
    if(name==='sprays'||name==='oakwood'&&process.argv.includes('--care')){
      const target=name==='sprays'?'pine-sprig':'oak-bark'
      const scan=audit.draws.find(d=>d.albedo?.file?.endsWith('/'+target+'-diff.webp'))
      assert.ok(scan,'Expected a visible '+target+' scan')
      const channels=['albedo','normal','roughness']
      if(name==='sprays')channels.push('ao')
      for(const channel of channels){
        const map=scan[channel]
        assert.deepEqual([map.width,map.height,map.canvas],[8192,8192,false],channel)
      }
    }
    if(report.porchSwitch)assert.equal(conditions.porch,name!=='unlit')
    if(process.argv.includes('--storm'))assert.equal(conditions.sceneTime,'21:35')
    report.frames[name].conditions=conditions
    assert.ok(audit.draws.length)
    await writeFile(out+'/'+name+'.json',JSON.stringify(audit,null,2))
    const maps=[...new Set(audit.draws.filter(d=>d.albedo?.width>=8192).map(d=>d.albedo.file))]
    report.frames[name].high=maps
    console.log(name,audit.draws.length,'draws',audit.lamps.length,'lights',maps)
  }
}
