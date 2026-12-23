import {chromium} from 'playwright-core'
import {strict as assert} from 'node:assert'

const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true})
const page=await browser.newPage({viewport:{width:1440,height:810}})
const faults=[]
page.on('pageerror',e=>faults.push(e.message))
page.on('console',m=>{if(m.type()==='error')faults.push(m.text())})
try{
  await page.goto('http://127.0.0.1:'+(process.env.PORT||2050)+'/?figures=olive')
  await page.waitForSelector('body[data-view=title]')
  const samples=await page.evaluate(async()=>{
    const {inspectionStage}=await import('/src/render/inspection-stage.js')
    const {household}=await import('/src/core/household.js')
    const {W,H}=await import('/src/render/lens.js')
    const canvas=document.createElement('canvas')
    canvas.width=836;canvas.height=470
    const stage=inspectionStage(canvas),guest=household(0).people.gu.person
    await stage.show('gu',false)
    const lens=stage.lens,results=[]
    const draw=()=>stage.paint(guest,5.54,0,false,0)
    for(const [region,y] of [['thigh',463],['knee',549],['calf',603],['hem',661],['ankle',694]]){
      lens.cut()
      lens.rotate(-11,6.41)
      lens.zoom(.37,W/2,H/2)
      draw()
      const x=(720-38-(y-460)*.053)*W/1440,v=y*H/810
      const part=stage.hit(x,v)
      const row=[region,part]
      for(const k of [1.27,1.34,1.67,1.48,1.32]){
        lens.zoom(k,x,v);draw();row.push(stage.hit(x,v))
      }
      for(const degrees of [45,45,55,35]){
        lens.rotate(degrees*Math.PI/180/.005,0)
        draw();row.push(stage.hit(x,v))
      }
      results.push(row)
    }
    return results
  })
  console.log(samples.map(([region,...hits])=>[region,...new Set(hits)]))
  for(const [region,...hits] of samples){
    assert.ok(hits.every(hit=>hit===(region==='ankle'?'shoe':'leg')),region+' '+JSON.stringify(hits))
  }
  assert.deepEqual(faults,[])
  console.log('PASS',samples.length,'points on moving rig, wheel and half orbit')
}finally{await browser.close()}
