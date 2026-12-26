import {angle,depth,advanceGait,makeGait,smooth} from './gait.js'
import {character} from './characters.js'
import {skeleton} from './actor-spec.js'

// Same units as the daily skeleton. The central desk is shared by rendering,
// navigation, the carried envelope and the floor placement test.
export const desk={x:55,z:115,w:1480,d:720,h:515}
export const goods=[
  {id:'lamp',name:'煤油提灯',x:-1220,z:635,grip:242},
  {id:'case',name:'皮箱',x:1390,z:950,grip:211},
  {id:'kit',name:'急救箱',x:1530,z:-534,grip:178}
]
const {sin,cos,atan2,hypot,abs,min,max,PI}=Math
const clamp=(v,lo,hi)=>min(hi,max(lo,v))
const dist=(a,b)=>hypot(b.x-a.x,b.z-a.z)
const direction=(a,b)=>atan2(b.z-a.z,b.x-a.x)
const forward=232,side=170,span=hypot(forward,side),offset=atan2(side,forward)
const within=(p,margin)=>abs(p.x-desk.x)<desk.w/2+margin&&abs(p.z-desk.z)<desk.d/2+margin
const bounds={left:-1960,right:1960,back:-990,front:1430}
const bound=p=>({x:clamp(p.x,bounds.left,bounds.right),z:clamp(p.z,bounds.back,bounds.front)})
export function validFoot(p,loaded=false){
  return dist(p,bound(p))<.001&&!within(p,loaded?385:225)
}
function validItem(p,items){
  return abs(p.x)<2100&&p.z>=-1090&&p.z<1510&&!within(p,155)&&items.every(i=>i.held||dist(i,p)>305)
}

// Route around the four outside corners. A direct key press instead slides
// along the edge, so a player can deliberately walk into the furniture.
function route(a,b,loaded){
  const r=loaded?385:225
  const w=desk.w/2+r,d=desk.d/2+r
  function clear(p,q){
    let lo=0,hi=1
    for(const [key,half] of [['x',w],['z',d]]){
      const start=p[key]-desk[key],v=q[key]-p[key]
      if(abs(v)<.0001){if(abs(start)>=half)return true;continue}
      const l=(-half-start)/v,h=(half-start)/v
      lo=max(lo,min(l,h));hi=min(hi,max(l,h))
    }
    return lo>=hi
  }
  if(clear(a,b))return [b]
  const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,z])=>({x:desk.x+x*(w+12),z:desk.z+z*(d+12)}))
  let best=Infinity,path=[]
  for(const p of corners)for(const q of corners){
    if(!clear(a,p)||!clear(p,q)||!clear(q,b))continue
    const cost=dist(a,p)+dist(p,q)+dist(q,b)
    if(cost<best){best=cost;path=p===q?[p,b]:[p,q,b]}
  }
  return path
}

