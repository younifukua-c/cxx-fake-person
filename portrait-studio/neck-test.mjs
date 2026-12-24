// Run in a separate browser. Use the real inspection gesture with the studio
// camera, so neither the pose nor hair motion depends on mouse timing.
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {writeFile} from 'node:fs/promises'
import {initial,validate} from './schema.js'

const out=(process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/Studio')+'/'
assert.match(out,/^E:[/\\]/i)
const record=process.argv.includes('--record')
const angle=process.argv.includes('--ear')?'leftJewel':process.argv.includes('--back')?'back':process.argv.includes('--side')?'side':process.argv.includes('--front')?'front':'left'
const long=process.argv.includes('--long')
const file=out+'neck-motion'+(long?'-long':'')+(angle==='left'?'':'-'+angle)
const port=process.env.PINEVEIL_STUDIO_PORT==='2051'?2051:2052
const original=initial()
if(long){
  original.parts.hair='Hair_L_Straight'
  original.values.nape=74
}
if(angle==='leftJewel'){
  Object.assign(original.parts,{gender:'female',beard:'clean',ear_left:'bead',ear_right:'bead'})
  Object.assign(original.values,{earSize:82,earFlare:91,earTip:96,earY:70,earBias:90,earZ:72,earRim:85,lobe:60,side:-62,curl:70,nape:0})
}
const previous=structuredClone(original)
for(const key of ['larynx','larynxWidth','larynxY'])delete previous.values[key]
assert.deepEqual(validate(previous),original)
const browser=await chromium.launch({headless:true,channel:'chrome'})
let encoder
try{
  const page=await browser.newPage()
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(-350))})
  await page.goto('http://127.0.0.1:'+port+'/?thumb')
  if(record){
    encoder=spawn('ffmpeg',['-loglevel','error','-y','-f','image2pipe','-framerate','24','-vcodec','mjpeg',
      '-i','pipe:0','-an','-c:v','libx264','-pix_fmt','yuv420p','-threads','2','-preset','veryfast',
      '-crf','16','-movflags','+faststart',file+'.mp4'],{windowsHide:true,stdio:['pipe','ignore','inherit']})
    await page.exposeFunction('frame',data=>new Promise((resolve,reject)=>
      encoder.stdin.write(Buffer.from(data,'base64'),error=>error?reject(error):resolve())))
  }
  const result=await page.evaluate(async({record,original,angle})=>{
    const {createView}=await import('/studio/view.js')
    const {inspectionGesture}=await import('/src/render/inspection-gesture.js')
    const {Matrix4,Vector3}=await import('/three/three.module.js')
    const canvas=document.createElement('canvas')
    canvas.style.cssText='width:880px;height:760px'
    document.body.replaceChildren(canvas)
    const view=await createView(canvas)
    view.resize()
    await view.apply(original)
    const shirt=angle!=='back'&&angle!=='leftJewel'
    if(shirt)view.coat()
    view.frame('study',true);view.frame(angle,true)
    const {actor}=view,gesture=inspectionGesture(actor),pose=actor.pose
    const {neck,head,face}=actor
    const compile=face.material.onBeforeCompile
    let bind,rest,last,slip=0,peak=0,delta=0,index=0
    const ranges={},ear=new Vector3()
    function sample(key,n){
      const [low,high]=ranges[key]||[n,n]
      ranges[key]=[Math.min(low,n),Math.max(high,n)]
    }
    face.material.onBeforeCompile=shader=>{
      compile(shader)
      bind=shader.uniforms.collarBind.value
    }
    face.material.needsUpdate=true
    actor.pose=(p,t,...args)=>{
      const now=index/24
      pose(p,now,...args)
      gesture(now>=.25&&now<3.28?'phone':null,now,false)
    }
    const stills=[0,12,22,38,66,132]
    const sheet=document.createElement('canvas')
    sheet.width=3*440;sheet.height=2*380
    const ctx=sheet.getContext('2d')
    const video=document.createElement('canvas')
    video.width=880;video.height=760
    const screen=video.getContext('2d')
    const backdrop=screen.createRadialGradient(450,315,12,450,320,614)
    backdrop.addColorStop(0,'#536674');backdrop.addColorStop(1,'#10181e')
    for(index=0;index<138;index++){
      const tile=stills.indexOf(index)
      if(!record&&tile<0)actor.pose({memory:{state:{seconds:0,patience:0}},effect:{fingers:5}},0,0,shirt,0,0)
      else view.draw()
      const e=neck.rotation
      sample('pitch',e.x*180/Math.PI)
      sample('yaw',e.y*180/Math.PI)
      sample('roll',e.z*180/Math.PI)
      sample('earZ',ear.set(0,57,-28).applyMatrix4(head.matrix)
        .applyQuaternion(neck.quaternion).add(neck.position).z)
      if(last)delta=Math.max(delta,last.angleTo(neck.quaternion))
      last=neck.quaternion.clone()
      if(!record&&tile<0)continue
      // A fully bound vertex must retain its transform in chest space,
      // even on frames where the hand gesture runs after the idle pose.
      const base=new Matrix4().multiplyMatrices(neck.matrix,head.matrix).multiply(bind)
      rest??=base.clone()
      slip=Math.max(slip,...base.elements.map((n,i)=>Math.abs(n-rest.elements[i])))
      peak=Math.max(peak,neck.rotation.x)
      screen.fillStyle=backdrop;screen.fillRect(0,0,880,760);screen.drawImage(canvas,0,0)
      if(tile>=0)ctx.drawImage(video,tile%3*440,Math.floor(tile/3)*380,440,380)
      if(record)await window.frame(video.toDataURL('image/jpeg',.96).split(',')[1])
    }
    return {slip,peak,delta,ranges,sheet:sheet.toDataURL('image/jpeg',.96).split(',')[1]}
  },{record,original,angle})
  if(encoder){
    const done=once(encoder,'close')
    encoder.stdin.end()
    assert.equal((await done)[0],0)
  }
  assert.deepEqual(errors,[])
  await writeFile(file+'.jpg',Buffer.from(result.sheet,'base64'))
  console.log('chest space',result.ranges)
  assert.ok(result.slip<1e-5,'neck anchor drift')
  assert.ok(result.ranges.pitch[0]>=0,'chin lifts past neutral on return')
  assert.ok(result.ranges.yaw.every(n=>Math.abs(n)<18),'head turns away from chest')
  assert.ok(result.ranges.earZ[0]>0,'head retreats behind the shoulder line')
  assert.ok(result.peak>.26&&result.peak<.55,'unexpected neck angle')
  assert.ok(result.delta<.105,'discontinuous head turn')
  console.log('PASS legacy, neck anchor and gesture',result.slip,result.peak,result.delta)
}finally{
  if(encoder&&!encoder.stdin.writableEnded)encoder.stdin.end()
  await browser.close()
}
