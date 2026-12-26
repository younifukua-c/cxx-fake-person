import {depth,stageHeight,height,smooth} from './gait.js'
import {willingness,passingArcs,waitsForOther,deferRetreat,rememberPass,previousPass} from './right-of-way.js'
import {shoulderOffset,skeleton} from './actor-spec.js'
import {actions} from './actions.js'
import {seats} from './furniture.js'
import {feet,walkY,stepHeading} from './walk-plane.js'

const sharesFloor=(a,b)=>a!==b&&!b.absent&&!b.private&&!b.bed&&(a.zone||'hall')===(b.zone||'hall')
const gap=([x,y],p)=>Math.hypot(x-p.x,(feet({x,y,zone:p.zone})-feet(p))/depth)
const span=([x,y],to,zone)=>gap(to,{x,y,zone})
const tolerance=.001
const entries=new Set(Object.values(seats).map(s=>s.entry))
const relaxed=new Set(['idle','wait','watch','listen','look','rest'])

// The hall was laid out with less elbow room in the rear aisles. Retain
// those margins for route planning, independent of the rendered stature.
const aisleSpan=p=>p.zone==='hall'?stageHeight(p):height(p)
// 在相遇处估计两人的衣袖外缘。肩关节到袖缘约 52，另给肘和摆臂留出横向空间。
function width(p){
  const model=p.profile?.appearance?.model
  return (model?shoulderOffset(model):skeleton.hipHalfWidth*2)+52+38
}
function reach(a,b){
  const projected=aisleSpan({height:a.height,zone:b.zone,x:b.x,y:b.y})
  // 落座后上身随骨盆向后移，脚点只保留腿部和椅前起身所需的空间。
  if(b.seat&&b.gait?.seat>.9)return (projected+aisleSpan(b))*.136
  // 两人同时迈步时，双方的上臂都有前后摆幅。起坐由座位接触点约束。
  const moving=a.walking&&b.walking&&!a.yielding&&!b.yielding&&!a.seatGoal&&!b.seatGoal&&!a.rising&&!b.rising
  const clearance=(projected*width(a)+aisleSpan(b)*width(b)+(moving?(projected+aisleSpan(b))*50:0))/skeleton.units
  return a.zone==='hall'&&b.y<285&&!a.seatGoal&&!b.seatGoal?Math.max(67,clearance):clearance
}

// 走动时两臂摆动，预留转身范围。站定的听者沿肩线较宽，正面较窄。
// 在障碍物局部平面上将椭圆拉成圆，路段、绕行点和临时拦停使用同一尺度。
function body(a,p,spread=false){
  const extra=spread&&!p.seat?(aisleSpan(a)+aisleSpan(p))*38/skeleton.units:0
  const r=reach(a,p)+extra
  const atRest=!p.walking&&!p.seat&&!p.holding&&!p.cupMotion&&relaxed.has(p.gesture||actions[p.task]?.pose)
  const yaw=atRest?p.heading||0:0
  const depthRadius=atRest?r-(width(p)-118)*aisleSpan(p)/skeleton.units:r
  const stretch=r/depthRadius,c=Math.cos(yaw),s=Math.sin(yaw)
  return {p,r,c,s,stretch,x:p.x,y:feet(p),zone:p.zone}
}
function distance([x,y],o){
  const u=x-o.x,v=(feet({x,y,zone:o.zone})-o.y)/depth
  return Math.hypot((o.c*u+o.s*v)*o.stretch,o.c*v-o.s*u)
}

// 入座与交接时允许从外侧靠近原定接触点，途中擦肩仍需留出双臂宽度。
function approach(a,o,goal){
  const min=(aisleSpan(a)+aisleSpan(o.p))*.12
  return gap(goal,o.p)<min?o.r:Math.min(o.r,distance(goal,o))
}

