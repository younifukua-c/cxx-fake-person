import {samePlace} from '../core/grounds.js'
import {seatedPosition} from '../core/seat-projection.js'
import {feet} from '../core/walk-plane.js'
import {planPoint} from '../core/plan-angle.js'
import {closeBodyScale,planBodyHit} from '../render/plan-body-hit.js'

// An upright silhouette does not rotate with the ground. In overlapping
// silhouettes the one further down *this* projection is in front.
export function planPicker(world,room){
  const viewer=world.player.person
  const nearby=p=>!p.absent&&!p.private&&!(p.visibility<.42)&&
    (samePlace(viewer,p)||viewer.zone==='yard'&&p.zone==='outside')
  // An explicit miss belongs to the scene. Only an unavailable frame
  // may fall back to the daily silhouettes, including at zero rotation.
  function surface(f,u,v){
    if(room.eyes||!(f.scale>=closeBodyScale))return
    const p=planBodyHit(u,v)
    if(p===undefined)return
    return p&&world.all.includes(p)&&(p===viewer||nearby(p))?p:null
  }
  function pick(x,y){
    const f=room.frame()
    if(!f.angle&&f.scale<closeBodyScale)return world.pick(x,y)
    const point=planPoint(f,x,y)
    const hit=surface(f,...point)
    if(hit!==undefined)return hit&&hit!==viewer?hit:undefined
    if(!f.angle)return world.pick(x,y)
    return visible(f,...point)
  }
  // The seat's old footprint belongs to the unturned plan. Resolve the
  // visible upright bodies before testing any furniture underneath them.
  pick.foreground=(u,v,field)=>{
    const f=room.frame()
    if(!f.angle)return
    const hit=surface(f,u,v)
    const front=hit===undefined?visible(f,u,v,field?.onSelf(u,v)):hit
    if(hit===viewer&&!field?.onSelf(u,v))return
    if(front)return {self:front===viewer,npc:front!==viewer?front:null,ownSeat:viewer.seatContact?.asset&&viewer.seat}
  }
  function visible(f,u,v,self){
    let nearest,front=-Infinity
    for(const p of world.all){
      if(p===viewer){
        if(!self)continue
      }else if(!nearby(p))continue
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
