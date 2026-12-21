import {draw} from './random.js'
import {places} from './provisions.js'

// Optional hands-on work is possible when the keeper visits a site's specialty.
// Inputs are normalized positions. The browser supplies no resource quantities.
export function practice(s,plan){
  if(!plan.crew.includes('zhou')||places[plan.region]?.best!==plan.task)return null
  const {task}=plan
  const {day,seed}=s
  const roll=(key,i)=>draw(seed,day,'fieldwork',task,key,i)
  const rounds=task==='chop'?3:task==='hunt'?1:2
  const spread=task==='chop'?.14:.105
  const taps=[]
  function target(){return .26+.48*roll('aim',taps.length)}
  function mark(value){
    if(taps.length>=rounds)return false
    if(task==='search'){
      if(![0,1,2].includes(value)||taps.includes(value))return false
      taps.push(value)
    }else{
      if(!Number.isFinite(value)||value<0||value>1)return false
      taps.push(Math.abs(value-target())<=spread)
    }
    return true
  }
  function reward(){
    if(taps.length!==rounds)return
    const hits=taps.filter(Boolean).length
    if(task==='chop')return hits?{wood:hits}:{}
    if(task==='hunt')return hits?{food:3}:{}
    const found={}
    for(const index of taps){
      const pool=[['water','food'],['med','seed'],['ammo','wood']][index]
      const item=pool[Number(roll('cache',index)<.45)]
      found[item]=1
    }
    return found
  }
  return {day,seed,task,rounds,spread,taps,target,mark,reward}
}
