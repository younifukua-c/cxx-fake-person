// A trait is data. Each distinct effect defines its value, compatibility and merge rule once.
const additive=()=>({
  initial:0,
  valid:n=>Number.isFinite(n)&&n>=0,
  merge:(total,n)=>total+n
})
export const effects={
  crookedThumb:{
    initial:false,
    valid:value=>value===true,
    accepts:p=>!!p.appearance?.hands&&['left','right'].includes(p.appearance.phoneHand),
    merge:()=>true
  },
  swappedHands:{
    initial:false,
    valid:value=>value===true,
    accepts:p=>!!p.appearance?.hands,
    merge:()=>true
  },
  fingers:{
    initial:5,
    valid:n=>n===6,
    accepts:p=>!!p.appearance?.hands,
    merge:(_,n)=>n
  },
  stutter:{
    initial:0,
    valid:n=>Number.isFinite(n)&&n>0&&n<.42,
    merge:(old,n)=>Math.max(old,n)
  },
  reaction:additive(),
  hesitation:additive(),
  storyHook:{
    initial:()=>({}),
    valid:name=>typeof name==='string'&&!!name.trim(),
    accepts:(p,name)=>{
      const lines=Object.entries(p.deviations?.[name]||{})
      return lines.length>0&&lines.every(([topic,line])=>p.dialogue?.[topic]&&line?.text?.trim())
    },
    merge:(hooks,name,p)=>{
      for(const [topic,line] of Object.entries(p.deviations[name])){
        hooks[topic]={...hooks[topic],...line,hookId:name}
      }
      return hooks
    }
  }
}

const metadata=['label','icon','weight','facts','excludes']
export function invalidTrait(trait){
  if(!Object.keys(effects).some(key=>key in trait))return '缺少表现方式'
  for(const [key,value] of Object.entries(trait)){
    if(metadata.includes(key))continue
    if(!Object.hasOwn(effects,key))return '未知效果 '+key
    if(!effects[key].valid(value))return '无效效果参数 '+key
  }
  for(const key of ['facts','excludes']){
    if(key in trait&&(!Array.isArray(trait[key])||trait[key].some(item=>typeof item!=='string')))return '无效约束 '+key
  }
}

export function supports(profile,trait){
  if(trait.facts?.some(f=>!profile.facts?.includes(f)))return false
  return Object.entries(effects).every(([key,rule])=>
    !(key in trait)||!rule.accepts||rule.accepts(profile,trait[key]))
}
