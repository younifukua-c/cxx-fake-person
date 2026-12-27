import {depth,forestGirth,forestTrees} from './country-space.js'
import {atBarn,farmTrees} from './estate-layout.js'
import {groundRise} from './terrain.js'
import {trailHeight,riverX} from './valley-space.js'
import {fruitTrees} from './orchard.js'
import {yardOrigin} from './property-space.js'
import {inPrimaryBath} from './primary-bath.js'

import {barnStops} from './barn-space.js'
export const axeRack=atBarn(292,-354)
export const axeStand=barnStops.fieldaxe.at
export const estateTrees=[]
const trunks=new Map()
const cell=(i,j)=>i+':'+j
function add(x,y,height,kind,stump=false,elm){
  const radius=elm==null?Math.round(height*forestGirth[kind]):46
  const clearance=elm==null?radius+27:77
  const close=nearby(x-203,y-99,x+203,y+99)
  if(close.some(t=>Math.hypot(x-t.x,(y-t.y)/depth)<2*(clearance+t.clearance)))return
  const tree={id:'grove:'+x+':'+y,x,y,height,kind,stump,elm,radius,clearance,altitude:groundRise(x,y)}
  const key=cell(Math.floor(x/500),Math.floor(y/300))
  if(!trunks.has(key))trunks.set(key,[])
  trunks.get(key).push(tree)
  estateTrees.push(tree)
}
export function nearby(l,t,r,b){
  const found=[]
  for(let i=Math.floor(l/500);i<=Math.floor(r/500);i++){
    for(let j=Math.floor(t/300);j<=Math.floor(b/300);j++){
      const group=trunks.get(cell(i,j))
      if(group)for(const tree of group){
        if(tree.x>=l&&tree.x<=r&&tree.y>=t&&tree.y<=b)found.push(tree)
      }
    }
  }
  return found
}
export function treesIn(l,t,r,b){
  return nearby(l,t,r,b).concat(fruitTrees.filter(o=>o.x>=l&&o.x<=r&&o.y>=t&&o.y<=b),forestTrees(l,t,r,b))
}

// Preserve the two mature elms and a pasture opening between the buildings.
// Old cuts are sparse near the gate. The wood beyond the stream is younger.
farmTrees.forEach(({x,y,scale},i)=>add(x,y,825*scale,'elm',false,i))
for(const tree of [[-482,751,529,'maple'],[-962,555,615,'oak'],[-1461,622,605,'birch'],
  [-969,1272,464,'maple'],[812,-474,718,'oak'],[1368,-676,516,'birch'],[1874,-411,620,'maple'],
  [-155,617,468,'oak',true],[1870,1225,389,'birch'],[2189,1274,542,'pine',true],
  [2654,888,355,'birch',true],[3417,789,538,'oak'],[1140,-1050,711,'pine'],
  [riverX(3240),440,461,'maple'],[riverX(2830),319,538,'pine']])add(...tree)

// This independent seed must never advance a character or story draw.
let seed=98371
const draw=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
function stand(left,top,right,bottom,count,kinds,min,max,keep=()=>true){
  for(let i=0;i<count;i++){
    const x=Math.round(left+draw()*(right-left)),y=Math.round(top+draw()*(bottom-top))
    const h=Math.round(min+(max-min)*draw()),kind=kinds[Math.floor(draw()*kinds.length)]
    const stump=draw()<.045
    if(keep(x,y,h))add(x,y,h,kind,stump)
  }
}
const hardwood=['oak','birch','maple','maple','pine'],ridge=['pine','pine','cedar','oak','birch','maple']
stand(-1820,-1140,1720,-593,69,hardwood,388,778)
stand(-1870,-563,-1216,1630,72,hardwood,320,664)
stand(-1785,1660,236,1820,15,hardwood,215,334,(x,y)=>x< -1020)
stand(2050,765,5030,1710,83,hardwood,275,553,(x,y,h)=>y<trailHeight(x)-127||y>trailHeight(x)+h*.76+120)
stand(5180,118,10920,1890,530,ridge,248,647,(x,y,h)=>y<trailHeight(x)-134||y>trailHeight(x)+h*.82+112)
stand(riverX(1902),-630,riverX(4790),575,174,ridge,285,621,(x,y)=>Math.abs(x-riverX(3370))>140||y<50)
stand(riverX(1920),1502,riverX(4488),2055,69,hardwood,219,432,(x,y,h)=>y-h*.84>1300)

// Survey after generation so the original spacing tests, IDs and harvest
// history of the surrounding grove are unchanged by the west foundation.
for(const tree of estateTrees){
  const {x,y,clearance}=tree
  if(!inPrimaryBath(x+yardOrigin[0],y+yardOrigin[1],clearance+14))continue
  for(let west=x-360;west> -2000;west-=20){
    const neighbors=nearby(west-240,y-120,west+240,y+120)
    if(neighbors.some(t=>Math.hypot(t.x-west,(t.y-y)/depth)<2*(clearance+t.clearance)))continue
    const row=Math.floor(y/300),old=trunks.get(cell(Math.floor(x/500),row))
    old.splice(old.indexOf(tree),1)
    tree.x=west
    tree.altitude=groundRise(west,y)
    const key=cell(Math.floor(west/500),row)
    if(!trunks.has(key))trunks.set(key,[])
    trunks.get(key).push(tree)
    break
  }
}
