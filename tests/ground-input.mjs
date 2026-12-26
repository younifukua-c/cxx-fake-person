import {onEstate} from '../src/core/property-space.js'
import {television} from '../src/core/estate-layout.js'
import {W,H} from '../src/render/lens.js'

// Home now follows the player, including after a save or a door crossing.
// The permanent appliance overlay records its precise projection even
// offscreen. Read that live transform rather than guessing the player's pose.
export async function groundPixel(page,zone,point){
  const [x,y]=onEstate(zone,...point)
  const [u,v,k]=await page.locator('#props [data-appliance=tv]').evaluate(el=>
    [parseFloat(el.style.left)/100,parseFloat(el.style.top)/100,Number(el.style.getPropertyValue('--size'))])
  const b=await page.locator('#stage').boundingBox()
  return [b.x+b.width*(u+(x-television.screen[0])*k/W),b.y+b.height*(v+(y-television.screen[1])*k/H)]
}

// Reproduce a player surveying the estate with the wheel and dragging the
// floor. Return a screen point only. The caller chooses what to do there.
export async function survey(page,zone,point){
  const box=await page.locator('#stage').boundingBox()
  const pixel=(x,y)=>[box.x+x*box.width/W,box.y+y*box.height/H]
  await page.keyboard.press('Home')
  await page.mouse.move(...pixel(W/2,H/2))
  await page.mouse.wheel(0,1200)
  await page.waitForTimeout(300)
  for(let i=0;i<36;i++){
    const [x,y]=await groundPixel(page,zone,point)
    const dx=W*(.5-(x-box.x)/box.width),dy=H*(.5-(y-box.y)/box.height)
    const hops=Math.ceil(Math.max(Math.abs(dx)/(.69*W),Math.abs(dy)/(.58*H)))
    if(!hops||Math.hypot(dx,dy)<5)return pixel(W/2-dx,H/2-dy)
    const u=dx/hops,v=dy/hops
    // A ringing gate or a place icon may be over the start of a drag.
    const start=await page.evaluate(points=>points.find(([x,y])=>document.elementFromPoint(x,y)?.id==='stage'),
      [0,-.13,.13,-.22,.22].map(offset=>pixel((W-u)/2,(H-v)/2+H*offset)))
    if(!start)throw Error('No exposed ground for a drag')
    await page.mouse.move(...start)
    await page.mouse.down({button:'right'})
    await page.mouse.move(start[0]+u*box.width/W,start[1]+v*box.height/H,{steps:3})
    await page.mouse.up({button:'right'})
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
  }
  throw Error('Target outside the pannable area')
}
