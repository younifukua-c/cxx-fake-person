// Only cut trees cost save space. Untouched forest cells are deterministic.
import {depth} from './country-space.js'
import {fellingCost} from './stamina.js'
import {spendEnergy} from './provisions.js'

export const treesByKind={
  pine:['东部白松',154,4],oak:['北美红橡',286,6],maple:['糖枫',216,5],
  birch:['纸皮桦',110,3],cedar:['北美香柏',248,4],elm:['美洲榆',195,5]
}
const orchardWood={apple:116,pear:139,cherry:98,peach:78,plum:90}
const oldestCut=Math.max(...Object.values(treesByKind).map(([,cycle])=>cycle),...Object.values(orchardWood))
export const woodType=tree=>treesByKind[tree.kind]??[tree.label,orchardWood[tree.species],2]
export function treeGrowth(life,day,tree){
  const cut=life?.timber?.cuts?.[tree.id]??(tree.stump?1:null)
  if(cut==null)return 1
  const age=Math.max(0,day-cut),cycle=woodType(tree)[1]
  if(age<Math.ceil(cycle*.065))return 0
  return Math.min(1,(age/cycle)**.7)
}
export const treeDistance=(p,tree)=>Math.hypot(tree.x-p.x,(tree.y-p.y)/depth)
export function canFell(s,p,tree){
  if(!s.life.timber?.axe||s.life.placed?.axe)return '手里没有斧头'
  if(p.zone!=='yard'||treeDistance(p,tree)>(tree.radius??23)+112)return '靠近树干再挥斧'
  if(treeGrowth(s.life,s.day,tree)<.85)return '让幼树再长一阵'
  if(s.people[p.id].energy<=fellingCost)return '先歇一歇再伐木'
}
export function storeAxe(life,carry){
  life.timber??={cuts:{}}
  life.timber.axe=carry
}
export function fellTree(s,p,tree){
  if(canFell(s,p,tree))return 0
  const [,,logs]=woodType(tree)
  const timber=s.life.timber
  timber.cuts??={}
  // Once even the slowest species has fully regrown its saved override is
  // identical to the original tree. Sweep at most once per active day.
  if(s.day>oldestCut&&timber.lastSweep!==s.day){
    for(const id in timber.cuts)if(s.day-timber.cuts[id]>=oldestCut)delete timber.cuts[id]
    timber.lastSweep=s.day
  }
  timber.cuts[tree.id]=s.day
  timber.revision=(timber.revision??0)+1
  spendEnergy(s.people[p.id],fellingCost)
  s.stock.wood+=logs
  return logs
}
