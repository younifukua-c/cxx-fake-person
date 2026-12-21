import {effects,supports,invalidTrait} from './trait-contracts.js'
import {draw} from './random.js'

function incompatible(config,key,others){
  return others.some(other=>key===other||config.traits[key].excludes?.includes(other)||config.traits[other].excludes?.includes(key))
}

export function scatter(profile,seed,slot,config){
  const roll=(...fields)=>draw(seed,slot,...fields)
  if(roll('changed')>=config.risk[slot])return []
  const available=Object.keys(config.traits).filter(k=>supports(profile,config.traits[k]))
  // Weighted sampling without replacement. We only consider compatible
  // attributes and don't enumerate combinations.
  const score=k=>-Math.log(1-roll('trait',k))/config.traits[k].weight
  available.sort((a,b)=>score(a)-score(b))
  const result=[]
  for(const k of available){
    if(result.length>=config.limit||result.length&&roll('extra',result.length)>=config.extraChance)break
    if(incompatible(config,k,result))continue
    result.push(k)
  }
  return result
}

export function compose(profile,traits,config){
  const effect={}
  for(const [key,{initial}] of Object.entries(effects)){
    effect[key]=typeof initial==='function'?initial():initial
  }
  const applied=[]
  for(const k of traits){
    const trait=config.traits[k]
    if(!trait)throw Error('未定义的散点 '+k)
    const problem=invalidTrait(trait)
    if(problem)throw Error(k+' '+problem)
    if(incompatible(config,k,applied))throw Error('互斥或重复的散点 '+k)
    applied.push(k)
    if(!supports(profile,trait))throw Error('人物不支持散点 '+k)
    for(const [key,rule] of Object.entries(effects)){
      if(key in trait)effect[key]=rule.merge(effect[key],trait[key],profile)
    }
  }
  return effect
}
