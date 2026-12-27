import {samePlace} from '../core/grounds.js'
import {seatedPosition} from '../core/seat-projection.js'
import {feet} from '../core/walk-plane.js'
import {planPoint} from '../core/plan-angle.js'

// An upright silhouette does not rotate with the ground. In overlapping
// silhouettes the one further down *this* projection is in front.
export function planPicker(world,room){
  const viewer=world.player.person
  function pick(x,y){
    const f=room.frame()
    if(!f.angle)return world.pick(x,y)
    return visible(f,...planPoint(f,x,y))
  }
  // The seat's old footprint belongs to the unturned plan. Resolve the
  // visible upright bodies before testing any furniture underneath them.
  pick.foreground=(u,v,field)=>{
    const f=room.frame()
    if(!f.angle)return
    const front=visible(f,u,v,field?.onSelf(u,v))
    if(front)return {self:front===viewer,npc:front!==viewer?front:null,ownSeat:viewer.seatContact?.asset&&viewer.seat}
  }
  function visible(f,u,v,self){
    let nearest,front=-Infinity
    for(const p of world.all){
      if(p===viewer){
        if(!self)continue
      }else if(p.absent||p.private||p.visibility<.42||
        !samePlace(viewer,p)&&!(viewer.zone==='yard'&&p.zone==='outside'))continue
      const body=p.seatContact?seatedPosition(p):{x:p.x,y:feet(p),height:p.height}
      const [a,b]=planPoint(f,body.x,body.y)
      if(b<=front||p!==viewer&&(Math.abs(u-a)>44*f.scale||v>b+10*f.scale||v<b-body.height*.94*f.scale))continue
      front=b
      nearest=p
    }
    return nearest
  }
  return pick
}
