import * as T from '/three/three.module.js'
import {placeDetail,solveInRigSpace} from './eye-detail.js'
import {uploadMaps} from './estate-upload.js'

const freeTasks=new Set(['idle','wait','look','listen','chat','watch','patrol','listenDoor'])
const fullDistance=465,leaveDistance=565,limit=2

// Only replace a standing/walking rig when the detailed model can reproduce
// its entire pose. Tools, tableware and furniture keep their contact rig.
function free(p){
  const task=p.active
  if(task&&(!freeTasks.has(task.task)||task.chore||task.homeReach||task.treePick||task.ladder||task.seat))return false
  return !p.absent&&!p.private&&!(p.visibility<.42)&&!p.bed&&!p.seat&&!p.rising&&!p.seatContact&&
    !p.holding&&!p.transfer&&!p.cupMotion&&!p.houseCarry&&!p.exchange&&!p.reserved&&!p.gesture&&
    !p.phonePose&&!p.recovery&&!p.serving&&!p.tidying&&!p.doorAction&&freeTasks.has(p.task)
}

export function nearbyDetails(field,load){
  const entries=new Map(),mounted=new Map(),retry=new Map()
  // Prepare the first residents while the entry screen is still up. Use the
  // actual lighting and fog, without mounting, moving or posing anyone.
  field.prepareNearby=async(people,hero)=>{
    const {renderer,camera,scene}=field
    if(!renderer?.compileAsync||!scene||!hero)return
    const distance=p=>Math.hypot(p.x-hero.x,p.y-hero.y)
    const candidates=people.filter(p=>p!==hero&&!p.absent&&!p.private&&p.zone===hero.zone)
      .sort((a,b)=>distance(a)-distance(b))
    for(const p of candidates){
      const key=p.profile?.appearance?.model
      if(!key)continue
      if(entries.has(key))return
      const person=await load(key)
      const visible=new T.Group()
      person.root.traverseVisible(mesh=>{
        if(!mesh.material)return
        const view=Object.create(mesh)
        view.children=[]
        visible.children.push(view)
      })
      // The nearest rig covers shared shader variants. Do not pin another
      // set of high-resolution maps before the second resident is visible.
      await renderer.compileAsync(visible,camera,scene)
      await uploadMaps(renderer,[visible],new Set())
      entries.set(key,person)
      return
    }
  }
  const where=new T.Vector3()
  let loading=false,count=0
  function begin(){
    count=0
    for(const {root} of mounted.values()){
      if(!root.visible)root.removeFromParent()
      root.visible=false
    }
  }
  function release(key){
    mounted.get(key)?.dispose()
    mounted.delete(key)
  }
  function request(key,t){
    if(loading||t<(retry.get(key)??0))return
    loading=true
    load(key).then(person=>entries.set(key,person)).catch(error=>{
      retry.set(key,t+30)
      console.warn('Resident detail unavailable',key,error)
    }).finally(()=>{loading=false})
  }
  function nearby(node,p,t,props,talking=0){
    const key=p.profile?.appearance?.model
    if(!key||count>=limit||!node.visible||!free(p)||key===field.detail?.subject.profile.appearance.model)return
    const {camera}=field
    let detail=mounted.get(key)
    if(detail?.root.visible)return
    where.copy(node.position)
    where.y+=p.height*.66
    where.applyMatrix4(camera.matrixWorldInverse)
    const depth=-where.z
    if(depth<0||depth>(detail?leaveDistance:fullDistance)*Math.min(2,camera.zoom))return
    const span=depth*Math.tan(camera.fov*Math.PI/360)/camera.zoom
    if(Math.abs(where.x)>span*camera.aspect+63||Math.abs(where.y)>span+p.height*.66)return
    const person=entries.get(key)
    if(!person){request(key,t);return}
    if(detail?.subject!==p){
      release(key)
      detail=placeDetail(field,person,p)
      mounted.set(key,detail)
    }
    const facing=Math.atan2(camera.position.z-node.position.z,camera.position.x-node.position.x)
    detail.pose(()=>{
      person.pose(p,t,talking,false,0,Math.sin(p.heading-facing))
      person.complexion(p.rainExposure??0,-1,p)
      solveInRigSpace(person.root,()=>person.motion(p,t,props))
      person.coat?.userData.fitTrim?.()
      person.shirt?.userData.fitTrim?.()
    })
    detail.update(node)
    count++
    return detail.root
  }
  field.beginNearby=begin
  field.nearby=nearby
  return {release}
}
