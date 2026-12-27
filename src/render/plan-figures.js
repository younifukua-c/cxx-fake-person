import {planSurface} from './plan-surface.js'
import {yieldToFrame} from './estate-upload.js'

const daily=new WeakMap()

export function residentPhoto(node,photo,p){
  return daily.get(node)?.resident?.portrait(photo,p)
}

// A contact skeleton may continue solving a stove or a paired reach, but
// the camera must never choose which head, jacket or hands belong to it.
export function registerDailyRig(node,rig,hands){
  const source={rig,hands}
  daily.set(node,source)
  return person=>source.pose?.(person)
}

async function fit(source,key,scene,renderer,camera){
  if(key==='zhou'){
    const {playerHands}=await import('./plan-player-hands.js')
    source.pose=await playerHands(source.rig,source.hands)
    return
  }
  const {fitResident}=await import('./plan-resident.js')
  source.resident=await fitResident(scene,renderer,camera,key)
}

export function planFigures(scene,load=fit){
  const surface=planSurface(),active=new Set(),owners=new Map()
  let queue=Promise.resolve()
  function prepare(renderer,camera,nodes,people){
    for(const [i,node] of nodes.entries()){
      const source=daily.get(node)
      if(!source||source.pending||source.resident||source.pose||performance.now()<source.retry)continue
      const key=people[i].profile.appearance.model
      source.pending=true
      queue=queue.then(async()=>{
        try{
          await yieldToFrame()
          await load(source,key,scene,renderer,camera)
        }catch(error){
          source.retry=performance.now()+30000
          console.warn('Unable to fit daily figure',key,error)
        }finally{source.pending=false}
      })
    }
    return queue
  }

  function pose(renderer,camera,scale,nodes,people,time,props){
    owners.clear()
    for(const resident of active)resident.hide()
    active.clear()
    // A later identity swap gets its own model. The opening roster was
    // already fitted in prepare(), before the first playable frame.
    prepare(renderer,camera,nodes,people)
    const visible=nodes.slice()
    for(const [i,node] of nodes.entries()){
      const p=people[i],source=daily.get(node)
      if(!node.visible||!source||p.private&&!p.bed)continue
      if(source.resident){
        visible[i]=source.resident.show(node,source.rig,p,time,props)
        active.add(source.resident)
      }
      if(scale>0&&!(p.visibility<.42))owners.set(visible[i],p)
    }
    return visible
  }
  function capture(renderer,camera,scale){
    surface(renderer,scene,camera,scale,owners)
  }
  return {prepare,pose,capture}
}
