import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {spawn} from 'node:child_process'
import {once} from 'node:events'

const out=process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/Studio/inspection'
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
const record=process.argv.includes('--record')
const six=process.argv.includes('--six')
const reversed=process.argv.includes('--reversed')
const touch=process.argv.includes('--touch')
const working=process.argv.includes('--working')
const right=process.argv.includes('--right')
const label=(touch?'touch-':'')+(working?'album-':'')+(right?'right-':'')+(reversed?'reversed':six?'six':'pinch')
const follow=process.argv.includes('--follow')
const version=process.argv.includes('--baseline')?'before':follow?'follow-v22':'v22'
const detail=record&&process.argv.includes('--detail')
let encoder
try{
  const page=await browser.newPage({viewport:{width:1152,height:648}})
  const faults=[]
  page.on('pageerror',e=>faults.push(e.message))
  page.on('console',m=>{if(['warning','error'].includes(m.type())&&/造型资源|THREE.WebGLProgram/.test(m.text()))faults.push(m.text())})
  await page.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/')
  if(record){
    encoder=spawn('ffmpeg',['-loglevel','error','-y','-f','image2pipe','-framerate','24','-vcodec','mjpeg',
      '-i','pipe:0','-an','-c:v','libx264','-pix_fmt','yuv420p','-threads','2','-preset','veryfast',
      '-crf','17','-movflags','+faststart',out+'/handset-'+(detail?'detail-':'')+label+'-'+version+'.mp4'],{windowsHide:true,stdio:['pipe','ignore','inherit']})
    await page.exposeFunction('sendFrame',data=>new Promise((resolve,reject)=>
      encoder.stdin.write(Buffer.from(data,'base64'),err=>err?reject(err):resolve())))
  }
  const result=await page.evaluate(async({fast,record,drawCheck,six,detail,reversed,touch,working,right,follow})=>{
    const {inspectionStage}=await import('/src/render/inspection-stage.js')
    const {household}=await import('/src/core/household.js')
    const {stepPhone,phoneOffer}=await import('/src/core/phone-actions.js')
    const canvas=document.createElement('canvas')
    canvas.width=1152;canvas.height=648
    const stage=inspectionStage(canvas),p=household(reversed?15:six?11:1).people.gu.person
    if(p.effect.fingers!==(six?6:5))throw Error('Unexpected hand sample')
    if(p.effect.swappedHands!==reversed)throw Error('Unexpected wrist')
    const viewer={height:225,subjectHeight:p.height,hand:right?'right':'left'}
    let previous=0
    const paint=()=>{
      if(t<previous){p.gesture=null;for(let i=0;i<32;i++)stepPhone(p,.12)}
      stepPhone(p,Math.max(0,t-previous))
      previous=t
      stage.paint(p,t,.12,false,0,working?'album':undefined)
    }
    const snapshot=()=>canvas.toDataURL('image/jpeg',.95)
    const montage=document.createElement('canvas'),ctx=montage.getContext('2d')
    const times=[0,.5,.7,.9,1.2,1.6,2,2.6,3.2,4.4,5.4,6.2,8.3]
    const w=216,h=255
    montage.width=w*times.length;montage.height=h*3
    let t=0
    const draw=dt=>{
      const progress=Math.max(0,Math.min(1,(5.8-dt)))
      p.gesture=dt>.01&&progress?'phone':null
      paint()
    }
    const details=[]
    if(drawCheck){
      await stage.show('gu',false,undefined,viewer)
      stage.lens.cut()
      stage.lens.rotate(120,0)
      stage.paint(p,t,0,false,0)
      stage.lens.zoom(1.53,925,850)
      stage.lens.pan(-40,-245)
      for(let i=0;i<=25;i++){
        t=i/20
        draw(t)
        if([6,9,12,15,17,18,19,20,22,24].includes(i))details.push(snapshot())
      }
      return {details}
    }
    if(touch){
      for(const yaw of (record?[-1.51]:[-1.51,-1.33])){
        await stage.show('gu',false,undefined,viewer)
        stage.lens.cut()
        stage.lens.rotate(((right?-yaw:yaw)-.055)/.005,0)
        for(let i=0;i<=102;i++){
          t=i/24
          draw(t)
          if(i===43){
            if(working)await new Promise(resolve=>requestAnimationFrame(resolve))
            stage.lens.zoom(4.8,right?482:1190,500)
            stage.lens.pan(right?365:-365,-22)
          }
          if([52,62,74,81,87,93].includes(i))details.push(snapshot())
          if(record&&i>=44)await window.sendFrame(snapshot().split(',')[1])
        }
        if(record)break
      }
      return {details}
    }
    if(follow&&record){
      await stage.show('gu',false,undefined,viewer)
      stage.lens.cut()
      const step=phoneOffer()
      const smooth=x=>.5-.5*Math.cos(Math.PI*Math.max(0,Math.min(x,1)))
      let last=0,asked=false,stowed=false
      p.gesture='phone'
      for(let i=-132;i<408;i++){
        t=(i+132)/24
        const s=i/24
        // A small shift either way, a glance back, then leave the viewing arc.
        const yaw=-.62*smooth(s-.3)+1.28*smooth((s-1.9)/1.6)-.66*smooth(s-4)
          +2.3*smooth(s-5)-2.3*smooth(s-6.2)+2.3*smooth(s-7.9)-1.85*smooth(s-14.6)
        stage.lens.rotate((yaw-last)/.005,0)
        last=yaw
        paint()
        const event=step(1/24,stage.phoneView())
        if(event&&s<8)throw Error('early reaction to a passing glance')
        if(event==='offer')asked=true
        if(event==='withdraw'){p.gesture=null;stowed=true}
        if(i>=0)await window.sendFrame(snapshot().split(',')[1])
      }
      if(!asked||!stowed||p.phonePose)throw Error('failed to ask, then put away')
      return {details}
    }
    if(record&&!detail){
      await stage.show('gu',false,undefined,viewer)
      stage.lens.zoom(.94,836,470)
      const smooth=v=>.5-.5*Math.cos(Math.PI*Math.max(0,Math.min(v,1)))
      let last=0
      for(let i=0;i<263;i++){
        t=i/24
        p.gesture=t>.25&&t<7.72?'phone':null
        const yaw=working
          ? .2+(right?1:-1)*(1.19*(1-smooth((t-4.16)/1.37))-.51*(smooth((t-5.93)/1.34)-smooth((t-7.28)/1.42)))
          : 1.45*(smooth((t-5.3)/1.5)-smooth((t-6.84)/1.55))
        stage.lens.rotate((yaw-last)/.005,0)
        last=yaw
        paint()
        await window.sendFrame(snapshot().split(',')[1])
      }
      return {details}
    }
    for(const [nearby,hand] of fast?[[false,'left']]:[[false,'left'],[true,'left'],[false,'right']]){
      await stage.show('gu',false,nearby?'gu-barn':undefined,{...viewer,hand})
      const lens=stage.lens
      for(let i=0;i<=50;i++){
        t+=.11
        draw(i*.11)
      }
      details.push(canvas.toDataURL('image/jpeg',.95))
      let left=1672,right=0,top=941,bottom=0
      for(let y=310;y<780;y+=38)for(let x=hand==='left'?800:400;x<(hand==='left'?1350:850);x+=40){
        if(stage.hit(x,y)!=='phone')continue
        left=Math.min(x,left);right=Math.max(x,right);top=Math.min(y,top);bottom=Math.max(y,bottom)
      }
      if(right<=left)throw Error('Screen not visible')
      const direction=(hand==='left'?1:-1)*(reversed?-1:1)
      lens.zoom(detail?3.85:reversed?4.5:3,(left+right)/2,(top+bottom)/2)
      if(detail){
        lens.pan(-68,-32)
        let last=0
        for(let i=0;i<144;i++){
          const angle=-83+544*(.5-.5*Math.cos(Math.PI*Math.max(0,Math.min(1,(i-16)/111))))
          lens.rotate((angle-last)*direction,0)
          last=angle
          t+=1/24
          draw(2.8)
          await window.sendFrame(snapshot().split(',')[1])
        }
        return {details:[]}
      }
      for(const [x,y] of [[0,0],[-206,60],[524,-51],[105,0],[235,0]]){
        lens.rotate(x*direction,y);draw(2.8)
        details.push(canvas.toDataURL('image/jpeg',.95))
      }
    }
    if(fast)return {details}
    await stage.show('gu',false)
    for(const [j,yaw] of [-.18,1.3,-1.5].entries()){
      stage.lens.cut()
      stage.lens.rotate((yaw-.055)/.005,0)
      stage.lens.zoom(.57,836,470)
      for(let n=0;n<=84;n++){
        const dt=n/10
        t+=.1
        draw(dt)
        const i=times.indexOf(dt)
        if(i!==-1)ctx.drawImage(canvas,326-(j===1?112:j===2?-112:0),0,536,634,i*w,j*h,w,h)
      }
    }
    return {details,montage:montage.toDataURL('image/jpeg',.93)}
  },{fast:!!process.env.GRIP_ONLY,record,drawCheck:process.argv.includes('--pocket'),six,detail,reversed,touch,working,right,follow})
  if(record){
    encoder.stdin.end()
    assert.equal((await once(encoder,'close'))[0],0)
  }
  for(const [i,frame] of result.details.entries())await writeFile(out+'/'+(process.argv.includes('--pocket')?'reach':label)+'-'+version+'-'+i+'.jpg',Buffer.from(frame.split(',')[1],'base64'))
  if(result.montage)await writeFile(out+'/'+label+'-movement-'+version+'.jpg',Buffer.from(result.montage.split(',')[1],'base64'))
  assert.deepEqual(faults,[])
  console.log('PASS',record?(touch?59:follow?408:detail?144:263)+' sampled WebGL frames':result.details.length+' device views')
}finally{encoder?.stdin.end();await browser.close()}
