import assert from 'node:assert/strict'
import {shelfFoot} from '../src/render/cup-positions.js'
import {cupSource} from '../src/core/cup-sources.js'
import {depth} from '../src/core/country-space.js'
import {groundPixel,survey} from './ground-input.mjs'

export function waitCup(page,slot,where,ml){
  return page.waitForFunction(([i,where,ml])=>{
    const c=JSON.parse(localStorage.getItem('pineveil.v1.auto')).estate.life.drinking.cups[i]
    return c.place===where&&c.ml===ml
  },[slot,where,ml])
}

async function focus(page,point){
  const xy=await survey(page,'hall',point)
  await page.mouse.move(...xy)
  await page.mouse.wheel(0,-480)
  await page.waitForTimeout(480)
  return groundPixel(page,'hall',point)
}

async function bubble(page,at,key){
  const xy=await focus(page,at)
  await page.mouse.move(1,1)
  await page.waitForTimeout(350)
  await page.mouse.move(...xy)
  const button=page.locator('#actionBubbles [data-action="'+key+'"]')
  await button.waitFor({state:'visible',timeout:7600})
  assert.equal((await button.innerText()).trim(),'')
  assert.equal(await button.locator('svg').count(),1)
  assert.ok(await button.getAttribute('aria-label'))
  return {button,xy}
}

export async function takeCup(page,i=0,direct=false){
  const [x,y]=shelfFoot(i)
  const hit=await bubble(page,[x,y-6],'cup-take-cup'+(i+1))
  if(direct)await page.mouse.click(...hit.xy)
  else await hit.button.click()
  await waitCup(page,i,'hand',0)
}

export async function tapCup(page,i=0,wash=false){
  const {point:[x,y],height}=cupSource('basin')
  const hit=await bubble(page,[x,y-height*Math.sqrt(1-depth*depth)-14],wash?'cup-wash':'cup-fill-basin')
  await hit.button.click()
  await waitCup(page,i,wash?'kitchen':'hand',wash?0:300)
}

export async function putCup(page,i,at,ml){
  const point=await focus(page,at)
  await page.mouse.click(...point,{button:'right'})
  await page.locator('#fieldIntent [data-intent=dropHeld]').click()
  await waitCup(page,i,'floor',ml)
  return page.evaluate(i=>JSON.parse(localStorage.getItem('pineveil.v1.auto')).estate.life.drinking.cups[i],i)
}

export async function pickCup(page,i,c){
  const hit=await bubble(page,[c.x,c.y-6],'cup-pick-cup'+(i+1))
  await hit.button.click()
  await waitCup(page,i,'hand',c.ml)
}
