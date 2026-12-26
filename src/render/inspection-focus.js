import {Vector3} from '/three/three.module.js'
import {W,H} from './lens.js'
import {standingFloor} from './footwear.js'

// Only the diffuse colour of the surroundings survives the close focus.
// Cache the colour wash, but keep the contact patch on the subject's floor.
export function focusBackdrop(){
  const plate=document.createElement('canvas')
  plate.width=W;plate.height=H
  const c=plate.getContext('2d')
  const floor=new Vector3(),side=new Vector3(),sole=new Vector3()
  let outside
  function wash(x,y,r,colour){
    const light=c.createRadialGradient(x,y,0,x,y,r)
    light.addColorStop(0,colour)
    light.addColorStop(1,colour.slice(0,7)+'00')
    c.fillStyle=light;c.fillRect(0,0,W,H)
  }
  function expose(cold){
    outside=cold
    c.fillStyle='#050708'
    c.fillRect(0,0,W,H)
    wash(W*.49,H*.42,730,cold?'#111315':'#161513')
    wash(W*.5,H*.86,420,'#a7927010')
    // Fixed, low amplitude grain prevents bands on large dark displays.
    const layer=c.getImageData(0,0,W,H)
    let seed=73
    for(let i=0;i<layer.data.length;i+=4){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0
      const n=(seed>>>29)*.41-1.43
      for(let j=0;j<3;j++)layer.data[i+j]+=n
    }
    c.putImageData(layer,0,0)
  }
  function patch(ctx,camera,point,radius,opacity){
    side.setFromMatrixColumn(camera.matrixWorld,0).multiplyScalar(radius).add(point).project(camera)
    point.project(camera)
    if(Math.abs(point.y)>1.5||Math.abs(point.x)>1.5||Math.abs(point.z)>1)return
    const width=Math.abs(side.x-point.x)*W/2
    const angle=(camera.position.y-standingFloor)/camera.position.distanceTo(floor)
    ctx.save()
    ctx.translate((1+point.x)*W/2,(1-point.y)*H/2)
    ctx.scale(width,width*Math.max(.09,angle))
    ctx.globalAlpha=opacity
    const pool=ctx.createRadialGradient(0,0,.08,0,0,1)
    pool.addColorStop(0,'#020508');pool.addColorStop(1,'#02050800')
    ctx.fillStyle=pool;ctx.fillRect(-1,-1,2,2)
    ctx.restore()
  }
  return (ctx,camera,cold,limbs)=>{
    if(outside!==cold)expose(cold)
    ctx.drawImage(plate,0,0)
    floor.set(0,standingFloor,0)
    patch(ctx,camera,sole.copy(floor),365,.34)
    // Project heel, arch and forefoot separately. A lifted foot should
    // lose its contact shadow even when the other heel is still planted.
    for(const {boot} of limbs){
      if(!boot.visible)continue
      for(const z of [-24,24,72,108]){
        sole.set(0,-108,z).applyMatrix4(boot.matrixWorld)
        const lift=Math.max(0,sole.y-standingFloor)
        sole.y=standingFloor
        patch(ctx,camera,sole,58+.53*lift,.55*Math.exp(-lift/38))
      }
    }
  }
}
