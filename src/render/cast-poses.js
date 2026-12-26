import {posePreviewPack} from './inspection-preview.js'
// Solve contacts in native rig units before moving the figures to the estate.
// Each cached costume keeps its own clock. Coming back into view must settle
// a previous reach or grip without replaying the missed simulation ticks.
export function castPoses(variant,placeSoup){
  let frame=0
  return (people,cups,visible=()=>true)=>{
    frame++
    const subset=people.filter(visible)
    const carriers=[]
    const t=people[0]?.elapsed
    function pose(p){
      const actor=variant(p)
      const limit=actor.poseFrame===frame-1 ? .12 : 1
      const dt=actor.poseTime==null||t<actor.poseTime ? .12 : Math.min(t-actor.poseTime,limit)
      actor.poseFrame=frame
      actor.poseTime=t
      const meal=actor.update(p,dt,cups)
      posePreviewPack(p,actor.rig)
      if(meal)carriers.push(meal)
      return actor.node
    }
    const figures=subset.map(pose)
    // One partner can be just beyond the viewport. Its palms still define
    // the shared bowl position, but its mesh need not enter the scene.
    if(subset.some(p=>p.transfer)){
      for(const p of people)if(p.transfer&&!subset.includes(p))pose(p)
    }
    if(carriers.length)placeSoup(carriers)
    return {figures,subset}
  }
}