// 逻辑坐标的直线在灶台和柜台旁会弯曲，只在近身范围细分检测。
function clearOf(a,b,o,radius){
  const r=radius-tolerance
  if(r<=0)return true
  const dx=b[0]-a[0],dy=b[1]-a[1]
  if(Math.abs(o.x-a[0])>Math.abs(dx)+r)return true
  let start=0,end=1
  if(dx){
    const t=(o.x-a[0])/dx,span=r/Math.abs(dx)
    start=Math.max(0,t-span);end=Math.min(1,t+span)
    if(start>end)return true
  }
  const {zone,y,c,s,stretch}=o
  const z=t=>(feet({x:a[0]+dx*t,y:a[1]+dy*t,zone})-y)/depth
  const x0=a[0]+dx*start-o.x,z0=z(start)
  let u=(c*x0+s*z0)*stretch,v=c*z0-s*x0
  const steps=zone&&zone!=='hall'?1:Math.max(1,Math.ceil((end-start)*Math.max(Math.abs(dx),Math.abs(dy))/12))
  for(let i=1;i<=steps;i++){
    const t=start+(end-start)*i/steps
    const X=a[0]+dx*t-o.x,Z=z(t)
    const x=(c*X+s*Z)*stretch,w=c*Z-s*X
    const ex=x-u,ez=w-v
    const k=Math.max(0,Math.min(1,-(u*ex+v*ez)/(ex*ex+ez*ez||1)))
    if((u+ex*k)**2+(v+ez*k)**2<r*r)return false
    u=x;v=w
  }
  return true
}

function footprint(o){
  const sides=16,r=o.r/Math.cos(Math.PI/sides)+.5
  return Array.from({length:sides},(_,i)=>{
    const angle=i*2*Math.PI/sides
    const u=r*Math.cos(angle)/o.stretch,v=r*Math.sin(angle)
    const x=o.x+u*o.c-v*o.s
    return [x,walkY(x,o.y+(u*o.s+v*o.c)*depth,o.zone)]
  })
}

function detour(area,walker,occupied,from,to,via=[to],spread=false){
  const obstacles=occupied.map(p=>{
    const o=body(walker,p,spread)
    return {...o,start:Math.min(o.r,distance(from,o)),end:approach(walker,o,to)}
  })
  const clear=(a,b)=>obstacles.every(o=>clearOf(a,b,o,Math.min(a===from?o.start:o.r,b===to?o.end:o.r)))
  // 远处的人仍参与路径检测，但不必给每个不相关的路人构建一圈导航节点。
  const nearby=obstacles.filter(o=>via.some((b,i)=>!clearOf(i?via[i-1]:from,b,o,o.r+24)))
  const corners=nearby.flatMap(footprint)
  return area.route(from,to,{corners,clear})
}

export function walkPast(area,walker,people,from,to){
  const route=area.route(from,to)
  const occupied=people.filter(other=>sharesFloor(walker,other)&&!other.walking)
  const obstacles=occupied.map(p=>body(walker,p,true))
  const clear=(a,b)=>obstacles.every(o=>clearOf(a,b,o,o.r))
  if(route.every((point,i)=>clear(i?route[i-1]:from,point)))return route
  return detour(area,walker,occupied,from,route.at(-1),route,true)??
    detour(area,walker,occupied,from,route.at(-1),route)??route
}

function sees(p,x,z,d){
  const angle=p.gaze??p.heading
  return (Math.cos(angle)*x+Math.sin(angle)*z)/d>.26-((p.nature?.field??50)-50)*.004
}

