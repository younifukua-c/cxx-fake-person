import {chromium} from 'playwright-core'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

const output=process.env.INSPECTION_OUTPUT||'E:/temp/Pineveil/Interior'
await mkdir(output,{recursive:true})
const browser=await chromium.launch({headless:true,channel:process.env.CHROME_CHANNEL||'chrome'})
try{
  const page=await browser.newPage({viewport:{width:1672,height:941}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  const url='http://127.0.0.1:'+(process.env.PORT||2050)+'/interior-check'
  await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<style>body{margin:0}</style><canvas width="1672" height="941"></canvas>'}))
  await page.goto(url)
  const result=await page.evaluate(async()=>{
    const {interiorPass}=await import('/src/render/interior-pass.js')
    const {furnishings}=await import('/src/render/props.js')
    const {furniture,place}=await import('/src/core/furniture.js')
    const definitions=await (await fetch('/src/stories/furniture.json')).json()
    const art=new Image()
    art.src='/art/interior-shell.png';await art.decode()
    const layout={...furniture},models=interiorPass(layout)
    const c=document.querySelector('canvas').getContext('2d',{willReadFrequently:true})
    const layer=furnishings(c,art,false,models)
    const box={lid:0,taken:false,phase:0}
    const read=(x,y,w,h)=>c.getImageData(x,y,w,h).data
    const diff=(a,b)=>a.reduce((s,n,i)=>s+(Math.abs(n-b[i])>9),0)
    function draw(served=true){
      layer.room(box,{pot:.7,served,table:.6},[],1)
    }
    function mask(x,y,dx,dy){
      c.save()
      models.clip(c,{x:x+dx,y:y+dy})
      c.fillStyle='#ff00ff';c.fillRect(x-12,y-6,24,12)
      c.restore()
      return read(x-12,y-6,24,12)
    }
    const region=()=>read(698,211,272,198)
    const meal=()=>read(861,268,43,32)
    // Sample only the interior of each piece so shadows of neighbouring
    // furniture do not count as residual furniture.
    const panels=()=>[[1135,520,125,91],[587,551,166,63],[513,420,81,81],[618,491,65,36]]
      .map(rect=>read(...rect))
    c.drawImage(layer.floor,0,0)
    const floor=region(),bare=panels()
    draw(false)
    const empty=meal()
    draw()
    const set=region(),bowl=meal(),placed=panels()
    // Move the complete layout out of frame, including every chair and lamp.
    // Verify the old footprints now match the undecorated plate exactly.
    for(const [id,item] of Object.entries(definitions))layout[id]=place(item,[2500,item.origin[1]])
    draw()
    const vacant=diff(floor,region()),residue=panels().map((area,i)=>diff(area,bare[i]))
    const furnished=placed.map((area,i)=>diff(area,bare[i]))
    Object.assign(layout,furniture)
    draw()
    const hidden=mask(843,302,0,38)
    draw()
    const front=mask(843,302,0,146)
    draw()
    const lid=read(300,646,128,102)
    box.lid=.82;draw()
    const opened=diff(lid,read(300,646,128,102))
    box.lid=0
    window.preview=(shift=false)=>{
      const [x,y]=definitions.dining.origin
      layout.dining=shift?place(definitions.dining,[x+95,y-48]):furniture.dining
      draw()
    }
    window.detail=(x,y,scale)=>{
      c.canvas.width=1250;c.canvas.height=810
      c.scale(scale,scale);c.translate(-x,-y)
      draw()
    }
    window.preview(true)
    const newBowl=read(956,220,43,32)
    draw(false)
    const moved=diff(newBowl,read(956,220,43,32))
    draw()
    const movedHidden=mask(938,254,0,38)
    window.preview()
    const restored=diff(set,region())
    return {visible:diff(set,floor),served:diff(empty,bowl),opened,moved,vacant,restored,residue,furnished,
      occlusion:diff(front,hidden),maskDelta:diff(hidden,movedHidden)}
  })
  console.log(result)
  for(const key of ['normal','moved']){
    await page.evaluate(shift=>window.preview(shift),key==='moved')
    await page.screenshot({path:output+'/room-'+key+'.jpg',quality:97})
  }
  for(const [key,x,y,scale] of [['kitchen',603,104,2.55],['desk',986,387,3],['lounge',379,349,2.46]]){
    await page.evaluate(params=>{window.preview();window.detail(...params)},[x,y,scale])
    await page.locator('canvas').screenshot({path:output+'/detail-'+key+'.jpg',quality:97})
  }
  assert.deepEqual(errors,[])
  assert.ok(result.visible>3000&&result.served>300&&result.opened>2000)
  assert.ok(result.moved>300&&result.vacant===0&&result.restored===0)
  assert.ok(result.residue.every(count=>count===0)&&result.furnished.every(count=>count>500))
  assert.ok(result.occlusion>250&&result.maskDelta<30)
  console.log('PASS projected surfaces, lid articulation, serving, moved dining group, clear floor, local occlusion and restoration')
  if(process.argv.includes('--handoff')){
    await page.goto(new URL('/?seed=0',url).href)
    await page.waitForSelector('body[data-view=room]')
    const stock=()=>page.locator('#food').innerText().then(s=>Number(s.trim()))
    const before=await stock()
    await page.locator('[data-item="kitchen"]').click()
    await page.locator('[data-do="soup"]:visible').first().click()
    await page.mouse.move(713,92)
    await page.mouse.wheel(0,-520)
    await page.mouse.move(1532,737)
    await page.waitForTimeout(2600)
    await page.screenshot({path:output+'/pickup.jpg',quality:97})
    await page.waitForTimeout(1000)
    await page.screenshot({path:output+'/handoff.jpg',quality:97})
    await page.mouse.wheel(0,720)
    await page.getByText('他低头喝了一口，捧住碗暖手。',{exact:false}).first().waitFor({timeout:60000})
    await page.screenshot({path:output+'/served.jpg',quality:97})
    assert.equal(await stock(),before-1)
    assert.deepEqual(errors,[])
    console.log('PASS real kitchen pickup, transfer to guest, one portion used')
  }
}finally{await browser.close()}
