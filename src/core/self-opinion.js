import {affinity} from './relationships.js'
import {voiceMode} from './recollections.js'
import {hearAssessment} from './self-knowledge.js'
import {stops} from './room.js'
import {draw} from './random.js'

// Unknown callers and passers-by cannot rate the player. A private question
// is checked once more when the answer is requested, not just on menu open.
export function inPersonOpinion(s,hero,other,key){
  if(!other?.nature||s.people[other.id]?.skills!==other.nature.skills||
     !s.people[other.id].alive||voiceMode(s,hero,other)!=='near')return
  const {honesty,politeness,family,ties}=other.nature
  const affection=Math.max(affinity(s,hero,other),ties[hero.id]?family:0)
  return hearAssessment(s,hero,key,{id:other.id,honesty,politeness,affection})
}

export function neighborOpinion(s,hero,id,key){
  const row=s.life.calls?.[id]
  if(row?.status!=='received'||row.person.id!==id||hero.zone!=='hall'||hero.private||
    hero.active||hero.walking||Math.hypot(hero.x-stops.phone[0],hero.y-stops.phone[1])>36)return
  const {flaw}=row.person
  const base={check:86,proud:69,fuss:49,protect:38}[flaw]??50
  const honesty=base+Math.round(draw(s.seed,'neighbor-honesty',id)*10)
  return hearAssessment(s,hero,key,{id:'town:'+id,honesty,politeness:55,affection:row.trust})
}
