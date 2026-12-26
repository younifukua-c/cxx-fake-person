import assert from 'node:assert/strict'

const button=(page,id)=>page.locator('[data-do="'+id+'"]:visible').first()
export async function selectResident(page,id){
  // A moving resident may be behind a prop's clickable icon at the stove.
  // Use an exposed point on the upper body and verify who received the click.
  const point=await page.waitForFunction(id=>{
    const el=document.querySelector('[data-person='+id+']')
    if(!el||el.hidden)return
    const r=el.getBoundingClientRect(),x=r.x+r.width/2
    for(const t of [.38,.31,.23,.54,.61]){
      const y=r.y+t*r.height
      if(document.elementFromPoint(x,y)?.id==='stage')return [x,y]
    }
  },id)
  await page.mouse.click(...await point.jsonValue())
  await page.locator('#verbs strong').getByText(id==='mom'?'母亲':'父亲').waitFor()
}

export async function presentedPhone(page){
  await button(page,'belongings').click()
  await button(page,'present-phone').click()
  await page.waitForSelector('[data-gesture=phone]')
  assert.equal(await button(page,'ask-screen').count(),0)
  await button(page,'inspect-screen').click()
  await button(page,'ask-screen').waitFor()
  assert.equal(await page.locator('.inspect-print.kit').count(),0)
}

export async function deniedKit(page,part){
  await button(page,'belongings').click()
  await button(page,'inspect-'+part).click()
  await page.waitForSelector('#choices [data-blocked=reach]')
  assert.equal(await page.locator('.inspect-print.kit').count(),0)
  assert.equal(await button(page,'ask-bag').count(),0)
  await page.keyboard.press('Escape')
}

// A half-width drag should turn the actual object over, past its narrow edge.
export async function turnOver(page){
  const kit=page.locator('canvas[data-held]')
  const b=await kit.boundingBox()
  const y=b.y+.52*b.height
  await page.mouse.move(b.x+b.width*.25,y)
  await page.mouse.down()
  await page.mouse.move(b.x+b.width*.75,y,{steps:8})
  await page.mouse.up()
  await page.waitForTimeout(350)
}

export async function openPack(page,shot){
  await button(page,'belongings').click()
  await button(page,'inspect-pack').click()
  await page.waitForSelector('#choices [data-handing]')
  await shot('handoff')
  const canvas=page.locator('canvas.inspect-print.kit[data-ready=true][data-open=false]')
  await canvas.waitFor()
  await shot('zipped')
  const box=await canvas.boundingBox()
  const x=u=>box.x+u*box.width,y=v=>box.y+v*box.height
  await page.mouse.click(x(.5),y(.62))
  assert.equal(await button(page,'take-out').count(),0)
  await page.mouse.move(x(.36),y(.447))
  await page.mouse.down()
  await page.mouse.move(x(.54),y(.435),{steps:5})
  await page.mouse.up()
  const half=Number(await canvas.getAttribute('data-zip'))
  assert.ok(half>.48&&half<.65,'拉链应停在松手位置')
  await page.mouse.click(x(.5),y(.62))
  assert.equal(Number(await canvas.getAttribute('data-zip')),half)
  assert.equal(await button(page,'take-out').count(),0)
  await shot('half-open')
  await page.mouse.move(x(.54),y(.435))
  await page.mouse.down()
  assert.equal(await canvas.count(),1)
  await page.mouse.move(x(.69),y(.435),{steps:5})
  await page.mouse.up()
  await page.waitForSelector('.inspect-print.kit[data-open=true]')
  assert.equal(await button(page,'take-out').count(),0)
  await page.mouse.click(x(.22),y(.68))
  assert.match(await page.locator('#choices').innerText(),/空的/)
  await page.mouse.click(x(.5),y(.61))
  await button(page,'take-out').waitFor()
  assert.equal(await button(page,'ask-bag').count(),0)
  await shot('unzipped')
  const kit=page.locator('canvas.inspect-print.kit')
  const at=await kit.boundingBox()
  const u=at.x+at.width*.51,v=at.y+at.height*.34
  await page.mouse.move(u,v)
  await page.mouse.down()
  await page.mouse.move(u,v-at.height*.07,{steps:3})
  await page.mouse.up()
  assert.equal(await button(page,'ask-bag').count(),0)
  await page.mouse.down()
  await page.mouse.move(u,v-at.height*.26,{steps:7})
  await page.mouse.up()
  await page.waitForSelector('canvas[data-held=patch]')
  assert.match(await page.locator('#choices').innerText(),/旧林场的布章/)
  await shot('extracted')
  const read=()=>kit.evaluate(c=>c.toDataURL())
  const before=await read()
  await kit.press('ArrowRight')
  await shot('turned')
  assert.ok(before!==await read(),'实物应能转动')
  await turnOver(page)
  await shot('patch-back')
  await button(page,'kit').click()
  await page.waitForSelector('.inspect-print.kit[data-open=true]')
  await page.keyboard.press('Escape')
  await button(page,'belongings').waitFor()
}
