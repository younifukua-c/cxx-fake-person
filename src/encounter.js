// Dialogue gates depend exclusively on authored facts, testimony and evidence.
// Substitutions affect the delivered line and never bypass a question gate.
export function newEncounter(spec){
  const {profile,effect}=spec
  const {dialogue,opening,facts}=profile
  const resident=profile.identity.job!=='guest'
  const clues=new Set(),asked=new Set(),noticed=new Set(),history=[]
  const state={clues,asked,seconds:0,patience:0,started:false,over:false}
  function mayAsk(topic){
    const line=dialogue[topic]
    return !!line&&(!line.facts||line.facts.every(k=>facts.includes(k)))&&
      (!line.seen||line.seen.every(k=>clues.has(k)))&&
      (!line.heard||line.heard.every(k=>asked.has(k)))
  }
  function notice(topic){
    if(!topic)return
    if(topic==='screen')clues.add('crack')
    if(topic==='injury')clues.add('scar')
    clues.add(topic)
    noticed.add(topic)
  }
  function topics(){
    const unlocked=Object.keys(dialogue).filter(k=>dialogue[k].heard||dialogue[k].seen)
    const all=[...unlocked,...noticed,...history.slice().reverse().flatMap(a=>a.leads),...opening]
    return [...new Set(all)].filter(k=>mayAsk(k)&&dialogue[k].prompt&&!['sign','price'].includes(k))
      .sort((a,b)=>Number(asked.has(a))-Number(asked.has(b))||
        Number(!!dialogue[b].heard)-Number(!!dialogue[a].heard))
  }
  function say(topic,ambient=false){
    if(state.over||!mayAsk(topic))return
    if(!ambient){
      state.started=true
      const effort=asked.has(topic)?3:noticed.has(topic)?.25:.65
      state.patience+=effort/profile.personality.patience
      if(state.patience>=17)topic='leave'
      else if(asked.has(topic)&&state.patience>=6)topic='annoyed'
    }
    if(topic==='leave'){
      if(resident)state.patience=4
      else state.over=true
    }
    const definition={...dialogue[topic],...effect.hooks[topic]}
    const line=asked.has(topic)&&definition.repeat?{...definition,...definition.repeat}:definition
    const answer={...line,leads:line.leads||[],key:line.clip,topic}
    for(const clue of answer.grants||[])clues.add(clue)
    asked.add(topic)
    history.push(answer)
    return answer
  }
  function wait(dt,busy){
    if(resident||state.over||!state.started)return
    state.seconds+=dt
    if(busy)return
    for(const [at,id] of [[240,'leave'],[96,'last'],[52,'rush'],[23,'wait']]){
      if(state.seconds>=at&&!asked.has(id))return say(id,true)
    }
  }
  return {state,topics,notice,say,wait,history}
}