// 用双方当前步速求最近相遇时刻，排除背后、已经错开和同向等速的行人。
function encounter(a,b,goal){
  if(!(a.speed>=20)||a.yielding||b.yielding||b.rising||b.seat||a.seatContact||entries.has(goal))return
  const last=previousPass(a,b)
  if(last){
    // 有中间拐点时丢弃直线的建议，避免在远处才回头走旧路点。
    if(goal!==a.goal)last.arc=null
    return last.arc?.length?last:undefined
  }
  const x=b.x-a.x,z=(feet(b)-feet(a))/depth,d=Math.hypot(x,z)
  const r=reach(a,b)
  if(d<r*1.45||d>r*4.5||!sees(a,x,z,d))return
  const dx=goal[0]-a.x,dz=(feet({zone:a.zone,x:goal[0],y:goal[1]})-feet(a))/depth
  const length=Math.hypot(dx,dz)
  if(length<r*1.3)return
  const u=dx/length,v=dz/length
  const speed=b.walking?b.speed||0:0
  const c=Math.cos(b.heading??0),s=Math.sin(b.heading??0)
  const vx=a.speed*u-speed*c,vz=a.speed*v-speed*s
  const t=(x*vx+z*vz)/(vx*vx+vz*vz||1)
  const ahead=t*a.speed
  const horizon=.8+(a.nature?.alert??50)*.004+(a.nature?.sight??50)*.003
  if(t<=0||t>horizon||ahead>=length||Math.hypot(x-t*vx,z-t*vz)>r+6)return
  const along=c*u+s*v,across=s*u-c*v
  const both=speed>20&&sees(b,-x,-z,d)
  const effort=willingness(a),theirs=both?willingness(b):0
  // 交叉路口只需一人绕到来者身后，双方都有余地时让右边的人先过。
  const crossing=speed>20&&Math.abs(along)<.72
  if(crossing&&both&&(effort+.2<theirs||Math.abs(effort-theirs)<=.2&&across>0))return
  const opposite=speed>20&&along<-.72
  const share=both&&opposite?effort/(effort+theirs):1
  const side=u*z-v*x
  const dir=crossing?-Math.sign(across):Math.abs(side)<r*.2?1:-Math.sign(side)
  return {r,u,v,length,ahead,share,dir,side,crossing,opposite,moving:speed>20}
}

// 两人的目标和直线路段都已知时同步选择侧移量，避免墙边两人同时挤进唯一的空位。
// 各自的行走器在采用路点之前仍会检查墙、家具和旁人。
function sidestep(area,a,b,occupied,route,meet){
  const others=occupied.filter(p=>p!==b)
  const clear=(walker,arc)=>{
    const from=[walker.x,walker.y]
    const obstacles=others.map(p=>body(walker,p))
    return [...arc,walker===a?route[0]:b.goal].every((end,i)=>{
      const start=i?arc[i-1]:from
      return area.clear(start,end)&&obstacles.every(o=>clearOf(start,end,o,o.r))
    })
  }
  if(meet.arc){
    if(clear(a,meet.arc))route.unshift(...meet.arc)
    return true
  }
  const mirror=meet.opposite&&meet.share<1&&b.goal&&encounter(b,a,b.goal)
  const plan=passingArcs(a,b,meet,mirror?.opposite?mirror:null,clear)
  if(!plan)return false
  if(plan.other||meet.crossing)rememberPass(b,a,plan.other)
  route.unshift(...plan.arc)
  return true
}

function lookAhead(area,walker,occupied,route,p,meet){
  if(!area.clear([walker.x,walker.y],[p.x,p.y]))return
  rememberPass(walker,p)
  if(meet.moving&&sidestep(area,walker,p,occupied,route,meet))return
  if(meet.opposite)return
  // 前面的通道被占时允许改走另一条路，必须保留座位入口和最终到达回调。
  const entry=route.findIndex(pt=>entries.has(pt))
  const end=entry<0?route.length-1:entry
  const path=detour(area,walker,occupied,[walker.x,walker.y],route[end],route.slice(0,end+1),true)
  if(path)route.splice(0,end+1,...path)
}

