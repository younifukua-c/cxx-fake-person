// Real clicks on the unzoomed property. If there is no mark yet, click
// the object itself and wait for the player to reach it before choosing.
const art={
  kitchen:[715,216],map:[812,324],tv:[629,352],radio:[1342,513],drawer:[1000,402],phone:[1262,544],store:[356,734],
  indoor:[1232,354],exit:[1515,724],home:[1515,724],shed:[1139,884],
  garden:[1160,1198],well:[1705,619],barn:[1958,581],pen:[2388,658],gate:[2290,902]
}
export async function clickArt(p,id){
  await p.keyboard.press('Home')
  await p.waitForTimeout(220)
  const box=await p.locator('#stage').boundingBox()
  const [x,y]=art[id]
  await p.mouse.click(box.x+box.width*x/2696,box.y+box.height*y/1517)
}
export async function openPlace(p,id){
  const mark=p.locator('#places [data-item="'+id+'"],#places [data-site="'+id+'"]')
  if(await mark.isVisible())await mark.click()
  else await clickArt(p,id)
  await p.waitForSelector('#placeMenu:visible')
  await p.waitForSelector('#places [aria-expanded=true]:is([data-site="'+id+'"],[data-item="'+id+'"])')
}
export const choose=(p,id='use')=>p.locator('#placeMenu [data-do="life-choose-'+id+'"]').click()
export const group=(p,id='chores')=>p.locator('#placeMenu [data-do="life-group-'+id+'"]').click()
export async function usePlace(p,id,action='use'){
  await openPlace(p,id)
  await choose(p,action)
}
export async function waitWash(p){
  await p.waitForSelector('.washProgress')
  await p.waitForSelector('.washProgress',{state:'hidden'})
}
// The table can be occupied. Turn to its mark rather than clicking through
// someone eating there. A server may still be stepping away from the rack.
export async function joinTable(p){
  const stage=await p.locator('#stage').boundingBox()
  const mark=p.locator('#places .mealReady')
  await p.keyboard.press('Home')
  await p.keyboard.down('Shift')
  try{
    for(let i=0;i<16&&!await mark.isVisible();i++){
      await p.mouse.move(stage.x+stage.width*(810+i%2*4)/2696,stage.y+stage.height*435/1517)
      await p.waitForTimeout(330)
    }
  }finally{await p.keyboard.up('Shift')}
  await mark.click({timeout:2800})
  await choose(p,'eat')
}
