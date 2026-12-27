import assert from 'node:assert/strict'
import {survey} from './ground-input.mjs'
import {choose,usePlace} from './place-input.mjs'

// Input unlocks after the opening has dissolved. This also works for the
// woodcut renderer, a muted game and a save made after the visitor left.
export function campaignReady(page){
  const timeout=Number(process.env.PINEVEIL_TEST_TIMEOUT||90000)
  return page.locator('body[data-view=room][data-zone] #opening[hidden]').waitFor({state:'attached',timeout})
}

// The left post is solid. A click between the panels can target the
// walkable lane beyond them instead. Use the same pointer route as a player.
export async function walkToGate(page,{run=false}={}){
  await campaignReady(page)
  if(await page.locator('body[data-zone=hall]').count())await usePlace(page,'exit')
  const [x,y]=await survey(page,'yard',[1108,510])
  if(run)await page.mouse.dblclick(x,y)
  else await page.mouse.click(x,y)
  const visitor='body[data-zone=yard][data-family=false] #verbs:visible'
  const menu='#placeMenu:visible [data-do=life-choose-gate]'
  await page.waitForSelector(visitor+','+menu,{timeout:45000})
  if(await page.locator(menu).isVisible())await choose(page,run?'run':'gate')
  await page.waitForSelector(visitor,{timeout:45000})
  // The former patience timer started only after contact, not on arrival
  // at the title. Let the game paint its first complete conversation frame.
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
  assert.doesNotMatch(await page.locator('#hud').innerText(),/\d+:\d{2}/,'Visitor countdown at the gate')
}
