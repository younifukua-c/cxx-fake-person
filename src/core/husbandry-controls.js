import {penWater,penCapacity} from './pen-water.js'
import {animal,herd,setAnimal} from './animal-needs.js'

const labels={hunger:'饥饿',thirst:'口渴',health:'健康'}
const vessels={tank:'蓄水桶',tub:'饮水槽'}
export function husbandryRows(life){
  const water=penWater(life)
  const rows=Object.entries(vessels).map(([id,label])=>({
    key:'pen:'+id,group:'畜栏供水',label,value:water[id],min:0,max:penCapacity[id],step:.1,unit:'升'
  }))
  for(const {id,name} of herd){
    const state=animal(life,id)
    const group='畜栏 · '+name+(state.health<=0?' · 已死亡':'')
    for(const [key,label] of Object.entries(labels))rows.push({
      key:'animal:'+id+':'+key,group,label,min:0,max:100,step:1,value:Math.round(state[key]),unit:'%'
    })
  }
  return rows
}
export function editHusbandry(life,row,value){
  const [kind,id,key]=row.key.split(':')
  if(kind==='animal')return setAnimal(life,id,key,value)
  if(kind!=='pen'||!Object.hasOwn(vessels,id)||!Number.isFinite(value))return false
  const state=life.penWater={...penWater(life),[id]:Math.max(0,Math.min(penCapacity[id],value))}
  if(state.tank===0||state.tub===penCapacity.tub)state.open=false
  return true
}
