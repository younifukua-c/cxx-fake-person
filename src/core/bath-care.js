import {familyBasin} from './wash-layout.js'
import {handsBusy} from './drinking.js'
import {kitchenLayout} from './kitchen-layout.js'

// One press of the dispenser is one dose. Household products persist
// across days. The daily washing record tracks only who used each one.
const supply={shampoo:32,gel:40}
const care={
  rinse:{minutes:9,clean:48,uses:[],label:'正在冲洗',result:'冲了个澡。'},
  hair:{minutes:12,clean:58,uses:['shampoo'],label:'正在洗头',result:'洗过头了。'},
  bathe:{minutes:18,clean:82,uses:['gel'],label:'正在泡澡',result:'泡了个澡。'},
  full:{minutes:24,clean:100,uses:['shampoo','gel'],label:'正在沐浴',result:'洗过头也洗过澡了。'}
}
export const bathing=mode=>Object.hasOwn(care,mode)
export const bathMode=mode=>bathing(mode)?care[mode]:null
const bottles=room=>room==='primary'?'primaryToiletries':'toiletries'
export const doses=(life,key,room)=>life[bottles(room)]?.[key]??supply[key]
export const missingDose=(life,mode,room)=>bathMode(mode)?.uses.find(key=>doses(life,key,room)<1)
export function finishBath(life,stats,record,mode,minute,room){
  const ritual=bathMode(mode)
  if(!ritual||missingDose(life,mode,room))return false
  for(const key of ritual.uses){
    const count=doses(life,key,room)
    ;(life[bottles(room)]??={})[key]=count-1
  }
  stats.cleanliness=Math.min(100,stats.cleanliness+ritual.clean)
  record.bath=minute
  if(ritual.uses.includes('shampoo'))record.hair=minute
  return true
}

export function washAtBasin(s,p,place,mode){
  const at=place==='familyBasin'?familyBasin.at:place==='basin'?kitchenLayout.sink:null
  const stats=s.people[p.id],plan=s.life.plan
  if(place==='familyBasin'&&(plan.primary||plan.primaryQueue?.length))return false
  if(!at||!stats?.alive||!stats.home||p.zone!=='hall'||p.absent||p.private||p.walking||
    p.recovery||handsBusy(p)||mode!=='hands'&&!(place==='familyBasin'&&mode==='face')||
    Math.hypot(p.x-at[0],p.y-at[1])>6)return false
  if(!plan.washed.includes(p.id))plan.washed.push(p.id)
  const record=(plan.hygiene??={})[p.id]??={}
  record.wash=s.minute
  record.basin=place
  stats.cleanliness=Math.min(100,stats.cleanliness+(mode==='face'?68:42))
  return true
}
