import villagers from '../stories/neighbours.json' with {type:'json'}
import {draw} from './random.js'
import {canPay,change,clamp} from './provisions.js'
import {adjust} from './relationships.js'
import {remember} from './recollections.js'
import {barnStops} from './barn-space.js'
import {stops} from './room.js'

export const village=new Map(villagers.map(p=>[p.id,p]))
const surnames='周钱孙李赵吴郑王陈林梁张谢蒋余邓叶汪韩潘田魏'
const first='槐柳知自晓长远清星月平承如明云未春怀嘉文南初'
const last='安言青林霜冬溪明华新雪石英江容东岚山海宁生勤'
// Share the job and errand as one authored unit, never a random job paired
// with an unrelated story. Each incoming call has its own random stream.
export function dailyCaller(s){
  const roll=id=>draw(s.seed,'village-phone',s.day,id)
  const pick=(a,key)=>a[Math.floor(roll(key)*a.length)]
  const base=pick(villagers,'route')
  if(roll('origin')<.1)return base
  const name=pick(surnames,'surname')+pick(first,'first')+pick(last,'last')
  return {...base,id:'line'+s.day,name,age:23+Math.floor(roll('age')*49),
    flaw:pick(['check','proud','protect','fuss'],'habit')}
}
export function contacts(s){
  const byId=new Map(village)
  const today=dailyCaller(s)
  for(const row of Object.values(s.life.calls||{}))byId.set(row.person.id,row.person)
  byId.set(today.id,today)
  const first=new Set([s.life.parcel,today.id].filter(id=>byId.has(id)))
  return [...first].map(id=>byId.get(id)).concat([...byId.values()].filter(p=>!first.has(p.id)))
}
export function statusOf(s,id){
  const row=s.life.calls?.[id]
  if(row?.status==='packed'&&s.day>row.day)return 'arrived'
  return row?.status||'new'
}
export function answerCall(s,p,id,accept){
  const person=contacts(s).find(v=>v.id===id)
  if(!person||s.ending||p.zone!=='hall'||p.walking||p.private||p.absent||p.active||
      Math.hypot(p.x-stops.phone[0],p.y-stops.phone[1])>36)return false
  const status=statusOf(s,id)
  if(status!=='new'&&status!=='promised'&&status!=='declined')return false
  if(accept?(s.life.parcel||s.life.plan.sent):(status==='declined'))return false
  const book=s.life.calls??={}
  const row=book[id]??={person,trust:38,resentment:0}
  const broken=status==='promised'
  if(accept){
    s.life.parcel=id
    row.status='promised'
  }else{
    if(broken)delete s.life.parcel
    row.status='declined'
    const harm=broken?(person.flaw==='check'?12:8):person.flaw==='proud'?4:1
    row.trust=clamp(row.trust-harm)
    row.resentment=clamp(row.resentment+harm)
    if(broken)adjust(s,p,'regret',{mood:-3,strain:3})
  }
  row.day=s.day
  remember(s,p.id,null,person.name+'来过电话。'+(accept?'我答应捎一份物资。':broken?'我没能守约。':'我婉拒了。'),'self')
  return true
}
export function parcelAction(s,p){
  const id=s.life.parcel,row=s.life.calls?.[id]
  if(!row||s.ending||p.zone!=='yard'||p.walking||p.private||p.absent||p.active||p.holding||p.serving||
     p.feedCarry||p.cupId||p.onLoft||Math.hypot(p.x-barnStops.parcel.at[0],p.y-barnStops.parcel.at[1])>36)return ''
  const status=statusOf(s,id)
  if(status==='arrived')return 'collect'
  if(status!=='promised'||s.life.plan.sent)return 'transit'
  return canPay(s,{[row.person.need]:1})?'pack':'short'
}
export function deliver(s,p,id,step){
  if(!['pack','collect'].includes(step)||id!==s.life.parcel||parcelAction(s,p)!==step)return false
  const row=s.life.calls[id],n=row.person
  if(step==='pack'){
    change(s,{[n.need]:1},-1)
    s.life.plan.sent=id
    row.status='packed'
    row.day=s.day
    remember(s,p.id,null,'我把给'+n.name+'的包裹放在谷棚，等早班邮车来取。','self')
  }else{
    change(s,{[n.offer]:n.offer==='cash'?12:1})
    delete s.life.parcel
    row.status='received'
    row.trust=clamp(row.trust+(n.flaw==='protect'?12:8))
    row.resentment=clamp(row.resentment-5)
    adjust(s,p,'relief',{mood:4,strain:-2})
    remember(s,p.id,null,n.name+'来信说，'+n.reply,'received')
  }
  return true
}
