import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {mkdir,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {spawn} from 'node:child_process'
import {once} from 'node:events'

// Exercise the actual two renderers. These fixtures do not advance the
// player's save, or pretend that every job can occur in the close-up view.
const out=resolve(process.env.INSPECTION_OUTPUT||'')
for(const path of [out,process.env.TEMP])assert.match(path??'',/^E:[/\\]/i)
const mode=process.argv[2]||'lodge'
const only=process.argv.slice(3)
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
let encoder
try{
  const page=await browser.newPage()
  const faults=[]
  page.on('pageerror',err=>faults.push(err.message))
  page.on('console',msg=>{
    if(/造型资源未能装配|Shader Error|VALIDATE_STATUS/.test(msg.text()))faults.push(msg.text())
  })
  page.on('response',r=>{if(!r.ok()&&r.status()>=400)faults.push(r.url())})
  await page.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/art/interior.webp')
  if(mode==='motion'){
    encoder=spawn('ffmpeg',['-loglevel','error','-y','-f','image2pipe','-framerate','20','-vcodec','mjpeg',
      '-i','pipe:0','-an','-c:v','libx264','-pix_fmt','yuv420p','-crf','16','-threads','2',
      '-movflags','+faststart',out+'/inspection-motion.mp4'],{windowsHide:true,stdio:['pipe','ignore','inherit']})
    await page.exposeFunction('frame',jpeg=>new Promise((resolve,reject)=>
      encoder.stdin.write(Buffer.from(jpeg,'base64'),error=>error?reject(error):resolve())))
  }
  await page.exposeFunction('save',async(name,jpeg)=>{
    assert.match(name,/^[\w-]+$/)
    await writeFile(out+'/'+name+'.jpg',Buffer.from(jpeg.split(',')[1],'base64'))
  })
  const results=await page.evaluate(async({mode,only})=>{
    const {newHousehold}=await import('/src/core/household.js')
    const {actions}=await import('/src/core/actions.js')
    const {stepPhone}=await import('/src/core/phone-actions.js')
    const results=[]
    const make=(width,height)=>{
      const c=document.createElement('canvas');c.width=width;c.height=height
      const ctx=c.getContext('2d')
      ctx.fillStyle='#33424b';ctx.fillRect(0,0,width,height)
      return ctx
    }
    const save=(name,ctx)=>window.save(name,ctx.canvas.toDataURL('image/jpeg',.95))
    function mark(ctx,x,y,text){
      ctx.fillStyle='#131720';ctx.fillRect(x,y,115,21)
      ctx.font='14px sans-serif';ctx.fillStyle='#f7d49e';ctx.fillText(text,x+4,y+16)
    }
    const world=newHousehold(0,true)
    world.tick(.03)
    if(world.all.some(p=>p.traits.length))throw Error('Expected a normal cast')
    if(mode==='lodge'){
      const {cast}=await import('/src/render/cast.js')
      const {height}=await import('/src/core/gait.js')
      const {furnishings}=await import('/src/render/props.js')
      const actors=await cast()
      const jobs=[...Object.keys(actions),'nod','turn','bow','use']
      const ids=world.all.map(p=>p.id)
      const defaults=world.all.map(p=>({seat:p.seat,contact:p.seatContact}))
      const overview=make(4*155,Math.ceil(jobs.length/4)*191)
      const boards=ids.map(()=>make(8*138,Math.ceil(jobs.length/4)*147))
      let time=0
      for(const [index,job] of jobs.entries()){
        if(only.length&&!only.includes(job))continue
        const sheet=make(4*270,ids.length*294),signal=['nod','turn','bow'].includes(job)
        const props=job==='drink'?furnishings(sheet,document.images[0]):null
        const device=job==='phone'||job==='use'
        const sample=['cut','stir','serve','dishes'].includes(job)?'mom':
          ['clean','watch','patrol','warm'].includes(job)?'dad':
          ['drink','wait','phone','use','receive','listen'].includes(job)?'gu':'zhou'
        const duration=device?5.3:signal?1.65:2.4
        const eligible=[]
        for(const [row,p] of world.all.entries()){
          const seated=job==='clean'&&defaults[row].seat
          p.daily=true;p.gait.seat=seated?1:0
          p.seat=seated||null;p.seatContact=seated?defaults[row].contact:null;p.seatTask=null
          p.task=actions[job]?job:'idle';p.gesture=device?job:null
          p.active={duration,started:true};p.signal=null
          p.transfer=null;p.sip=0;p.holding=job==='drink'
          if(p.can(p.task))eligible.push(p.id)
          p.x=135;p.y=627
        }
        for(let frame=0;frame<=20;frame++){
          const u=frame/20,dt=duration/20
          time+=dt
          const col=[2,8,12,18].indexOf(frame)
          for(const p of world.all){
            p.heading=p.gaze=p.target=Math.PI/2+[.06,.82,-1.32,2.94][Math.max(col,0)]
            p.elapsed=time;p.phase=u*duration
            if(signal)p.signal={sign:job,elapsed:p.phase}
            if(job==='drink')p.sip=Math.sin(Math.PI*u)
            if(job==='offer'||job==='receive')p.transfer={
              extend:Math.sin(Math.PI*u),weight:job==='offer'?1-u:u
            }
            if(device)for(let n=0;n<3;n++)stepPhone(p,dt/3)
          }
          actors.frame(world.all,1)
          if(col<0)continue
          for(const [row,p] of world.all.entries()){
            sheet.save();sheet.translate(col*270,row*294)
            sheet.beginPath();sheet.rect(0,0,270,294);sheet.clip()
            sheet.translate(0,262-p.y)
            actors.paint(sheet,p,height(p))
            props?.objects({soup:{owner:p.id},box:{}},world.all,time)
            sheet.translate(0,p.y-262)
            mark(sheet,0,0,(actions[job]?.label||job)+' '+p.id)
            sheet.restore()
            if(col===1||col===2)boards[row].drawImage(sheet.canvas,col*270,row*294,270,294,
              (index%4*2+col-1)*138,Math.floor(index/4)*147,135,147)
          }
          if(col===1){
            const x=index%4*155,y=Math.floor(index/4)*191
            overview.drawImage(sheet.canvas,col*270+16,ids.indexOf(sample)*294+22,238,270,x,y+17,155,174)
            mark(overview,x,y,(actions[job]?.label||job)+' '+sample)
          }
        }
        if(device)for(const p of world.all){p.gesture=null;for(let n=0;n<42;n++)stepPhone(p,.1)}
        await save('job-'+job,sheet)
        results.push({job,pose:actions[job]?.pose||job,eligible,models:ids,angles:4,frames:21})
      }
      if(!only.length){
        await save('overview',overview)
        for(const [row,id] of ids.entries())await save('lodge-'+id,boards[row])
      }
    }else if(mode==='close'||mode==='motion'){
      const {inspectionStage}=await import('/src/render/inspection-stage.js')
      const {belongings}=await import('/src/core/search.js')
      const c=make(864,486).canvas,stage=inspectionStage(c)
      for(const id of ['gu','dad','mom']){
        if(only.length&&!only.includes(id))continue
        const p=world.people[id].person
        const removable=!!belongings(p.profile,'coat')?.remove
        await stage.show(id,false,undefined,{subjectHeight:p.height,height:225,hand:p.phoneHand})
        if(mode==='motion'){
          const frames=180
          for(let i=0;i<frames;i++){
            const time=i/20
            const u=Math.min(1,time/5.4)
            const yaw=2*Math.PI*u+.45
            if(i===0||i===108){
              stage.lens.cut()
              stage.lens.zoom(i===0?.76:.48,836,470)
            }
            stage.lens.rotate((yaw-stage.lens.frame().yaw)/.005,0)
            const bare=removable&&time>=6.91&&time<8.54
            const progress=removable&&time<8.54?Math.max(0,(time-(bare?7.18:5.55))/1.36):0
            stage.paint(p,time,.44*(1+Math.sin(time*13)),bare,progress)
            await window.frame(c.toDataURL('image/jpeg',.94).split(',')[1])
          }
          results.push({id,frames,removable})
          continue
        }
        const shots=[
          ['idle',0,1,0,0],['speech',.55,1,0,.8],['side',1.5,.85,0,.45],['back',Math.PI,.77,0,0],
          ['open',.35,.55,.35,0],['slide',.35,.55,.49,0],['off',.35,.55,.53,0],['finish',.35,.55,.74,0],
          ['shirt',0,.37,0,.1,true],['back',Math.PI,.37,0,0,true],['on',-1.18,.54,.51,0,true],['restored',-.6,.37,0,0]
        ]
        if(!removable)shots.splice(4,8,
          ['right',-1.5,.81,0,0],['profile',-2.5,.81,0,.3],['front',0,.55,0,.2],['reverse',Math.PI,.55,0,0],
          ['front',0,.37,0,0],['back',Math.PI,.37,0,0],['left',1.45,.37,0,0],['right',-1.45,.37,0,0])
        const sheet=make(4*298,3*310)
        for(const [i,[name,yaw,zoom,progress,speech,bare=false]] of shots.entries()){
          stage.lens.cut()
          stage.lens.zoom(zoom/stage.lens.frame().scale,836,470)
          stage.lens.rotate((yaw-stage.lens.frame().yaw)/.005,0)
          stage.paint(p,1+i*.21,speech,bare,progress)
          const x=i%4*298,y=Math.floor(i/4)*310
          sheet.drawImage(c,198,0,468,486,x,y,298,310)
          mark(sheet,x,y,name)
        }
        await save('close-'+id,sheet)
        results.push({id,shots})
      }
    }else throw Error(mode)
    return results
  },{mode,only})
  if(encoder){
    const done=once(encoder,'close')
    encoder.stdin.end()
    assert.equal((await done)[0],0)
  }
  assert.deepEqual(faults,[])
  await writeFile(out+'/'+mode+(only.length?'-subset':'')+'.json',JSON.stringify(results,null,2))
  console.log(mode,results.length,'scenarios')
}finally{
  if(encoder&&!encoder.stdin.writableEnded)encoder.stdin.end()
  await browser.close()
}
