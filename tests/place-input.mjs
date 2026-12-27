import {sites} from '../src/core/grounds.js'
import {bedroomItems} from '../src/core/bedroom-layout.js'
import {barnStops} from '../src/core/barn-space.js'
import {bathFixtures} from '../src/core/wash-layout.js'
import {feedSpots} from '../src/core/livestock.js'
import {survey} from './ground-input.mjs'
import {feet} from '../src/core/walk-plane.js'
import {television} from '../src/core/estate-layout.js'
import {W,H} from '../src/render/lens.js'

// Real clicks on the property. If there is no mark yet, click
// the object itself and wait for the player to reach it before choosing.
const art={
  ownBed:bedroomItems.ownBed.icon.slice(2),
  kitchen:[715,216],map:[812,324],tv:[629,352],radio:[1342,513],drawer:[1000,402],phone:[1262,544],store:[356,734],
  indoor:sites.indoor.iconAt,home:[1400,780],
  ...Object.fromEntries(Object.entries(bathFixtures).map(([id,item])=>[id,item.icon.slice(2)])),
  garden:[1160,1198],well:[1705,619],gate:[2290,902]
}
export async function farmPoint(p,id){
  return survey(p,'yard',sites[id].iconAt)
}
export async function clickArt(p,id){
  if(id==='exit')return p.mouse.click(...await survey(p,'yard',[488,443]))
  if(id==='barn')return p.mouse.click(...await survey(p,'yard',barnStops.entry.at))
  if(id==='pen'||id==='shed')return p.mouse.click(...await farmPoint(p,id))
  await p.mouse.click(...await survey(p,'hall',art[id]))
}
const stations={...barnStops,manger:feedSpots.hay,scatter:feedSpots.grain,eggs:feedSpots.eggs}
const insideMarks=['straw','grain','wood','fieldaxe','patrol'].map(id=>'#places [data-do=life-farm-'+id+']:visible')
export async function enterBarn(p){
  await clickArt(p,'barn')
  // Fixture marks become available only when the player crosses the threshold.
  await p.waitForSelector(insideMarks.join(','),{timeout:45000})
}
export async function useFarm(p,id){
  const mark=p.locator('#places [data-do="life-farm-'+id+'"]')
  if(await mark.isVisible())return mark.click()
  const xy=await survey(p,'yard',stations[id].iconAt)
  if(await mark.isVisible())return mark.click()
  await p.mouse.click(...xy)
}
// Closed pocket doors hide the shared bathroom fixtures. Click the exposed
// brass pull first, then use the actual fixture once the opening clears.
async function enterWashroom(p,mark){
  if(await p.locator('body[data-zone=yard]').count())await usePlace(p,'home')
  const point=await survey(p,'hall',[1260,401])
  if(await mark.isVisible())return
  await p.mouse.move(...point)
  const open=p.locator('#actionBubbles [data-action=openDoor]')
  await open.waitFor()
  await p.mouse.click(...point)
  await mark.waitFor({state:'visible',timeout:45000})
}
export async function openPlace(p,id){
  const mark=p.locator('#places [data-item="'+id+'"],#places [data-site="'+id+'"]')
  // Closing a morning report recentres the camera. Don't use a bedside
  // marker from yesterday's last frame if the new view no longer shows it.
  await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
  if(id==='indoor'&&!await mark.isVisible())await enterWashroom(p,mark)
  if(await mark.isVisible())await mark.click()
  else await clickArt(p,id)
  await p.waitForSelector('#placeMenu:visible')
  await p.waitForSelector('#places [aria-expanded=true]:is([data-site="'+id+'"],[data-item="'+id+'"])')
}
export const choose=(p,id='use')=>p.locator('#placeMenu [data-do="life-choose-'+id+'"]').click()
export const group=(p,id='chores')=>p.locator('#placeMenu [data-do="life-group-'+id+'"]').click()
export async function usePlace(p,id,action='use'){
  if(id==='exit'||id==='home'){
    await clickArt(p,id)
    await p.waitForSelector(id==='exit'?'body[data-zone=yard]':'body[data-zone=hall]',{timeout:45000})
    return
  }
  await openPlace(p,id)
  await choose(p,action)
}
// A distant marker can appear for one frame as the keeper looks past the
// kitchen, then disappear on the next turn. Measure the actual foot position
// against a fixed prop so camera panning cannot be mistaken for arrival.
function nearBed([x,y,u,v,width,height]){
  const keeper=document.querySelector('#residents [data-person=zhou]').style
  const tv=document.querySelector('#props [data-appliance=tv]').style
  const scale=Number(tv.getPropertyValue('--size'))
  const dx=(parseFloat(keeper.left)-parseFloat(tv.left))*width/100/scale+u-x
  const dy=(parseFloat(keeper.top)-parseFloat(tv.top))*height/100/scale+v-y
  return Math.hypot(dx,dy)<110
}
export async function bedside(p,action='plan'){
  if(await p.locator('body[data-zone=yard]').count())await usePlace(p,'home')
  // Morning can put the keeper back by reception. Walk into the bedroom
  // before selecting the bed when the near wall obscures the mattress.
  await p.locator('#folio').waitFor({state:'hidden'})
  const bed=p.locator('#places [data-item=ownBed]')
  await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
  // After a night shift the keeper may have to catch their breath and
  // stand up. The game ignores ground clicks until both phases finish.
  const resting=p.locator('.winded:is([data-state=recover],[data-state=rising])')
  if(await resting.isVisible()){
    console.log('Waiting for the keeper to stand after the night shift')
    await resting.waitFor({state:'hidden',timeout:90000})
  }
  const [x,y]=bedroomItems.ownBed.at
  const target=[x,feet({x,y,zone:'hall'}),...television.screen,W,H]
  if(!await p.evaluate(nearBed,target)){
    await p.mouse.click(...await survey(p,'hall',bedroomItems.ownBed.at))
    await p.waitForFunction(nearBed,target)
  }
  if(!await bed.isVisible())await survey(p,'hall',art.ownBed)
  await bed.click()
  await p.waitForSelector('#places [data-item=ownBed][aria-expanded=true]')
  await choose(p,action)
  const page=action==='plan'?'night':'jobs'
  await p.waitForSelector('#folio[data-page='+page+']:visible',{timeout:45000})
}
export async function waitWash(p){
  await p.waitForSelector('.washProgress')
  await p.waitForSelector('.washProgress',{state:'hidden'})
}
// The table can be occupied. Turn to its mark rather than clicking through
// someone eating there. A server may still be stepping away from the rack.
export async function joinTable(p){
  const mark=p.locator('#places .mealReady')
  const [x,y]=await survey(p,'hall',[810,435])
  await p.keyboard.down('Shift')
  try{
    for(let i=0;i<16&&!await mark.isVisible();i++){
      await p.mouse.move(x+i%2*4,y)
      await p.waitForTimeout(330)
    }
  }finally{await p.keyboard.up('Shift')}
  await mark.click({timeout:2800})
  await choose(p,'eat')
}
