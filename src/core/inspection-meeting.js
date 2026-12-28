import {areas,door,enterZone,samePlace,sites} from './grounds.js'
import {inReach,placeZone} from './interaction-range.js'
import {inspectionBearing} from './inspection-bearing.js'
import {present,conversationRange} from './recollections.js'
import {walkingArea} from './room.js'
import {feet,walkY} from './walk-plane.js'
import {depth} from './gait.js'

const distance=([x,y],p)=>Math.hypot(p.x-x,(p.y-y)/depth)
const spacing=112,clearance=82,stopSeconds=18,stallSeconds=12
const busy=p=>p.active||p.recovery||p.reserved||p.exchange||p.holding||p.transfer||
  p.serving||p.cupMotion||p.tidying||p.focus||p.reaction||p.rising

// Approach from the near side. The visitor must not take the player's
// spot or land on the far side of the wall beside a facility.
export function approachPoint(viewer,guest,all){
  const area=walkingArea(areas[viewer.zone],viewer)
  const origin=[viewer.x,viewer.y],y=feet(viewer)
  const bearing=Math.atan2((feet(guest)-y)/depth,guest.x-viewer.x)
  for(let i=0;i<16;i++){
    const heading=bearing+(i%2?-1:1)*Math.ceil(i/2)*Math.PI/8
    const x=viewer.x+spacing*Math.cos(heading)
    const point=[x,walkY(x,y+spacing*depth*Math.sin(heading),viewer.zone)]
    if(!area.clear(origin,point))continue
    if(all.some(p=>p!==guest&&p!==viewer&&present(p)&&samePlace(viewer,p)&&distance(point,p)<clearance))continue
    return point
  }
}

// Only a location explicitly chosen by the player creates this errand.
// The conversation, evidence and story clock all belong to the caller.
export function inspectionMeeting(player,visitor,all){
  const viewer=player.person,p=visitor.person
  let meeting

  // A reload drops the uncompleted invitation. Reuse the ordinary escort
  // for anyone outside, or restore the interrupted indoor job at its footpoint.
  function snapshot(data){
    if(!meeting||p.dailyTarget!==meeting.key)return data
    if(data.zone==='yard')data.arriving='porch'
    else data.daily=false
    return data
  }
  function finish(reason){
    const event=meeting
    meeting=null
    if(p.dailyTarget===event.key){
      p.dailyTarget=null
      if(p.walking&&p.goal===event.goal)visitor.stop()
      if(p.zone==='yard')p.arriving='porch'
      else{
        p.daily=false
        if(present(p)&&!busy(p)&&!p.walking)visitor.resume()
      }
    }
    if(reason&&!event.started)event.cancel(reason)
  }
  function travel(){
    const outside=p.zone!==viewer.zone
    // Daily walkers entering the home yield to an outgoing resident.
    meeting.key=outside?'door-'+viewer.zone:'visit-'+meeting.site
    p.dailyTarget=meeting.key
    const point=outside?door[p.zone]:approachPoint(viewer,p,all)
    if(!point)return false
    meeting.goal=visitor.go(point)
    meeting.door=outside
    meeting.stall=0
    return !!meeting.goal
  }
  function meetAt(site,done,cancel=()=>{}){
    const state=p.memory.state
    if(!state.admitted||state.over||!Object.hasOwn(sites,site)||!p.profile.visits?.some(v=>v.site===site&&v.time)||
       !inReach(viewer,site)||!present(p)||!door[p.zone]){
      cancel('left')
      return false
    }
    if(meeting||p.arriving||p.daily||busy(p)){
      cancel('busy')
      return false
    }
    meeting={site,done,cancel}
    p.daily=true
    if(travel())return true
    finish('busy')
    return false
  }
  function step(dt){
    if(!meeting)return
    const event=meeting
    if(event.started){
      // A normal, finite activity. Looking away neither restarts it nor
      // extends the stay. Another action may interrupt it.
      if(p.active!==event.stop||p.dailyTarget!==event.key)finish()
      return
    }
    if(p.dailyTarget!==event.key||!inReach(viewer,event.site)||!present(p)||p.memory.state.over){
      return finish('left')
    }
    if(busy(p)||p.walking&&p.goal!==event.goal)return finish('busy')
    event.stall=p.walking&&p.speed>1?0:event.stall+dt
    if(event.stall>stallSeconds)return finish('busy')
    if(p.walking)return
    if(distance(event.goal,p)>2)return finish('busy')
    if(event.door){
      if(!enterZone({all},visitor,placeZone(event.site)))return
      if(!travel())finish('busy')
      return
    }
    const sight=inspectionBearing(viewer,p)
    if(!sight.visible||sight.distance>conversationRange)return finish('left')
    visitor.face(viewer)
    visitor.perform(p.can('look')?'look':'idle',stopSeconds)
    event.stop=p.active
    event.started=true
    event.done()
  }
  return {meetAt,step,snapshot}
}
