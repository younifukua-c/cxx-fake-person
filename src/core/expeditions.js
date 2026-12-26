import {draw} from './random.js'
import {shareActivity} from './relationships.js'
import {places,pursuits,members,condition,change,drain} from './provisions.js'

export function tripIssue(s,region,task,crew,mode){
  if(s.guest==='waiting')return 'waiting'
  if(s.ending||!places[region]||!pursuits[task]||!['assist','guard'].includes(mode))return 'invalid'
  if(!crew.length||crew.length>3||new Set(crew).size!==crew.length)return 'crew'
  if(crew.some(id=>!members(s).includes(id)||s.people[id].job==='isolate'))return 'absent'
  if(mode==='guard'&&crew.length<2)return 'guard'
  if(s.explored.includes(region))return 'exhausted'
  if(s.minute+pursuits[task].hours*60>=1440)return 'late'
  if(task==='hunt'&&!s.stock.ammo)return 'ammo'
  if(crew.some(k=>s.people[k].energy<pursuits[task].effort))return 'tired'
  return ''
}
export function travel(s,region,task,crew,mode,choice,work){
  if(tripIssue(s,region,task,crew,mode)||!['steady','risk'].includes(choice))return
  const roll=k=>draw(s.seed,'road',s.day,region,task,k)
  const bonus=places[region].best===task
  const guard=mode==='guard',risk=choice==='risk'
  const group=crew.map(id=>s.people[id])
  const power=group.reduce((n,p,i)=>n+condition(p)*(i===0?1:guard?.16:.45)*(1+((p.strength??50)-50)/180),0)
  const quantity=n=>Math.max(1,Math.round(n*power*(bonus?1.45:1)*(risk?1.4:1)))
  const amount={}
  let lost=false,wound=false
  if(task==='chop')amount.wood=quantity(3+Math.floor(roll('timber')*2))
  if(task==='hunt'){
    s.stock.ammo--
    const marksman=group.some(p=>p.skills.firearms)
    const trail=Math.max(...group.map(p=>p.skills.tracking||0))
    if(roll('deer')<(marksman?.91:.59)+(bonus?.13:0)+trail*.025)amount.food=quantity(4)
    else amount.food=1
  }
  if(task==='search'){
    amount.water=quantity(3);amount.food=quantity(2)
    const find=['seed','med','ammo','hen'][Math.floor(roll('salvage')*4)]
    amount[find]=bonus?2:1
  }
  const matching=work?.region===region&&work.task===task&&work.day===s.day&&work.seed===s.seed
  const extra=choice==='steady'&&crew.includes('zhou')&&matching?work.reward():null
  for(const [item,n] of Object.entries(extra||{}))amount[item]=(amount[item]||0)+n
  const tamper=group.some(p=>p.traits.length)&&roll('loss')<.35+s.day*.035
  if(tamper&&!guard){
    const key=Object.keys(amount)[0]
    amount[key]=Math.ceil(amount[key]/2);lost=true
  }
  if(risk&&roll('injury')<(guard?.11:.37)){
    group[0].health=Math.max(1,group[0].health-18)
    wound=true
  }
  for(const p of group)drain(p,pursuits[task].effort+(risk?7:0),8,12)
  change(s,amount)
  s.explored.push(region)
  s.minute+=pursuits[task].hours*60
  const bonds=[]
  for(let i=1;i<crew.length;i++){
    for(let j=0;j<i;j++){
      const gain=shareActivity(s,task,crew[j],crew[i])
      if(gain)bonds.push(gain)
    }
  }
  return {region,task,crew:[...crew],mode,amount,wound,lost,caught:guard&&tamper,bonds}
}