// 转向时在原地换支撑脚。复用行走器的暂停分支，保留路线、朝向插值和步态。
// 这是自身停步点，没有人物 id，不会触发另一人的相互让行。
const turns=new WeakMap()
const turnLimit=Math.cos(80*Math.PI/180),resumeLimit=Math.cos(46*Math.PI/180)
function turnBeforeStep(walker,goal){
  const yaw=stepHeading(walker,goal)
  const pause=turns.get(walker)
  const limit=pause?resumeLimit:turnLimit
  if(Math.cos(yaw-walker.heading)>=limit){
    if(pause)turns.delete(walker)
    return
  }
  // Finish the interrupted footfall before turning on the new support.
  // Otherwise the loaded leg can pass through the other boot mid-pivot.
  const at=pause||{x:walker.x,y:walker.y,landing:walker.gait?.legs.some(foot=>foot.lift>0)}
  if(at.landing&&!walker.gait?.legs.some(foot=>foot.lift>0))at.landing=false
  walker.target=at.landing?walker.heading:yaw
  if(!pause)turns.set(walker,at)
  return at
}

// When a free aisle is narrower than a full arm swing, give the rig
// the bearing of the other torso before it comes within sleeve range.
function yieldShoulder(a,people){
  if(!a.gait||a.seat||a.seatGoal)return
  const y=feet(a),span=width(a)*height(a)
  let nearest=0
  for(const b of people){
    if(!sharesFloor(a,b)||b.seat)continue
    const dx=b.x-a.x,dz=(feet(b)-y)/depth
    const range=(span+width(b)*height(b))/skeleton.units
    const distance=Math.hypot(dx,dz)
    if(distance>=range*1.29||distance<.01)continue
    const amount=1-smooth(.84,1.29,distance/range)
    if(amount<=nearest)continue
    nearest=amount
    a.gait.nearX=dx*amount/distance
    a.gait.nearZ=dz*amount/distance
  }
}

export function obstruction(walker,people,goal){
  yieldShoulder(walker,people)
  const turn=turnBeforeStep(walker,goal)
  if(turn)return turn
  const from=[walker.x,walker.y]
  const blocker=people.find(p=>{
    if(!sharesFloor(walker,p))return false
    const d=gap(from,p),r=reach(walker,p)
    if(d>=r+14)return false
    const o=body(walker,p)
    const stop=goal===walker.goal||entries.has(goal)?approach(walker,o,goal):r
    return !clearOf(from,goal,o,Math.min(distance(from,o),stop-2))
  })
  return blocker??people.find(p=>sharesFloor(walker,p)&&encounter(walker,p,goal))
}

export function passBy(area,walker,people,route){
  if(turns.has(walker))return false
  const occupied=people.filter(p=>sharesFloor(walker,p))
  const other=occupied.find(p=>p.id===walker.blocker)
  const meet=other&&encounter(walker,other,route[0])
  if(meet){
    // 远处观察到的冲突不应让人突然刹停。没有旁路就继续接近，近身再安全停步。
    walker.blocker=null
    lookAhead(area,walker,occupied,route,other,meet)
    return !turnBeforeStep(walker,route[0])
  }
  if(waitsForOther(walker,other))return false
  const end=route.findIndex(point=>occupied.every(p=>{
    const o=body(walker,p)
    const stop=point===walker.goal||entries.has(point)?approach(walker,o,point):o.r
    return distance(point,o)>=stop-tolerance
  }))
  if(end<0)return false
  const from=[walker.x,walker.y]
  const path=detour(area,walker,occupied,from,route[end],route.slice(0,end+1))
  if(!path)return false
  // 迎面时绕整排家具追赶旧拐点会让双方反复掉头。长绕路交给原有的等候和错身逻辑。
  if(other?.walking&&!walker.yielding){
    const cost=path.reduce((sum,pt,i)=>sum+span(i?path[i-1]:from,pt,walker.zone),0)
    if(cost>gap(route[end],walker)+2*reach(walker,other))return false
  }
  route.splice(0,end+1,...path)
  return !turnBeforeStep(walker,route[0])
}

