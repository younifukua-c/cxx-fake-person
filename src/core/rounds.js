import scenes from '../stories/scenes.json' with {type:'json'}

// Only the location changes. Keep the same person, active effects and testimony.
export function routeFor(profile){
  return (profile.visits||[]).map(visit=>{
    const scene=scenes[visit.location]
    const portrait=scene?.portraits[profile.appearance.model]
    if(!portrait)throw Error('地点缺少同一人物的镜头 '+visit.location+' / '+profile.appearance.model)
    return {...visit,portrait,label:scene.label}
  })
}

export function patrol(person,completed=0){
  const {profile,memory}=person
  if(!memory.state.admitted||memory.state.over)return
  const itinerary=routeFor(profile)
  if(!itinerary.length)return
  const stops=itinerary.filter(item=>item.time)
  const at=location=>itinerary.find(item=>item.location===location)
  let index=completed-1,visit
  const current=()=>visit
  // A scheduled encounter is optional. Browsing a place never advances it.
  function availableAt(site){
    const next=stops[index+1]
    if(next?.site===site&&!person.arriving&&!person.absent&&!memory.state.over)return next
  }
  const topics=()=>current().topics.filter(topic=>memory.mayAsk(topic))
  function enter(destination){
    if(!destination||!itinerary.includes(destination))return
    if(destination===stops[index+1])index++
    visit=destination
    memory.notice(visit.location)
    return memory.say(visit.opening,true)
  }
  function examine(x,y){
    const clue=Object.entries(current().portrait.evidence||{}).find(([,box])=>
      x>=box[0]&&x<=box[2]&&y>=box[1]&&y<=box[3])?.[0]
    return observe(clue)
  }
  function observe(clue){
    if(!clue||!Object.hasOwn(current().portrait.evidence||{},clue))return []
    memory.notice(clue)
    return topics().filter(t=>profile.dialogue[t].seen?.includes(clue))
  }
  return {at,current,availableAt,enter,topics,examine,observe,get completed(){return index+1},get next(){return stops[index+1]}}
}
