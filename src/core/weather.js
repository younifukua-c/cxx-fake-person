import hazards from '../stories/hazards.json' with {type:'json'}
import {draw} from './random.js'
import {canPay,change,members,checkExhaustion} from './provisions.js'
import {capEnergy} from './stamina.js'
import {dateOn} from './estate-calendar.js'

export {hazards}

// Draw once for each two-day window, cycling the deck before reusing a card.
export function forecast(s){
  if(s.day%2||s.ending)return
  const ids=Object.keys(hazards)
  const turn=s.day/2-1,block=Math.floor(turn/ids.length)
  const rank=id=>draw(s.seed,'weather',block,id)
  const id=ids.sort((a,b)=>rank(a)-rank(b))[turn%ids.length]
  // A warm-season cold front passes without a freezing night. Preserve
  // the deck position so the remaining hazards and their seeds do not move.
  const {month}=dateOn(s.day)
  if(id==='frost'&&month>=5&&month<=9)return
  return {id,prepared:false}
}
export function prepare(s){
  const h=s.weather
  if(!h||h.prepared||s.ending)return false
  const {cost}=hazards[h.id]
  if(!canPay(s,cost))return false
  change(s,cost,-1)
  h.prepared=true
  return true
}
export function weatherLoss(s){
  const h=s.weather
  if(!h)return
  if(h.prepared)return {...h}
  const rule=hazards[h.id],loss={}
  for(const [key,n] of Object.entries(rule.loss||{})){
    loss[key]=Math.min(n,s.stock[key])
    s.stock[key]-=loss[key]
  }
  if(rule.fatigue)for(const id of members(s)){
    const p=s.people[id]
    p.energy-=rule.fatigue
    capEnergy(p)
    p.health=Math.max(1,p.health-rule.chill)
    checkExhaustion(p)
  }
  return {...h,loss}
}