// 迎面相遇时在对方来路侧面找等待点。保持原目的地、座位入口与到达回调。
export function stepAside(area,walker,people,route,other){
  if(turns.has(walker)||!other.walking||!other.goal||other.yielding||other.blocker!==walker.id||waitsForOther(walker,other))return
  const occupied=people.filter(p=>sharesFloor(walker,p))
  const start=[walker.x,walker.y]
  const lane=[[other.x,other.y],...area.route([other.x,other.y],other.goal)]
  const zone=walker.zone
  // 等待点和目的地之间如果只剩对方的停步点，通过后就会困在死角。
  const parked={...other,x:other.goal[0],y:other.goal[1],walking:false}
  const stop=body(walker,parked)
  const radius=stop.r+8
  const bays=[]
  function candidate(x,y){
    const xy=area.nearest([x,walkY(x,y,zone)])
    if(gap(xy,walker)>500||occupied.some(p=>gap(xy,p)<reach(walker,p)))return
    const mark={zone,x:xy[0],y:feet({zone,x:xy[0],y:xy[1]}),c:1,s:0,stretch:1}
    if(lane.some((to,k)=>k&&!clearOf(lane[k-1],to,mark,radius)))return
    bays.push(xy)
  }
  // 岔道会车时优先就近收步，让对方通过，不必退回到上一处远端拐角。
  for(const r of [12,24,36,48,72,96])for(let i=0;i<8;i++){
    const angle=i*Math.PI/4
    candidate(walker.x+r*Math.cos(angle),feet(walker)+depth*r*Math.sin(angle))
  }
  for(let i=1;i<lane.length;i++){
    const a=lane[i-1],b=lane[i]
    const y=feet({zone,x:a[0],y:a[1]})
    const dx=b[0]-a[0],dy=(feet({zone,x:b[0],y:b[1]})-y)/depth
    const length=Math.hypot(dx,dy)
    if(length<1)continue
    const steps=Math.ceil(length/42)
    for(let j=0;j<=steps;j++)for(const side of [-1,1]){
      const offset=side*radius*1.13/length
      candidate(a[0]+dx*j/steps+dy*offset,y+depth*(dy*j/steps-dx*offset))
    }
  }
  // 直线最近的位置可能隔着整张桌子。先按行走距离的下界排序，再比较可走路线。
  const length=(a,b)=>span(a,b,zone)
  const dx=other.x-walker.x,dz=(feet(other)-feet(walker))/depth
  const left=([x,y])=>dx*(feet({x,y,zone})-feet(walker))/depth<dz*(x-walker.x)?12:0
  bays.sort((a,b)=>(length(start,a)+left(a))-(length(start,b)+left(b)))
  let best
  for(const xy of bays){
    if(best&&length(start,xy)+left(xy)>=best.cost)break
    const nearStop=distance(xy,stop)<stop.r*3
    if(nearStop&&!area.clear(xy,route.at(-1))&&!clearOf(xy,start,stop,Math.min(distance(start,stop),stop.r))){
      const exit=area.route(xy,route.at(-1))
      if(exit.some((pt,i)=>!clearOf(i?exit[i-1]:xy,pt,stop,stop.r)))continue
    }
    const retreat=detour(area,walker,occupied,start,xy)
    if(!retreat)continue
    const cost=retreat.reduce((sum,point,i)=>sum+length(i?retreat[i-1]:start,point),left(xy))
    if(!best||cost<best.cost)best={retreat,nearStop,cost}
  }
  if(deferRetreat(walker,other,best?.cost,2*reach(walker,other)))return
  const pause=best.retreat.at(-1)
  // 让完后接回可直达的下一个路点，不能跳过原本预留的进出座位点。
  let next=0
  while(next+1<route.length&&!entries.has(route[next])&&area.clear(pause,route[next+1]))next++
  const back=best.nearStop?
    walkPast(area,walker,[parked],pause,route[next]):area.route(pause,route[next])
  route.splice(0,next+1,...best.retreat,...back)
  // 刚获得等待点的这一帧会直接执行新路线，急转时先落在当前支点。
  if(turnBeforeStep(walker,route[0]))route.unshift(start)
  return pause
}
