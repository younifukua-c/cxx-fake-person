import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdir,writeFile} from 'node:fs/promises'
import {original} from './estate-native.mjs'
import {survey} from './ground-input.mjs'
import {doorLocal} from '../src/core/door-space.js'

// Record the isolated game's compositor frames with their own timestamps.
// This runs at the control viewport. Native stills are a separate check.
export async function record(page,out,report){
  const session=await page.context().newCDPSession(page)
  const dir=out+'/motion'
  await mkdir(dir)
  const frames=[]
  session.on('Page.screencastFrame',({data,sessionId,metadata})=>{
    const name=String(frames.length).padStart(5,'0')+'.jpg'
    frames.push({name,t:metadata.timestamp,done:writeFile(dir+'/'+name,Buffer.from(data,'base64'))})
    session.send('Page.screencastFrameAck',{sessionId}).catch(()=>{})
  })
  await session.send('Page.startScreencast',{format:'jpeg',quality:91,everyNthFrame:1})
  return async()=>{
    await session.send('Page.stopScreencast')
    await session.detach()
    await Promise.all(frames.map(f=>f.done))
    const text=frames.map(({name,t},i)=>{
      const dt=(frames[i+1]?.t??t+.04)-t
      return "file '"+name+"'\noption framerate 1000\nduration "+Math.max(.001,dt).toFixed(6)
    }).join('\n')
    await writeFile(dir+'/frames.txt',text)
    execFileSync('ffmpeg',['-loglevel','error','-f','concat','-safe','0','-i','frames.txt',
      '-fps_mode','vfr','-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2','-threads','3','-preset','fast',
      '-pix_fmt','yuv420p','-crf','16','../house.mp4'],{cwd:dir,windowsHide:true})
    report.video={frames:frames.length,seconds:frames.at(-1).t-frames[0].t}
    console.log('Video',report.video)
  }
}

async function capture(page,out,report,zone,x,y,scale,name){
  await page.evaluate(([zone,x,y,k])=>{
    const room=farm.room
    room.homestead()
    room.zoom(k/room.frame().scale,0,0)
    const f=room.frame()[zone]
    room.pan(836-f.x-x*f.scale,470-f.y-y*f.scale)
  },[zone,x,y,scale])
  await page.waitForTimeout(1200)
  await original(page,out,report,name)
}

export async function houseReplay(page,out,report){
  await page.evaluate(async()=>{
    const {setEnvironment}=await import('/src/core/environment-preview.js')
    const s=farm.state()
    setEnvironment(s,'weather','clear')
    setEnvironment(s,'minute',840)
    window.houseFrames=[]
    let wall,posts
    window.traceHouse=(p,scene,people,t)=>{
      wall??=scene.getObjectByName('FarmhouseFront')
      posts??=scene.getObjectByName('Porch uprights')
      houseFrames.push({t,x:p.x,y:p.y,zone:p.zone,front:wall.visible,posts:posts.visible,
        walking:p.walking,others:people.filter(a=>a!==p&&!a.absent).map(a=>[a.id,a.x,a.y,a.visibility])})
    }
  })
  const walk=async(zone,point)=>{
    const xy=await survey(page,zone,point)
    await page.mouse.click(...xy)
    await page.keyboard.press('Home')
    await page.waitForFunction(([zone,[x,y]])=>{
      const p=farm.player()
      return p.zone===zone&&!p.walking&&Math.hypot(p.x-x,p.y-y)<12
    },[zone,point],{timeout:42000})
    console.log('Walked to',zone,point)
  }
  const stop=await record(page,out,report)
  try{
    await walk('yard',process.argv.includes('--east')?[780,550]:[376,548])
    await walk('hall',[808,659])
    await walk('yard',[376,548])
  }finally{
    const rows=await page.evaluate(()=>{delete window.traceHouse;return houseFrames})
    await writeFile(out+'/motion.json',JSON.stringify(rows))
    console.log('Last',rows.at(-1))
    await stop()
    const changes=rows.filter((r,i)=>i&&r.front!==rows[i-1].front)
    report.route={frames:rows.length,toggles:changes.length}
    assert.ok(rows.every(r=>r.front===(r.zone!=='hall')&&(r.front||!r.posts)))
    for(const r of rows.filter(r=>r.zone==='yard')){
      const [u,z]=doorLocal('yard','front',r.x,r.y)
      if(Math.abs(u)<85&&z<204)assert.ok(!r.posts,'Canopy covers the walker')
      assert.ok(Math.hypot(Math.abs(u)-127,z-207)>45,'Walked through the column')
    }
  }
  assert.equal(report.route.toggles,3)
  if(process.argv.includes('--motion-only'))return
  await capture(page,out,report,'hall',1170,642,1.19,'approach')
  await capture(page,out,report,'hall',681,677,2.15,'boards')
  await walk('hall',[808,659])
  await capture(page,out,report,'hall',492,687,2.08,'store')
  await capture(page,out,report,'hall',120,302,1.32,'suite')
}
