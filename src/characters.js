import night from './stories/night.json' with {type:'json'}
import actions from './stories/actions.json' with {type:'json'}
import {voices} from './story.js'

export {night,actions}
export const profiles={}
const idPattern=/^[a-zA-Z][a-zA-Z0-9_-]*$/
const keys=[...new Set(Object.values(night.cast).flat())]
for(const id of keys){
  if(!idPattern.test(id))throw Error('剧本文件名有误 '+id)
  const {default:profile}=await import('./stories/'+id+'.json',{with:{type:'json'}})
  profiles[id]=profile
  for(const [variant,script] of Object.entries({base:profile.dialogue,...profile.deviations})){
    for(const [topic,line] of Object.entries(script)){
      const add=(entry,suffix)=>{
        if(!entry?.text)return
        entry.clip??=[id,variant,topic,suffix].filter(Boolean).join('-')
        if(!idPattern.test(entry.clip))throw Error(id+' 的音频编号无效 '+entry.clip)
        const previous=voices[entry.clip]
        if(previous&&previous[1]!==entry.text)throw Error(id+' 的音频编号冲突 '+entry.clip)
        voices[entry.clip]=[profile.voice.timbre,entry.text]
      }
      add(line)
      add(line.repeat,'again')
    }
  }
}

// Each draw uses its own address. Adding a character or line never consumes
// another person's random numbers. Seeds are for game replays only.
export function draw(seed,...parts){
  let n=2166136261
  for(const c of [seed,...parts].join('/'))n=Math.imul(n^c.charCodeAt(0),16777619)
  n=Math.imul(n^(n>>>16),0x7feb352d)
  n=Math.imul(n^(n>>>15),0x846ca68b)
  return ((n^(n>>>16))>>>0)/4294967296
}

export function scatter(profile,seed,slot,config=night){
  const roll=(...fields)=>draw(seed,slot,...fields)
  if(roll('changed')>=config.risk[slot])return []
  const available=Object.keys(config.traits).filter(k=>{
    const trait=config.traits[k]
    return (!trait.storyHook||Object.keys(profile.deviations?.[trait.storyHook]||{}).length)
      &&(!trait.facts||trait.facts.every(f=>profile.facts.includes(f)))
  })
  // Weighted sampling without replacement. We only consider compatible
  // attributes and don't enumerate combinations.
  const score=k=>-Math.log(1-roll('trait',k))/config.traits[k].weight
  available.sort((a,b)=>score(a)-score(b))
  const result=[]
  for(const k of available){
    if(result.length>=config.limit||result.length&&roll('extra',result.length)>=config.extraChance)break
    if(result.some(other=>config.traits[k].excludes?.includes(other)||config.traits[other].excludes?.includes(k)))continue
    result.push(k)
  }
  return result
}

export function compose(profile,traits,config=night){
  const effect={fingers:5,stutter:0,reaction:0,hesitation:0,hooks:{}}
  for(const k of traits){
    const trait=config.traits[k]
    if(!trait)throw Error('未定义的散点 '+k)
    effect.fingers=trait.fingers??effect.fingers
    effect.stutter=Math.max(effect.stutter,trait.stutter||0)
    effect.reaction+=trait.reaction||0
    effect.hesitation+=trait.hesitation||0
    const hooks=profile.deviations?.[trait.storyHook]
    if(hooks)for(const [topic,override] of Object.entries(hooks)){
      effect.hooks[topic]={...effect.hooks[topic],...override}
    }
  }
  return effect
}

export function character(slot,options={}){
  const {seed=0}=options
  const names=night.cast[slot]
  const id=options.profile??names[Math.floor(draw(seed,slot,'casting')*names.length)]
  const profile=profiles[id]
  const traits=options.traits??scatter(profile,seed,slot)
  const effect=compose(profile,traits)
  const {identity,appearance,personality,animation}=profile
  const random=(...channel)=>draw(seed,slot,id,...channel)
  const variance=1+(random('tempo')-.5)*.10
  const build=appearance.height/220
  const energy=personality.tempo*personality.fitness*variance
  const gait={
    ...animation,
    length:animation.length*build**.32*(.92+.08*energy),
    stance:animation.stance*(identity.sex==='女'?.96:1),
    offset:animation.offset+random('breath')
  }
  const response=.25/personality.tempo+effect.reaction
  return {id:slot,profileId:id,profile,traits,effect,random,gait,
    name:identity.name,title:identity.title,height:appearance.height,
    offsets:{response},speed:169*energy*Math.sqrt(build),
    nextActivity(schedule,from,cycle,heard){
      const branch=schedule[from].after
      const next=(from+1)%schedule.length
      if(!branch)return next
      const choices=branch.filter(rule=>!rule.heard||heard.has(rule.heard)).map(rule=>{
        const index=schedule.findIndex(job=>job.key===rule.to)
        if(index<0)throw Error(id+' 缺少日程 '+rule.to)
        const preference=personality.likes.includes(schedule[index].action)?1.65:1
        return {index,weight:rule.weight*preference}
      })
      let pick=random('routine',from,cycle)*choices.reduce((total,r)=>total+r.weight,0)
      for(const option of choices){
        pick-=option.weight
        if(pick<0)return option.index
      }
      return next
    },
    action(task,index){
      const action=actions[task]
      const load=action.pace??1
      const interest=personality.likes.includes(task)?1.09:1
      const variation=1+(random('action',task,index)-.5)*.09
      return {pace:load*variation,duration:interest*variation*(action.duration??1)/Math.sqrt(energy),
        stride:action.stride??Math.sqrt(load),pause:effect.hesitation*random('pause',task,index)}
    }}
}
