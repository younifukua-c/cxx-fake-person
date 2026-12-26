import {W,H,clamp,lens} from './lens.js'
import {onEstate,worldLimits} from '../core/property-space.js'
import {barnOffset} from '../core/barn-ladder.js'
import {depth} from '../core/country-space.js'

function focus(p){
  if(!p.onLoft&&!p.active?.ladder)return onEstate(p.zone,p.x,p.y)
  const [dx,h,dz]=barnOffset(p)
  return onEstate(p.zone,p.x+dx,p.y+dz*depth-h*Math.sqrt(1-depth*depth))
}

// Keep the distant view local. Panning still covers the full property.
export const minEstateScale=1.56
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
  function constrain(){
    x=clamp(x,W-worldLimits.right*scale,-worldLimits.left*scale)
    y=clamp(y,H-worldLimits.bottom*scale,-worldLimits.top*scale)
  }
  function frame(){
    if(!hero)return classic.frame()
    const hall={x,y,scale},yard=shift('yard',x,y,scale)
    return {...(hero.zone==='hall'?hall:yard),hall,yard,shot:'lodge'}
  }
  function point(u,v){
    const f=frame()
    return [(u-f.x)/f.scale,(v-f.y)/f.scale]
  }
  function pan(dx,dy){
    if(!hero)return classic.pan(dx,dy)
    follow=false
    x+=dx;y+=dy;constrain()
  }
  function zoom(factor,u,v){
    if(!hero)return classic.zoom(factor,u,v)
    const next=clamp(scale*factor,minEstateScale,5)
    if(next===scale)return
    x=u-(u-x)*next/scale
    y=v-(v-y)*next/scale
    scale=next;follow=false;constrain()
  }
  function step(dt){
    if(!hero)return
    const moving=hero.walking||!!hero.active?.ladder
    if(moving&&!walking){
      returning=!follow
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
      const delta=Math.min(top,foot)-(y+v*scale)
      if(delta>0)y+=delta*(1-Math.exp(-dt*6))
      constrain()
      return
    }
    if(!follow||!walking)return
    const [u,v]=focus(hero)
    // Follow the body only at the edge of the frame. Turning, stopping or
    // redirecting a walk inside the frame must not yank the view around.
    const px=x+u*scale,py=y+v*scale
    const top=Math.min(H*.62,H*.13+(hero.height||220)*scale)
    const k=1-Math.exp(-dt*7)
    const trail=hero.zone==='yard'&&hero.x>1650
    const travel=Math.max(0,dt)*Math.max(650,scale*(trail?1080:480))
    const margin=trail?.4:.22
    x+=clamp((clamp(px,W*margin,W*(1-margin))-px)*k,-travel,travel)
    y+=clamp((clamp(py,top,H*.79)-py)*k,-travel,travel)
    // Ease back from a manually panned view before enforcing the outer
    // limits. Once framed, even an accelerated walk stays in the viewport.
    const tx=clamp(x,W*margin*.66-u*scale,W*(1-margin*.66)-u*scale)
    const ty=clamp(y,top-v*scale,H*.855-v*scale)
    if(x===tx&&y===ty)returning=false
    if(!returning){x=tx;y=ty}
    constrain()
  }
  function cut(id){
    if(!hero)return classic.cut(id)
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
  return {connect,step,frame,pan,zoom,point,cut,homestead}
}
