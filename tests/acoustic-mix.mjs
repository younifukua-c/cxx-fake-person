// Compare the decoded game effects through the actual low-pass and gain
// nodes, offline. Neither a microphone nor system audio is involved.
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {playURL} from './play-session.mjs'

const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true,args:['--disable-gpu']})
try{
  const page=await browser.newPage()
  await page.goto(playURL+'/symbiosis.svg')
  const samples=await page.evaluate(async()=>{
    const {householdAudio}=await import('/src/household-audio.js')
    const {roomTransmission}=await import('/src/core/room-acoustics.js')
    const {mainPassage}=await import('/src/core/bedroom-passages.js')
    const {walkY}=await import('/src/core/walk-plane.js')
    const {bellPost}=await import('/src/core/property-line.js')
    const {atEar}=await import('/src/core/hearing.js')
    const {soundOpacity}=await import('/src/ui/hearing.js')
    const hall=([x,y])=>({x,y:walkY(x,y,'hall'),zone:'hall'})
    const ear=hall(mainPassage.point(0,-155)),source=hall(mainPassage.point(0,155))
    const crossing=hall(mainPassage.point(0,0))
    const bell={zone:'yard',x:bellPost[0],y:bellPost[1]}
    async function measure(type,listener,point,people=[]){
      const path=roomTransmission(listener,point,{},people)
      const signal=atEar(listener,point,type,.5,path)
      if(!signal)return {rms:0}
      signal.key={}
      if(type==='steps')Object.assign(signal,{foot:0,pressure:.5,age:0})
      const ctx=new OfflineAudioContext(2,48000*4,48000)
      const create=ctx.createBufferSource.bind(ctx)
      let started=false
      ctx.createBufferSource=()=>{started=true;return create()}
      const bus=householdAudio(ctx,ctx.destination)
      for(let i=0;!started&&i<300;i++){
        bus.update([signal])
        if(!started)await new Promise(resolve=>setTimeout(resolve,25))
      }
      if(!started)throw Error('Undecoded sound '+type)
      const audio=await ctx.startRendering()
      let energy=0,detail=0
      for(let channel=0;channel<2;channel++){
        const data=audio.getChannelData(channel)
        for(let i=1;i<data.length;i++){
          energy+=data[i]**2
          detail+=(data[i]-data[i-1])**2
        }
      }
      return {rms:Math.sqrt(energy/(2*audio.length)),brightness:Math.sqrt(detail/energy),
        opacity:type==='bell'?0:soundOpacity(signal.level)}
    }
    const results={}
    for(const type of ['steps','cut']){
      results[type]=[await measure(type,ear,source,[crossing]),await measure(type,ear,source)]
    }
    results.bell=[]
    for(const p of [bell,{...bell,x:bell.x+750},hall([1020,674]),hall([-230,365]),{...bell,x:bell.x+8500}]){
      results.bell.push(await measure('bell',p,bell))
    }
    return results
  })
  console.log(JSON.stringify(samples))
  for(const type of ['steps','cut']){
    const [open,closed]=samples[type]
    for(const key of ['rms','brightness','opacity'])assert.ok(open[key]>closed[key]&&closed[key]>0,type+' '+key)
  }
  const levels=samples.bell.map(a=>a.rms)
  assert.ok(levels.slice(1).every((v,i)=>v<levels[i]))
  assert.equal(levels.at(-1),0)
}finally{await browser.close()}
