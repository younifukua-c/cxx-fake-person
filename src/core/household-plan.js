import {draw} from './random.js'
import {earlyRoutine} from './aging.js'
import {members} from './provisions.js'

const mealNames=['早饭','午饭','晚饭']
const recipes=[
  [{dish:'小米粥和煎蛋',moisture:1},{dish:'葱油面',moisture:.86}],
  [{dish:'土豆炖肉',moisture:.96},{dish:'野菜饺子',moisture:.78}],
  [{dish:'杂粮焖饭',moisture:.64},{dish:'萝卜炖鸡',moisture:1}]
]
export const roll=(s,...keys)=>draw(s.seed,'house-life',s.day,...keys)
export const residents=(s,world)=>members(s).map(id=>world.people[id].person).filter(p=>!p.absent)

export function dayPlan(s,world){
  const people=residents(s,world),wake={}
  for(const p of people){
    const start=353-Math.round(23*earlyRoutine(p))
    wake[p.id]=start+Math.floor(roll(s,p.id,'rise')*49)
  }
  const meals=mealNames.map((name,i)=>{
    const dish=Math.floor(roll(s,'recipe',i)*2)
    const minutes=Math.min(120,[40,67,58][i]+dish*21+Math.floor(roll(s,'cook',i)*34))
    return {name,...recipes[i][dish],minutes,start:[368,655,995][i]+Math.floor(roll(s,'start',i)*16),ate:[]}
  })
  return {day:s.day,wake,meals,washed:[],queue:[],outing:420+Math.floor(roll(s,'return')*46),
    helped:[],visits:{},breaks:{},airUntil:0}
}
