import {jobs,goods,members,drain,prepareTrader,overnight,lossEnding,openingMinute,morningMinute,daytimeNeeds} from './provisions.js'
import {forecast,weatherLoss} from './weather.js'
import {incident} from './inquiry.js'
import {syncCalendar,settleFire} from './temperature.js'

export function estate(world){
  const people={}
  for(const p of world.all){
    const {skills={},equipment=[],personality}=p.profile
    people[p.id]={profile:p.profileId,traits:[...p.traits],skills,armed:equipment.includes('rifle')&&!!skills.firearms,
      courage:personality.drives?.protect??.4,health:100,energy:88,full:74,water:72,
      job:'rest',home:p.id!=='gu',alive:true,rations:true}
  }
  const stock=Object.fromEntries(Object.entries(goods).map(([id,item])=>[id,item.start]))
  const s={seed:world.seed,day:1,minute:openingMinute,people,stock,guest:'waiting',land:[],cases:[],explored:[],
    clock:false,watch:'hall',ending:'',journal:[],discoveries:['prologue','ratio','keeper']}
  prepareTrader(s)
  return s
}
export function discover(s,...ids){
  for(const id of ids)if(!s.discoveries.includes(id))s.discoveries.push(id)
}
export function record(s,entry){
  s.journal.unshift({day:s.day,...entry})
  s.journal.length=Math.min(s.journal.length,80)
}
export function decision(s,result){
  if(s.guest!=='waiting'||!['admit','refuse','leave'].includes(result))return false
  s.guest=result
  if(result==='admit'){
    s.people.gu.home=true;s.stock.cash+=90
    discover(s,'ranger','shelter')
  }else if(result==='refuse')discover(s,'shut')
  else if(s.life)s.life.gate=false
  record(s,{kind:result})
  return true
}
export function advance(s,minutes){
  if(s.ending||!Number.isFinite(minutes)||minutes<=0)return
  const next=Math.min(1439,s.minute+minutes)
  const {food,water}=daytimeNeeds(next-s.minute)
  s.minute=next
  if(s.life)settleFire(s)
  // The clock governs hunger and thirst. Movement, work and rest own energy.
  for(const id of members(s))drain(s.people[id],0,food,water)
}
export function dawn(s,order){
  if(s.ending)return
  if(order&&(order.day!==s.day||order.from!==s.minute))return
  // A visitor left outside departs overnight. No lodging fee, claim of a
  // refusal, or discovery about the latch the player never examined.
  if(s.guest==='waiting')decision(s,'leave')
  const before={...s.stock}
  const weather=weatherLoss(s)
  const detail=incident(s,order)
  const lines=overnight(s,order)
  const delta=Object.fromEntries(Object.keys(before).filter(k=>s.stock[k]!==before[k]).map(k=>[k,s.stock[k]-before[k]]))
  const result={...detail,lines,delta,weather,routine:s.lastNight.records.zhou}
  s.cases.unshift(result)
  for(const row of lines)if(row.amount&&jobs[row.job].skill)discover(s,jobs[row.job].skill)
  if(detail.outcome!=='quiet')discover(s,'incident')
  if(detail.outcome==='damage')discover(s,'spoiled')
  if(detail.outcome==='counter')discover(s,'defence')
  if(!s.people.zhou.alive)s.ending=detail.dead==='zhou'?'death':lossEnding(s.people.zhou)
  if(!s.ending&&s.day===1)discover(s,'dawn')
  if(s.land.length===3&&lines.some(line=>line.amount))discover(s,'harvest')
  record(s,{kind:'night',outcome:detail.outcome,amount:delta})
  s.day++;s.minute=morningMinute(s);s.explored=[]
  prepareTrader(s)
  if(s.life)syncCalendar(s)
  s.weather=forecast(s)
  if(s.ending)discover(s,s.ending)
  return result
}
export function depart(s){
  if(s.ending||s.day<7)return false
  s.ending=members(s).some(k=>s.people[k].traits.length&&s.people[k].job!=='isolate')?'stowaway':'rescue'
  discover(s,s.ending)
  return true
}
