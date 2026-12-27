import {W,H,clamp,lens} from './lens.js'
import {onEstate,worldLimits} from '../core/property-space.js'
import {barnOffset} from '../core/barn-ladder.js'
import {depth} from '../core/country-space.js'
import {turnPlane,planLocal,planPoint} from '../core/plan-angle.js'
import {feet} from '../core/walk-plane.js'
import {closeBodyScale,planBodyHeight} from './plan-body-hit.js'
import {yardLevel} from './estate-grade.js'

const vertical=Math.sqrt(1-depth*depth)
function focus(p,close=false){
  if(!p.onLoft&&!p.active?.ladder)return onEstate(p.zone,p.x,close?feet(p):p.y)
  const [dx,h,dz]=barnOffset(p)
  return onEstate(p.zone,p.x+dx,p.y+dz*depth-h*vertical)
}

// Keep the distant view local. Panning still covers the full property.
export const minEstateScale=1.56
// A 100-unit hand on the 1100-unit rig spans about 320 stage pixels.
export const maxEstateScale=16
const dailyScale=minEstateScale
const shift=(zone,x,y,scale)=>{
  const [u,v]=onEstate(zone,0,0)
  return {x:x+u*scale,y:y+v*scale,scale}
}

// One fixed projection for the whole property. Local position changes at
// the threshold, but the view, scale and cursor anchor live in world space.
export function manorCamera(){
  const classic=lens()
  let hero=null,x=0,y=0,scale=1,follow=true,walking=false,returning=false
  let angle=0,goal=0,wheel,pivot,walkingLift=0
  const turnSize=Math.PI/4,cycle=2*Math.PI
  // A hand may be the only visible part of a character. Turning around
  // the floor below that pixel would move it multiple screens away.
  function detailPivot(){
    if(follow)return
    const [u,v]=wheel??[W/2,H/2]
    const height=planBodyHeight(u,v)
    if(!Number.isFinite(height))return
    const lift=(height-(hero.zone==='yard'?yardLevel:0))*vertical
    return [...planLocal(frame(),u,v,lift),lift]
  }
  function turn(direction,reduced=false){
    if(!hero)return
    // Retain the same physical point through consecutive turns, even when
    // a profile brings that fingertip exactly onto the silhouette edge.
    pivot??=detailPivot()
    if(direction)goal+=turnSize*Math.sign(direction)
    else goal=Math.round(angle/cycle)*cycle
    if(reduced)rotate(1)
  }
  function settle(){
    const step=Math.round(goal/turnSize)%8
    angle=goal=step?step*turnSize:0
  }
  function rotate(dt){
    // A manual pan chooses a point on the floor. In follow mode use the
    // walker's feet instead, so a half turn cannot put their head offscreen.
    const ground=follow?focus(hero,scale>=closeBodyScale):pivot
    if(follow){
      const [u,v]=onEstate(hero.zone,0,0)
      ground[0]-=u;ground[1]-=v
    }
    const before=ground&&planPoint(frame(),...ground)
    angle+=(goal-angle)*(1-Math.exp(-dt*14))
    if(Math.abs(goal-angle)<.001)settle()
    if(!before)return
    const after=planPoint(frame(),...ground)
    const [dx,dy]=turnPlane(before[0]-after[0],before[1]-after[1],-angle)
    x+=dx;y+=dy
    constrain()
  }
  function constrain(){
    x=clamp(x,W-worldLimits.right*scale,-worldLimits.left*scale)
    y=clamp(y,H-worldLimits.bottom*scale,-worldLimits.top*scale)
  }
  function frame(){
    if(!hero)return classic.frame()
    const hall={x,y,scale},yard=shift('yard',x,y,scale)
    if(angle){
      for(const f of [hall,yard]){
        f.cx=(W/2-f.x)/scale
        f.cy=(H/2-f.y)/scale
        f.angle=angle
      }
      const rise=yardLevel*vertical
      if(hero.zone==='yard')hall.rise=-rise
      else yard.rise=rise
    }
    return {...(hero.zone==='hall'?hall:yard),hall,yard,shot:'lodge'}
  }
  function point(u,v){
    const f=frame()
    return planLocal(f,u,v)
  }
  function pan(dx,dy){
    if(!hero)return classic.pan(dx,dy)
    wheel=pivot=undefined
    follow=false
    if(angle)[dx,dy]=turnPlane(dx,dy,-angle)
    x+=dx;y+=dy;constrain()
  }
  function zoom(factor,u,v){
    if(!hero)return classic.zoom(factor,u,v)
    const next=clamp(scale*factor,minEstateScale,maxEstateScale)
    if(next===scale)return
    pivot=undefined
    wheel=[u,v]
    if(angle)[u,v]=turnPlane(u-W/2,v-H/2,-angle).map((d,i)=>d+(i?H:W)/2)
    x=u-(u-x)*next/scale
    y=v-(v-y)*next/scale
    scale=next;follow=false;constrain()
    if(angle!==goal)pivot=detailPivot()
  }
  // When walking resumes at close range, keep the visible part of the
  // body in view. Following just the soles would drag a face down to boots.
  function walkingHeight(){
    if(scale<closeBodyScale)return 0
    const [px,py]=planPoint(frame().hall,...focus(hero,true))
    const body=(hero.height||220)*vertical
    if(px<0||px>W||py<0||py>H+body*scale)return body*.5
    return clamp((py-H*.62)/scale,0,body)
  }
  function step(dt){
    if(!hero)return
    if(angle!==goal)rotate(dt)
    const climbing=hero.active?.treeClimb
    const moving=hero.walking||!!hero.active?.ladder||!!climbing
    if(moving&&!walking){
      returning=!follow
      pivot=undefined
      walkingLift=walkingHeight()
      follow=true
    }
    walking=moving
    // Keep the picker above the upper HUD even when the walking anchor
    // stays on the ground. Manual panning immediately releases the camera.
    const climb=hero.active?.treePick?.lift
    if(follow&&climb&&!walking){
      const [,v]=onEstate(hero.zone,hero.x,hero.y)
      const top=H*.145+(climb+(hero.height||220))*.9*scale
      const foot=H*.87+Math.max(0,climb*scale*.9-H*.23)
      const delta=Math.min(top,foot)-planPoint(frame().hall,focus(hero)[0],v)[1]
      if(delta>0){
        const [dx,dy]=turnPlane(0,delta*(1-Math.exp(-dt*6)),-angle)
        x+=dx;y+=dy
      }
      constrain()
      return
    }
    if(!follow||!walking)return
    const [u,v]=focus(hero,scale>=closeBodyScale)
    // Follow the body only at the edge of the frame. Turning, stopping or
    // redirecting a walk inside the frame must not yank the view around.
    const [px,py]=planPoint(frame().hall,u,v,walkingLift+(climbing?.lift??0)*vertical)
    const top=Math.min(H*.62,H*.13+(hero.height||220)*scale)
    const k=1-Math.exp(-dt*7)
    const trail=hero.zone==='yard'&&hero.x>1650
    const travel=Math.max(0,dt)*Math.max(650,scale*(trail?1080:480))
    const margin=trail?.4:.22
    let dx=clamp((clamp(px,W*margin,W*(1-margin))-px)*k,-travel,travel)
    let dy=clamp((clamp(py,top,H*.79)-py)*k,-travel,travel)
    // Ease back from a manually panned view before enforcing the outer
    // limits. Once framed, even an accelerated walk stays in the viewport.
    const tx=clamp(dx,W*margin*.66-px,W*(1-margin*.66)-px)
    const ty=clamp(dy,top-py,H*.855-py)
    if(dx===tx&&dy===ty)returning=false
    if(!returning){dx=tx;dy=ty}
    if(angle)[dx,dy]=turnPlane(dx,dy,-angle)
    x+=dx;y+=dy
    constrain()
  }
  function cut(id){
    if(!hero)return classic.cut(id)
    angle=goal=0
    wheel=pivot=undefined
    walkingLift=0
    scale=id==='carve'?2.9:id==='spear'?2.15:dailyScale;follow=true;returning=false
    const [u,v]=focus(hero)
    // Leave room under the top-left weather readout in the sitting room.
    // Keep the hand/tool frame centred on the bank.
    const indoor=hero.zone==='hall'
    x=W*(indoor?.52:.5)-u*scale
    y=H*(indoor?.59:.54)-(v-(id==='carve'?62:72))*scale
    constrain()
  }
  function homestead(){
    if(hero)cut('lodge')
  }
  function connect(p){
    hero=p;walking=false;cut('lodge')
  }
  return {connect,step,frame,pan,zoom,point,cut,homestead,turnPlan:turn}
}
