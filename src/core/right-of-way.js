import {draw} from './random.js'
import {depth} from './gait.js'
import {feet,walkY} from './walk-plane.js'

const courtesy=p=>p.nature?.politeness??p.profile?.life?.politeness??50

// 每对行人在同一段行程只提前改道一次，第三人经过不会覆盖已有的决定。
const passing=new WeakMap()
export function rememberPass(walker,p,arc){
  if(!passing.has(walker))passing.set(walker,new WeakMap())
  passing.get(walker).set(p,{to:walker.goal,theirs:p.goal,moving:p.walking,arc})
}
export function previousPass(a,b){
  const last=passing.get(a)?.get(b)
  if(last&&last.to===a.goal&&last.theirs===b.goal&&last.moving===b.walking)return last
}

// 叫停或改点会生成新的目标。每对来往行人在同一段路上只作一次选择，
// 两边按相同的身份次序取样，不受每帧谁先更新、旁人或剧情抽取影响。
export function yieldsFirst(a,b){
  if(!b.walking||b.doorAction||b.rising)return true
  if(!a.walking||a.doorAction||a.rising)return false
  if(courtesy(a)!==courtesy(b))return courtesy(a)>courtesy(b)
  const [first,last]=a.id<b.id?[a,b]:[b,a]
  const key=['right-of-way',last.id,...(first.goal??[]),...(last.goal??[])]
  const choice=first.random?.(...key)??draw(0,first.id,...key)
  return (choice<.5)===(first===a)
}

// 只有彼此堵住才需要商量谁退。首选一方没有合法退路时换另一人尝试，
// 改点或走出这次阻挡后不能沿用上次的结果。
const stuck=new WeakMap()
function priorCost(a,b){
  const decision=stuck.get(a)
  if(decision?.other===b&&decision.to===a.goal&&decision.theirs===b.goal&&
    Math.hypot(a.x-decision.x,a.y-decision.y)<=8&&Math.hypot(b.x-decision.u,b.y-decision.v)<=8)return decision.cost
}
export function deferRetreat(a,b,cost,near){
  // 若礼貌者必须退回另一间屋，先给对方一次就近收步的机会。
  // 两边都只能远退时保留可行路线，不能因距离限制一直等。
  if(cost==null||cost>near&&priorCost(a,b)==null&&(priorCost(b,a)??0)<cost){
    stuck.set(a,{other:b,to:a.goal,theirs:b.goal,x:a.x,y:a.y,u:b.x,v:b.y,cost:cost??Infinity})
    return true
  }
  stuck.delete(a)
  stuck.delete(b)
  return false
}
export function waitsForOther(a,b){
  if(!b?.walking||b.blocker!==a.id||a.yielding||b.yielding||yieldsFirst(a,b))return false
  return priorCost(b,a)==null
}

// 负重、懒散影响愿意多走的距离。礼貌程度还决定窄道只能退一人时谁先让。
export function willingness(p){
  const n=p.nature??p.profile?.life
  const laziness=n?.laziness??p.profile?.life?.laziness
  const lazy=Math.min(1,Math.max(0,laziness==null?p.profile?.personality?.drives?.laziness??0:laziness/100))
  const burden=p.holding||p.serving==='table'||p.task==='carry'
  return (.6+((n?.warmth??50)+(n?.caution??50))*.004)*(1-.94*lazy)*(burden?.18:1)*(.6+.008*courtesy(p))
}

// 在真实脚下平面前进和横移，正的侧移始终是本人右手侧。
export function sideArc(walker,meet,dir,share){
  if(!share)return []
  const {r,u,v,length,ahead,side,crossing}=meet
  const across=crossing?r*1.28:Math.max(0,r+14+side*dir)*share
  if(across<1||ahead<r*.65||length-ahead<r*.55)return
  const y=feet(walker)
  const point=(along,lateral)=>{
    const x=walker.x+u*along-v*lateral
    return [x,walkY(x,y+depth*(v*along+u*lateral),walker.zone)]
  }
  const flank=dir*across
  // 横穿时先留足纵向距离，从行人背后绕行，再切回原路。
  const lead=crossing?Math.min(r*1.1,ahead*.64,(length-ahead)*.75):
    Math.min(r*.45,ahead*.3,(length-ahead)*.4)
  const arc=[point(ahead-lead,flank),point(ahead+lead,flank)]
  if(length-ahead>r*2.2)arc.push(point(ahead+r*1.9,0))
  return arc
}

// 先共同靠右，空间不够时允许一人直行、另一人多走。右侧方案都被堵时
// 试左侧；双方都无处错身才在窄道里找退让点。
export function passingArcs(a,b,meet,mirror,clear){
  if(meet.crossing||!meet.opposite){
    const arc=sideArc(a,meet,meet.dir,meet.share)
    if(arc&&clear(a,arc))return {arc}
    return
  }
  const shares=mirror?[meet.share,...(yieldsFirst(a,b)?[1,0]:[0,1])]:[meet.share]
  for(const side of [1,-1])for(const share of shares){
    const arc=sideArc(a,meet,side,share)
    if(!arc||!clear(a,arc))continue
    if(!mirror)return {arc}
    const other=sideArc(b,mirror,side,1-share)
    if(other&&clear(b,other))return {arc,other}
  }
}
