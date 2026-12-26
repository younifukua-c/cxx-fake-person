import assert from 'node:assert/strict'
import {W,H} from '../src/render/lens.js'
import {survey} from './ground-input.mjs'
import {original} from './estate-native.mjs'

// Approach on foot so side lighting, fog of war and canopy cutaway are
// evaluated in the same way as a player inspecting the orchard.
async function approach(p,target){
  await p.locator('[data-speed="4"]').click()
  const screen=await survey(p,'yard',target)
  await p.mouse.click(...screen)
  await p.waitForFunction(([x,y])=>{
    const a=farm.player()
    return a.zone==='yard'&&!a.walking&&Math.hypot(a.x-x,a.y-y)<5
  },target,{timeout:48000})
  await p.locator('[data-speed="1"]').click()
  await p.mouse.move(12,16)
}

// Normal campaign movement, then hold the simulation while comparing
// materials. The lens and WebGL output follow the native game path.
export async function leafSkin(p,out,report,measure){
  await approach(p,[-561,1055])
  report.player=await p.evaluate(()=>{
    const a=farm.player(),s=farm.state()
    s.day=s.life.plan.day=2
    s.life.season='summer'
    s.weather={id:'clear'}
    s.minute=861
    return [a.x,a.y,a.height]
  })
  await p.waitForTimeout(900)
  report.daily=await measure()
  const around=process.argv.includes('--turns')?[
    ['front',-561,950,3.42,false,Math.PI/2],
    ['profile',-561,950,3.42,false,0],
    ['back',-561,950,3.42,false,-Math.PI/2]
  ]:[]
  for(const [name,x,y,k,wet,heading] of [
    ['daily',-667,819,1.70,false],['portrait',-590,897,5,false],
    ['rain',-590,897,5,true],...around
  ]){
    if(process.env.STUDY_ONLY&&!process.env.STUDY_ONLY.split(',').includes(name))continue
    await p.evaluate(async([x,y,k,w,h,wet,heading])=>{
      const {room}=farm,s=farm.state(),a=farm.player()
      const {soakClothes}=await import('/src/core/clothing-weather.js')
      const {climate}=await import('/src/core/temperature.js')
      s.minute=wet?689:870
      s.weather={id:wet?'flood':'clear'}
      if(heading!=null)a.heading=a.gaze=a.target=heading
      a.clothing={surface:0,lining:0}
      soakClothes(a,wet?24:0,climate(s).intensity,0)
      room.homestead()
      room.zoom(k/room.frame().scale,0,0)
      const f=room.frame().yard
      room.pan(w/2-f.x-x*f.scale,h/2-f.y-y*f.scale)
      window.study=wet?170:145
      window.readFarm=true
    },[x,y,k,W,H,wet,heading])
    await p.waitForFunction(()=>!window.readFarm)
    await original(p,out,report,name)
    assert.ok(Math.abs(report.frames[name].frame.scale-k)<1e-9)
    report.frames[name].clothing=await p.evaluate(()=>farm.player().clothing)
    assert.deepEqual(report.errors,[])
    const {materials,clothing}=report.frames[name]
    for(const key of ['face','garment','orchard']){
      assert.equal(materials[key]?.type,'MeshStandardMaterial',key)
      assert.equal(materials[key].receive,true,key)
    }
    assert.equal(materials.face.wet,clothing.surface)
    assert.deepEqual(materials.garment.normal,[1536,1516])
    assert.equal(materials.orchard.triangles,40)
    if(name==='daily'){
      assert.deepEqual(materials.crown.colour,[2304,1536])
      assert.deepEqual(materials.understory.normal,[1152,768])
    }
  }
}

export async function orchardReview(p,out,report,measure){
  await approach(p,[-561,1055])
  report.player=await p.evaluate(()=>{
    const a=farm.player()
    farm.state().day=farm.state().life.plan.day=2
    farm.day()
    return [a.x,a.y,a.height]
  })
  report.views={}
  const views=[['fuji',-667,819,1.70],['fruit',-701,842,5],['pear',-178,858,1.56]]
  if(process.argv.includes('--varieties')){
    views.push(['bark',-700,962,5],['cherry',-734,1245,1.56],
      ['bartlett',-194,899,4.2],['peach',204,820,1.72],
      ['golden',-146,1246,1.65],['plum',175,1140,1.72])
  }
  for(const [name,x,y,zoom] of views){
    if(name==='cherry')await approach(p,[-560,1525])
    if(name==='bartlett')await approach(p,[-66,1116])
    if(name==='golden')await approach(p,[-8,1493])
    await p.evaluate(([u,v,k,w,h])=>{
      const {room}=farm
      room.homestead()
      room.zoom(k/room.frame().scale,0,0)
      const f=room.frame().yard
      room.pan(w/2-f.x-u*f.scale,h/2-f.y-v*f.scale)
      window.readFarm=true
    },[x,y,zoom,W,H])
    await p.waitForTimeout(650)
    const view=report.views[name]=await p.evaluate(()=>window.farmView)
    assert.ok(Math.abs(view.frame.scale-zoom)<1e-9,name+' camera scale')
    if(name==='fuji')view.perf=await measure()
    console.log(name,view.frame,view.perf??'',view.triangles)
    await p.screenshot({path:out+'/'+name+'-daily.png'})
    if(process.argv.includes('--print-orchard')&&['fuji','fruit','bark','bartlett'].includes(name)){
      const timed=name==='fuji'&&process.argv.includes('--time-orchard')
      await original(p,out,report,name,timed?56:0)
    }
  }
}