export function cabin(){
  const spec=character('zhou',{traits:[]})
  const p={...spec,x:-1750,z:345,heading:.6,target:.6,elapsed:0,speed:0,walking:false,
    style:spec.gait,task:'idle',actionStyle:spec.action('idle',0),daily:true}
  // In this room we have real depth. Cancel the perspective approximation
  // normally used to scale the actor on the flat illustrated floor.
  function project(){
    p.y=p.z*depth
    p.height=skeleton.units-(p.y-627)*.104
  }
  project()
  p.gait=makeGait(p,p.y)
  const items=goods.map(i=>({...i,held:false,yaw:i.id==='kit'?1.31:-1.32}))
  let held=null,path=[],plan=null,action=null,note='',until=0,blocked=false
  function say(message){note=message;until=p.elapsed+1.45}
  function stop(){plan=null;path=[]}
  function near(){
    return items.filter(i=>!i.held&&dist(p,i)<660).sort((a,b)=>dist(p,a)-dist(p,b))[0]
  }
  function go(point){
    if(action)return
    stop()
    const goal=bound(point)
    if(!validFoot(goal,!!held))return say('桌边没有落脚的地方')
    path=route(p,goal,!!held)
  }
  function reach(item,target){
    if(action)return
    stop()
    const put=!!held
    if(put&&item)return say('先放下手里的东西')
    if(!put&&!item)return say('走近一点，或点击物品')
    if(put&&target&&!validItem(target,items))return say('这里放不下')
    // Pick a legal stance at exactly one arm's reach. Face the prop with
    // the right shoulder, so it never needs to snap towards a distant hand.
    const initial=put&&!target?p.heading+offset:direction(p,target||item)
    const choices=[]
    for(let j=0;j<32;j++){
      const yaw=initial+PI/16*(j%2?(j+1)/2:-j/2)
      const delta={x:span*cos(yaw),z:span*sin(yaw)}
      const at=target||item||{x:p.x+delta.x,z:p.z+delta.z}
      const stand=target||item?{x:at.x-delta.x,z:at.z-delta.z}:{x:p.x,z:p.z}
      if(!validFoot(stand,true)||!validItem(at,put?items:items.filter(i=>i!==item)))continue
      const way=route(p,stand,put)
      if(!way.length)continue
      const cost=way.reduce((sum,v,i)=>sum+dist(v,way[i-1]||p),0)+j*4
      choices.push({way,cost,at:{x:at.x,z:at.z},heading:yaw-offset})
    }
    const best=choices.sort((a,b)=>a.cost-b.cost)[0]
    if(!best)return say('换个位置再试')
    path=best.way
    plan={item:held||item,put,at:best.at,heading:best.heading}
  }
  function step(dt,dx=0,dz=0){
    p.elapsed+=dt
    blocked=false
    const manual=!action&&hypot(dx,dz)>.01
    if(manual)stop()
    while(path.length&&dist(p,path[0])<3)path.shift()
    const goal=path[0],left=goal?dist(p,goal):manual?Infinity:0
    const aim=manual?atan2(dz,dx):goal?direction(p,goal):plan?.heading??p.target
    p.target=aim
    const delta=angle(aim-p.heading)
    p.heading=angle(p.heading+clamp(delta*(1-Math.exp(-15*dt)),-5.6*dt,5.6*dt))
    let speed=manual||goal?min(held?970:1140,Math.sqrt(6900*left))*max(0,cos(delta)):0
    speed=p.speed+clamp(speed-p.speed,-4900*dt,3950*dt)
    const travel=min(left,speed*dt)
    const x=p.x,z=p.z
    if(travel>0){
      const next=bound({x:x+travel*cos(aim),z:z+travel*sin(aim)})
      if(validFoot(next,!!held)){p.x=next.x;p.z=next.z}
      else {
        if(validFoot({x:next.x,z},!!held))p.x=next.x
        if(validFoot({x:p.x,z:next.z},!!held))p.z=next.z
      }
      blocked=hypot(p.x-x,p.z-z)<travel-.001
    }
    p.speed=hypot(p.x-x,p.z-z)/dt
    p.walking=p.speed>4
    project()
    advanceGait(p,p.y,dt,left)
    if(plan&&!goal&&!p.gait.moving&&abs(delta)<.03){
      action={...plan,t:0}
      plan=null
    }
    if(!action)return
    const a=action
    a.t+=dt/1.23
    if(!a.changed&&a.t>=.5){
      a.changed=true
      Object.assign(a.item,a.at,{held:!a.put,yaw:PI/2-p.heading})
      held=a.put?null:a.item
    }
    if(a.t>=1)action=null
  }
  return {p,items,go,step,near,stop,take:i=>reach(i||near()),drop:point=>{if(held)reach(null,point);else say('手里没有物品')},
    get target(){return plan?.at??path.at(-1)},get held(){return held},get action(){return action},
    get busy(){return !!(action||plan||path.length)},get blocked(){return blocked},
    get message(){return until>p.elapsed?note:''},
    get bend(){return action?smooth(0,.45,action.t)*(1-smooth(.57,1,action.t)):0}}
}
