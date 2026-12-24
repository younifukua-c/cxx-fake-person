import {W,H} from './lens.js'
import {ironGate} from './iron-gate.js'
import {yardOrigin} from '../core/grounds.js'

const [east,south]=yardOrigin
export const mapWidth=W+east,mapHeight=Math.ceil(mapWidth*H/W)
// Retain the counter, porch posts and lower tread. Outside, the lodge
// replaces the painted duplicate cabin on the west side of the yard.
const lodgeOutline='M0 0H1640L1618 192L1560 284L1524 393L1531 429L1654 543L1625 578L1617 727L1633 748L1608 804L1584 849L1371 913L1310 864L1234 787L1220 734L1005 785L925 845L861 898L807 941H0Z'

export function property(c,courtyard,woods){
  const backdrop=document.createElement('canvas')
  backdrop.width=mapWidth;backdrop.height=mapHeight
  const bg=backdrop.getContext('2d')
  bg.drawImage(woods,0,0,backdrop.width,backdrop.height)
  bg.fillStyle='#01111744'
  bg.fillRect(0,0,backdrop.width,backdrop.height)
  const land=document.createElement('canvas')
  land.width=W;land.height=H
  const ctx=land.getContext('2d')
  ctx.drawImage(courtyard,0,0,W,H)
  ctx.globalCompositeOperation='destination-in'
  for(const [x,y] of [[90,0],[0,130]]){
    const fade=ctx.createLinearGradient(0,0,x,y)
    fade.addColorStop(0,'transparent');fade.addColorStop(1,'black')
    ctx.fillStyle=fade
    ctx.fillRect(0,0,W,H)
  }
  const edge=ctx.createLinearGradient(0,H-64,0,H)
  edge.addColorStop(0,'black');edge.addColorStop(1,'transparent')
  ctx.fillStyle=edge;ctx.fillRect(0,0,W,H)
  bg.drawImage(land,east,south)
  const hall=new Path2D(lodgeOutline)
  const exterior=new Path2D(lodgeOutline)
  exterior.rect(0,0,backdrop.width,backdrop.height)
  function pool(x,y,r,color){
    const halo=c.createRadialGradient(x,y,0,x,y,r)
    halo.addColorStop(0,color);halo.addColorStop(1,'transparent')
    c.fillStyle=halo;c.fillRect(x-r,y-r,r*2,r*2)
  }
  function landscape(t,life){
    c.drawImage(backdrop,0,0)
    c.save();c.clip(exterior,'evenodd')
    c.translate(east,south)
    const plan=life.plan
    if(plan.using)pool(124,459,100,'#ffac42ae')
    if(life.garden?.beds.some(b=>b.moisture>=90)??plan.chores?.water)pool(196,800,206,'#11232888')
    if(plan.chores?.feed){
      c.lineWidth=1.4
      for(let i=0;i<95;i++){
        c.strokeStyle=i%2?'#ba8e50b0':'#daaf77ae'
        const x=1518+Math.sin(i*67)*47,y=212+Math.cos(i*53)*8+(x-1518)*.21
        c.beginPath();c.moveTo(x,y);c.lineTo(x+7,y-3);c.stroke()
      }
    }
    pool(1455,296,100,'#f59a3018')
    pool(1282,543,105+Math.sin(t*5)*4,'#ffb04938')
    pool(930,190,120+Math.sin(t*6)*5,'#ff9e392c')
    c.restore()
  }
  return {hall,landscape,gate:ironGate(c,land)}
}
