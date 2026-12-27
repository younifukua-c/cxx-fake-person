import {depth} from './country-space.js'
import {turnPlane} from './plan-angle.js'
import {yard} from './grounds.js'
import {handsBusy} from './drinking.js'
import {heldCleaner} from './floor-care.js'
import {draw} from './random.js'
import {walkingHeight,groundDepth} from './terrain.js'
import {leafBed} from './yard-tracks.js'
import {leavesNear,takeLeaf,placeLeaf,moveLeaf} from './leaf-litter.js'

const gap=(a,b)=>Math.hypot(a.x-b.x,(a.y-b.y)/depth)
const xy=p=>[p.x,p.y]
const clear=(a,b)=>yard.clear(xy(a),xy(b))
const arm=54,stroke=66,sweepReach=68,vertical=Math.sqrt(1-depth*depth)
const valid=(s,p)=>s?.life&&!s.ending&&p?.zone==='yard'&&!p.private&&!p.absent&&!p.bed&&
  !p.recovery&&!p.jump&&!p.onLoft&&!p.transfer&&!p.active&&s.people?.[p.id]?.alive!==false
const settled=p=>!p.walking&&!p.seat&&!p.rising
const live=(s,item)=>leavesNear(s,item.x,item.y,1).find(o=>o.id===item.id&&gap(o,item)<.01)

export function leafAction(s,p){
  if(!valid(s,p))return
  if(p.houseCarry==='leaf'&&s.life.keptLeaf?.holder===p.id)return 'dropLeaf'
  if(heldCleaner(s.life,p)==='broom')return 'sweepLeaves'
  if(!handsBusy(p)&&!s.life.keptLeaf&&!s.life.pantry?.held&&
    !Object.values(s.life.gear??{}).some(gear=>gear.held))return 'pickLeaf'
}

// The pointer and leaf centres are projected yard coordinates. A small
// tolerance keeps individual leaves usable at normal gameplay zoom.
export function leafAt(s,p,x,y,scale=1,id,angle=0){
  if(!valid(s,p)||!Number.isFinite(x+y)||gap(p,{x,y})>355)return
  let best,limit=Infinity
  for(const item of leavesNear(s,x,y,32)){
    // An eye-level ray identifies one instance, even in a dense pile.
    if(id!=null){
      if(item.id===id)return item
      continue
    }
    const r=Math.min(25,item.size*.52+Math.min(7,4/scale))
    // Plan rotation turns the ground axes, but height stays screen-vertical.
    const [dx,dy]=turnPlane(item.x-x,item.y-y,angle)
    const d=Math.hypot(dx,(dy-item.height*vertical)/depth)
    if(d<limit&&d<=r){best={...item};limit=d}
  }
  return best
}

export function putDownSpot(p){
  for(let i=0;i<16;i++){
    const angle=p.heading+Math.ceil(i/2)*(i%2?-1:1)*Math.PI/8
    const at={x:p.x+arm*Math.cos(angle),y:p.y+depth*arm*Math.sin(angle)}
    if(clear(p,at))return at
  }
}
export function leafStand(p,item){
  const angle=Math.atan2((p.y-item.y)/depth,p.x-item.x)
  const at=putDownSpot({...item,heading:angle})
  if(at)return xy(at)
}

export function leafGrip(p,item){
  const ground=walkingHeight(item.x,item.y)
  const h=ground-walkingHeight(p.x,p.y)+leafBed(item.x,item.y,ground)+.65
  return {x:item.x,y:p.y+depth*(groundDepth(item)-groundDepth(p)),h,groundLeaf:true}
}

export function finishLeaf(s,p,action,item){
  if(!item||leafAction(s,p)!==action||!settled(p)||!(gap(p,item)<=arm+12)||!clear(p,item))return false
  if(action==='pickLeaf'){
    const found=live(s,item)
    if(!found||!takeLeaf(s,found))return false
    s.life.keptLeaf={holder:p.id,item:{...found}}
    p.houseCarry='leaf'
    p.heldLeaf=s.life.keptLeaf.item
  }else if(action==='dropLeaf'){
    if(item.id!==s.life.keptLeaf.item.id||!placeLeaf(s,s.life.keptLeaf.item,item.x,item.y))return false
    delete s.life.keptLeaf
    delete p.houseCarry
    delete p.heldLeaf
  }else return false
  return true
}

// Lay out quiet sidesteps parallel to the sweep. Both ends of every
// stroke must be in front of the broom, never across a wall or trunk.
export function sweepPlan(s,p,item,to){
  if(leafAction(s,p)!=='sweepLeaves'||!live(s,item))return
  const range=gap(item,to)
  if(!(range>=12&&range<=3*stroke)||!clear(item,to))return
  const n=Math.ceil(range/stroke),dx=(to.x-item.x)/n,dy=(to.y-item.y)/n
  const route=[]
  let from=item,prior=p
  for(let i=1;i<=n;i++){
    const end={x:item.x+dx*i,y:item.y+dy*i}
    const pair=[]
    for(const side of [1,-1]){
      const face=Math.atan2(dy/depth,dx)+side*Math.PI/2
      const at={x:from.x+dx/2-sweepReach*Math.cos(face),y:from.y+dy/2-depth*sweepReach*Math.sin(face)}
      if(clear(at,from)&&clear(at,end)&&(!route.length||clear(prior,at)))
        pair.push({at,face,from,to:end})
    }
    if(!pair.length)return
    const leg=pair.sort((a,b)=>gap(a.at,prior)-gap(b.at,prior))[0]
    route.push(leg)
    from=end
    prior=leg.at
  }
  return route
}

const inPlace=(s,p,leg)=>leafAction(s,p)==='sweepLeaves'&&settled(p)&&gap(p,leg.at)<6&&
  clear(p,leg.from)&&clear(p,leg.to)

// Gather the strip under the bristles, leaving the rest of the yard intact.
// Scatter the pile a little to preserve the edges of individual leaves.
export function broomPass(s,p,leg){
  if(!inPlace(s,p,leg))return
  const {from,to}=leg
  const d=gap(from,to),c=(to.x-from.x)/d,u=(to.y-from.y)/depth/d
  const moves=[]
  for(const item of leavesNear(s,from.x,from.y,d+23)){
    const x=item.x-from.x,z=(item.y-from.y)/depth
    const along=c*x+u*z
    if(along< -13||along>d-5||Math.abs(c*z-u*x)>17||!clear(p,item))continue
    const a=draw(s.seed,'leaf pile',item.id)*Math.PI*2
    const r=draw(s.seed,'leaf scatter',item.id)*11
    const move={item:{...item},x:to.x+r*Math.cos(a),y:to.y+r*depth*Math.sin(a)}
    if(clear(item,move)&&clear(p,move))moves.push(move)
  }
  if(moves.length)return {...leg,moves}
}
export function finishSweep(s,p,pass){
  if(!inPlace(s,p,pass)||Math.cos(p.heading-pass.face)<.94)return 0
  let count=0
  for(const {item,x,y} of pass.moves){
    if(!(gap(p,item)<=96&&gap(p,{x,y})<=96&&gap(pass.to,{x,y})<=12))continue
    if(!live(s,item)||!clear(p,item)||!clear(item,{x,y})||!clear(p,{x,y}))continue
    if(moveLeaf(s,item,x,y))count++
  }
  return count
}
