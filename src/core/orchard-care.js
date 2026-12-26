import {fruitTrees,treeById} from './orchard-branches.js'

// Root reserves change slowly. Soil film and beads on leaves stay separate.
// These capacities tune gameplay in millilitres, not horticultural guidance.
const initial=Object.freeze({moisture:72,dryDays:0})
const rootCapacity=10000
const dailyLoss={apple:9,pear:8,cherry:10,peach:12,plum:10}
export const roots=(life,id)=>life?.rootZone?.trees[id]??initial
function soil(life,id,day){
  const zone=life.rootZone??={day,trees:{}}
  return zone.trees[id]??={...initial}
}
export function setMoisture(life,id,day,value){
  if(!treeById.has(id)||!Number.isFinite(value))return false
  soil(life,id,day).moisture=Math.min(100,Math.max(0,value))
  return true
}
export function advanceRoots(life,day,rain,seconds){
  if(!Number.isInteger(day)||!(seconds>0))return
  const zone=life.rootZone??={day,trees:{}}
  const nights=Math.max(0,day-zone.day)
  if(!nights&&!(rain>0))return
  zone.day=Math.max(zone.day,day)
  for(const tree of fruitTrees){
    const root=soil(life,tree.id,day)
    for(let i=0;i<Math.min(16,nights);i++){
      // Last day's rain and watering affect this dawn's fruit set.
      root.dryDays=Math.min(4,Math.max(0,root.dryDays+(root.moisture<15?1:-1)))
      root.moisture=Math.max(0,root.moisture-(dailyLoss[tree.species]??10))
    }
    if(rain>0)root.moisture=Math.min(100,root.moisture+rain*seconds*.42)
  }
}
export function lostToDrought(life,fruit){
  const stress=roots(life,fruit.treeId).dryDays
  return stress>=2&&(fruit.phase%4)<stress-1
}
export function roomForWater(life,id,cup){
  if(!treeById.has(id)||!Number.isFinite(cup?.ml)||cup.ml<=0)return 0
  return Math.min(cup.ml,Math.floor((100-roots(life,id).moisture)*rootCapacity/100+1e-6))
}
export function irrigate(life,day,id,cup){
  const ml=roomForWater(life,id,cup)
  if(ml<=0)return 0
  const root=soil(life,id,day)
  root.moisture=Math.min(100,root.moisture+ml*100/rootCapacity)
  cup.ml-=ml
  return ml
}
