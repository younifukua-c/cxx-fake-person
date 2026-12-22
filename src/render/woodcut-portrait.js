// Cells are aligned to the skull rather than the tips of hair or a bun.
// Each row contains the four views of one appearance, independent of role.
const heads={
  zhou:{row:0,scale:.702,pivots:[162,474,770,1097],neck:'#c57945'},
  dad:{row:1,scale:.724,pivots:[165,464,776,1095],neck:'#b96836'},
  mom:{row:2,scale:.71,pivots:[162,474,781,1092],neck:'#d58b53'},
  gu:{row:3,scale:.716,pivots:[164,468,772,1094],neck:'#a86036'}
}
const rows=[0,303,611,925,1254]
const columns=[0,313,627,940,1254]
export const portraitRow=id=>heads[id]?.row
const angles=[.40,1.15,2.16]
const deadZone=.105

// A small hysteresis prevents breathing and eye contact from making a
// character flicker between two views. Keep the fringe on the same side
// at the front and back even when a character crosses the centre line.
export function portraitFor(image,id){
  const {row,scale,pivots,neck}=heads[id]
  let view
  return function draw(c,at,forward,up){
    const yaw=Math.atan2(forward[0],forward[2])
    const angle=Math.abs(yaw)
    if(view==null)view=angles.filter(edge=>angle>edge).length
    while(view<3&&angle>angles[view]+deadZone)view++
    while(view>0&&angle<angles[view-1]-deadZone)view--
    const flip=view!==0&&view!==3&&yaw<0?-1:1
    const nod=Math.atan2(up[0]-at[0],at[1]-up[1])
    const left=columns[view],top=rows[row]
    const w=columns[view+1]-left,h=rows[row+1]-top
    const tilt=Math.max(-.75,Math.min(.75,nod))
    c.save()
    c.translate(at[0]+forward[0]*10,at[1]-6)
    c.fillStyle='#101923'
    c.beginPath()
    c.moveTo(-49,-67);c.lineTo(42,-65);c.lineTo(38,13);c.lineTo(2,49);c.lineTo(-38,23)
    c.closePath();c.fill()
    c.fillStyle=neck
    c.beginPath()
    c.moveTo(-32,-43);c.lineTo(35,-24);c.lineTo(30,16);c.lineTo(4,36);c.lineTo(-29,17)
    c.closePath();c.fill()
    c.rotate(tilt*.81)
    c.scale(scale*flip,scale)
    c.drawImage(image,left,top,w,h,left-pivots[view],-h+36,w,h)
    c.restore()
  }
}
