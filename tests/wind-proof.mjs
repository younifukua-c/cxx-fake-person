import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {survey} from './ground-input.mjs'

// Weather fixtures only. Leave the actual campaign, foliage shaders, rain
// recipients, draw order, season sampler and camera projection in control.
async function conditions(p,day,minute,season,id,seed=0){
  await p.evaluate(([day,minute,season,id,seed])=>{
    const s=farm.state()
    s.day=s.life.plan.day=day
    s.minute=minute
    s.life.season=season
    s.weather={...s.weather,id}
    s.seed=seed
    s.cases=[]
    delete s.life.canopy
    window.sky=null
  },[day,minute,season,id,seed])
  await p.waitForFunction(()=>!!window.sky)
  return p.evaluate(()=>window.sky)
}

async function record(p,out,name,duration){
  const video=await p.evaluate(async duration=>{
    const stream=document.querySelector('#stage').captureStream(30)
    const recording=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:8500000})
    const chunks=[]
    recording.ondataavailable=e=>chunks.push(e.data)
    const end=new Promise(resolve=>recording.onstop=resolve)
    recording.start()
    await new Promise(resolve=>setTimeout(resolve,duration))
    recording.stop()
    await end
    for(const track of stream.getTracks())track.stop()
    const reader=new FileReader()
    const result=new Promise(resolve=>reader.onload=()=>resolve(reader.result))
    reader.readAsDataURL(new Blob(chunks,{type:recording.mimeType}))
    return result
  },duration)
  await writeFile(out+'/'+name+'.webm',Buffer.from(video.split(',')[1],'base64'))
}

export async function windProof(p,out,report,shot,measure){
  assert.deepEqual(report.errors,[])
  const software=process.argv.includes('--software')
  const target=[-561,1055]
  if(!software){
    await p.locator('[data-speed="4"]').click()
    await p.mouse.click(...await survey(p,'yard',target))
    await p.waitForFunction(([x,y])=>{
      const a=farm.player()
      return a.zone==='yard'&&!a.walking&&Math.hypot(a.x-x,a.y-y)<5
    },target,{timeout:60000})
    await p.locator('[data-speed="1"]').click()
    await p.mouse.move(12,16)
  }
  const rows=[['still',2,540,'summer','clear'],['shower',2,540,'summer','flood'],
    ['storm',2,689,'summer','flood'],['autumn',6,773,'autumn','flood'],['bare',4,870,'winter','clear']]
  const sky=report.conditions={}
  for(const [name,...setup] of rows){
    sky[name]=await conditions(p,...setup)
    await shot(name,-667,819,1.70)
    assert.deepEqual(report.errors,[])
    if(!software&&name==='autumn'&&process.argv.includes('--record'))await record(p,out,name,6500)
    if(!software&&name==='shower'&&process.argv.includes('--record'))await record(p,out,name,3200)
    if(!software&&name==='storm')report.timing=await measure()
  }
  assert.equal(sky.still.wind,0)
  assert.equal(sky.still.rain,0)
  assert.equal(sky.shower.wind,0)
  assert.ok(sky.shower.rain>.5)
  assert.ok(sky.storm.wind>.8&&sky.storm.rain>.8)
  assert.ok(sky.autumn.yellow>.7&&sky.autumn.loss>.4)
  assert.equal(sky.bare.loss,1)
  console.log(report.timing,report.frames.still.adapter)
}
