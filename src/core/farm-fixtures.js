import {atBarn,granary} from './estate-layout.js'
import {depth} from './country-space.js'
import {handsBusy} from './drinking.js'
import {takeFeed,returnFeed} from './livestock.js'
import {penValve,tubAt,valveAction,turnValve} from './pen-water.js'

const vertical=Math.sqrt(1-depth*depth)
const barrel=(id,[x,y],scale,turn)=>({id,x,y,scale,turn,zone:'yard',kind:'cask',
  stand:id==='porchWater'?[x-38,y+34]:[x-44,y+39],tap:[x,y+depth*37],
  height:scale*.54,rx:scale*.35,ry:scale*.46})
export const casks=[
  barrel('porchWater',[281,446],96,-.4),
  barrel('wellWater',[800,233],91,1.7),
  barrel('barnWater',atBarn(472,-74),96,.55)
]
export const hatchYaw=.48
function fromHatch(radius){
  return atBarn(granary.x+Math.sin(hatchYaw)*radius,granary.z+Math.cos(hatchYaw)*radius)
}
const [x,y]=fromHatch(granary.r+21)
export const siloHatch={id:'siloHatch',kind:'hatch',zone:'yard',x,y,
  height:112,stand:[x+40,y+39],rx:55,ry:74}
export const woodRack={id:'porchWood',kind:'logs',zone:'yard',x:623,y:315,
  height:28,stand:[671,356],rx:55,ry:31}
export const farmFixtures=[...casks,siloHatch,woodRack,penValve]
export function fixtureAt(u,v){
  if(tubAt(u,v))return penValve
  return farmFixtures.find(item=>{
    const dx=Math.abs(u-item.x)/item.rx,dy=Math.abs(v-item.y+vertical*item.height)/item.ry
    return item.kind==='cask'?dx**4+dy**4<1:dx<1&&dy<1
  })
}

// Litres. Each barrel has a separate catchment. A dry spell cannot refill one.
const capacity=120,rinseLitres=1.5
export function catchRain(life,rain,minutes){
  if(!(rain>0&&minutes>0))return
  const water=life.caskLitres??={}
  for(const {id,scale} of casks){
    water[id]=Math.min(capacity,(water[id]??0)+rain*minutes*.44*(scale/96)**2)
  }
}
export const woodBundles=life=>life.porchBundles??3
export function fixtureAction(life,item){
  if(item===penValve)return valveAction(life)
  if(item.kind==='logs')return woodBundles(life)?'stack':'bare'
  if(item.kind==='hatch')return life.livestock?.held==='grain'?'pour':'scoop'
  return (life.caskLitres?.[item.id]??0)>=rinseLitres?'rinse':'dry'
}
export function useFixture(s,p,item,action){
  if(!farmFixtures.includes(item)||p.zone!=='yard'||p.onLoft||p.walking||p.active||p.absent||
     s.ending||Math.hypot(p.x-item.stand[0],(p.y-item.stand[1])/depth)>36)return 'reach'
  const {life}=s
  const current=fixtureAction(life,item)
  if(current!==action)return 'reach'
  if(action==='dry'||action==='bare'||action==='fullTub'||action==='dryTank')return action
  if(handsBusy(p)&&!(action==='pour'&&p.feedCarry==='grain'&&!handsBusy({...p,feedCarry:null})))return 'free'
  if(item===penValve)return turnValve(life,action)
  if(action==='rinse'){
    const stats=s.people[p.id]
    if(stats.cleanliness>=100)return 'clean'
    life.caskLitres[item.id]-=rinseLitres
    stats.cleanliness=Math.min(100,(stats.cleanliness??80)+12)
    return 'washed'
  }
  if(action==='stack'){
    life.porchBundles=woodBundles(life)-1
    s.stock.wood++
    return 'lifted'
  }
  if(action==='pour'){
    if(p.feedCarry!=='grain'||!returnFeed(life,s.day))return 'reach'
  }else if(!takeFeed(life,s.day,'grain'))return 'empty'
  p.feedCarry=life.livestock.held
  return action==='pour'?'returned':'scooped'
}
