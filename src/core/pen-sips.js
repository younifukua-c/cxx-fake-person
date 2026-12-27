import {alive,animal,flock,herd,setAnimal,waterShares} from './animal-needs.js'
import {dairyPen} from './livestock.js'

// Heights in pen coordinates. Both troughs draw from one metered supply.
export const channel={x:118,z:129,width:222,level:9.6}
const pace=1.15,swallows=3
const route={cow:{start:1.65,arrive:3.68,x:28,z:-52,yaw:1.50}}
const places=[[24,-.28,2.96],[58,.21,3.32],[101,-.1,3.12],[158,.17,2.73],[206,-.32,2.36]]
for(const [i,b] of flock.entries()){
  const [x,yaw,arrive]=places[i],reach=b.h*(b.duck?.70:.675)
  route[b.id]={start:.07*i,arrive,x,z:channel.z-reach*Math.cos(yaw),yaw}
}
export const firstSip=id=>route[id].arrive+.73
const last=id=>firstSip(id)+(swallows-1)*pace
const home=id=>last(id)+1+route[id].arrive-route[id].start
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t)
const turn=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t

// The saved clock is the only event cursor. Loading midway through the
// downward stroke or immediately after swallowing cannot spend twice.
export function advanceSips(life,tub,seconds){
  if(!Number.isFinite(seconds)||seconds<=0)return tub
  let visit=life.penSips
  if(!visit){
    if(life.livestock?.hayTime!=null||life.livestock?.grainTime!=null)return tub
    const round=waterShares(life,tub)
    if(!round)return tub
    visit=life.penSips={time:0,shares:round.shares}
  }
  const before=visit.time
  visit.time+=seconds
  let finish=0
  for(const {id,water} of herd){
    const share=visit.shares[id]
    if(!share||!alive(life,id))continue
    finish=Math.max(finish,home(id))
    for(let i=0;i<swallows;i++){
      const at=firstSip(id)+i*pace
      if(before>=at||visit.time<at)continue
      const need=animal(life,id).thirst
      const sip=Math.min(need,share/swallows,tub*50/water)
      const left=need-sip
      setAnimal(life,id,'thirst',left<1e-8?0:left)
      tub=Math.max(0,tub-sip*water/50)
    }
  }
  if(visit.time>=finish)delete life.penSips
  return tub<1e-8?0:tub
}

export function visitingWater(life,id){
  const visit=life?.penSips
  return !!visit?.shares[id]&&alive(life,id)&&visit.time>=route[id].start&&visit.time<home(id)
}

// Shorter birds dip and lift to swallow. The cow keeps its nose near the
// surface and steps into the turn after the birds have cleared its path.
export function waterPose(life,bird){
  const id=bird?.id??'cow'
  if(!visitingWater(life,id))return
  const from=bird??dairyPen,to=route[id],t=life.penSips.time
  const back=t>last(id)+1
  const span=to.arrive-to.start
  const u=back?home(id)-t:t-to.start
  const d=smooth((u-.22)/(span-.46))
  const walk=smooth(u/.35)*smooth((span-u)/.38)
  const dx=to.x-from.x,dz=to.z-from.z
  let yaw=turn(from.yaw,to.yaw,d)
  if(bird){
    const heading=Math.atan2(dx,dz)+(back?Math.PI:0)
    yaw=turn(turn(from.yaw,heading,smooth(u/.4)),to.yaw,smooth((u-span+.43)/.43))
  }
  let dip=0
  for(let i=0;i<swallows;i++){
    const delta=t-firstSip(id)-i*pace
    dip=Math.max(dip,smooth(1+delta/.62)*smooth(1-delta/.51))
  }
  const pose={x:from.x+dx*d,z:from.z+dz*d,yaw,walk,dip}
  if(bird){
    pose.step=(back?1-d:d)*Math.hypot(dx,dz)*2*Math.PI/(bird.h*.52)
    pose.neck=dip*(bird.duck?.811:.832+(bird.h-40)*.005)
  }else{
    const low=smooth((t-to.arrive)/.64)*smooth((last(id)+.92-t)/.83)
    pose.bend=low*(.94+.06*dip)
  }
  return pose
}
