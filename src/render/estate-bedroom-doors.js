import {Matrix4} from '/three/three.module.js'
import {mainPassage,sparePassage} from '../core/bedroom-passages.js'
import {primaryPassage} from '../core/primary-bath.js'
import {pocketGrip,projectGrip,recordGrips} from './door-positions.js'
import {feet} from '../core/walk-plane.js'
import {passageStatus} from '../core/room-sight.js'
import {centimeters,wallHeight as crown} from '../core/home-scale.js'
import {ground,group} from './estate-craft.js'

const walnut=0x67412c,oak=0x91603d,edge=0xb98656
const sides=[-1,1]
const track=centimeters(205)+1.5
const leafTop=track-2,jambHeight=leafTop-18
const doorIds=new Map([[mainPassage,'familyDoor'],[sparePassage,'twinDoor'],[primaryPassage,'primaryDoor']])
const {inset,height:gripHeight,out:gripDepth}=pocketGrip

// Two slim, panelled leaves run inside the partition. No swing sweeps
// across a bed, the butcher block or a person waiting on the other side.
export function pocketPanel(a,parent,side,width){
  const p=group(parent,side*width/2,0,0),{beam}=a
  p.name=side<0?'Left pocket door':'Right pocket door'
  const leaf=beam(p,'wood',walnut,0,(leafTop+2)/2,0,width-.8,leafTop-2,5)
  if(leaf)p.userData.beamStops=[leaf]
  for(const face of sides){
    for(const [y,h] of [[15,26],[114,16],[leafTop-8,16]])
      beam(p,'wood',oak,0,y,face*3.3,width-.9,h,2)
    for(const [y,h] of [[67,78],[(122+leafTop-16)/2,leafTop-16-122]]){
      for(const sign of sides){
        beam(p,'wood',oak,sign*(width/2-5),y,face*3.3,9,h,2)
        beam(p,'wood',edge,sign*(width/2-10.3),y,face*3,1.5,h,1.6)
        beam(p,'wood',edge,0,y+sign*(h/2-1),face*3,width-20,2,1.6)
      }
      beam(p,'wood',0x794b2f,0,y,face*2.6,width-26,h-7,1.8)
    }
    const catchX=-side*(width/2-inset)
    beam(p,'brass',0xb98b4d,catchX,gripHeight,face*4.7,5.8,18,1.4)
    beam(p,'iron',0x372a22,catchX,gripHeight,face*gripDepth,3.6,13,.5)
    beam(p,'brass',0xcf9d5b,catchX+side*1.6,gripHeight,face*5.9,.75,13,.7)
  }
  return p
}

// The en suite is seen almost edge on. A hinged brass bail stands clear
// of the reveal, then folds flat before the panel enters the pocket.
function foldingPull(a,leaf,side,half){
  const pivot=group(leaf,-side*(half/2-inset),gripHeight,6)
  pivot.name='Folding brass pull'
  const brass=0xc89753,length=9
  for(const y of [-8,8]){
    a.rod(pivot,'brass',brass,[0,y,0],[0,y,length],2.8)
    a.rod(pivot,'brass',brass,[0,y-1.9,0],[0,y+1.9,0],4)
  }
  a.rod(pivot,'brass',brass,[0,-9,length],[0,9,length],3.4)
  return (ease,points)=>{
    const t=Math.max(0,Math.min(1,(ease-.24)/.46))
    const angle=side*Math.PI*.5*t*t*(3-2*t)
    pivot.rotation.y=angle
    const x=leaf.position.x+pivot.position.x+Math.sin(angle)*length
    projectGrip(points,primaryPassage,x,pivot.position.z+Math.cos(angle)*length,18)
  }
}

export function partition(a,passage){
  const {beam}=a,{length,width,center}=passage
  const base=ground(a.scene,...passage.point())
  base.name=passage.name
  base.rotation.y=passage.angle
  const upper=group(base),half=width/2,mid=length/2-center
  upper.userData.beamStops=[]
  const [right,front]=passage.point(length-center)
  for(const side of sides){
    const span=(side<0?center:length-center)-half,x=side*(half+span/2)
    upper.userData.beamStops.push(beamStop(x,span,crown))
    for(const face of sides){
      beam(base,'wood',walnut,x,8,face*11.5,span,16,7)
      beam(base,'wood',oak,x,17,face*12,span,3,8)
      beam(upper,'plaster',0xc39b6e,x,(crown+63)/2,face*10,span,crown-63,5)
      const count=Math.round(span/15),step=span/count
      for(let i=0;i<count;i++)
        beam(upper,'wood',i%3?walnut:oak,x-span/2+step*(i+.5),41,face*11,step-.4,45,6)
      beam(upper,'wood',walnut,x,60,face*12,span,8,8)
      beam(upper,'wood',oak,x,64,face*13,span,2.5,10)
      beam(upper,'wood',walnut,side*(half+6),18+jambHeight/2,face*13,12,jambHeight,10)
      beam(upper,'wood',edge,side*(half+3),18+jambHeight/2,face*18,2.6,jambHeight,2)
      beam(upper,'wood',oak,side*(half+7),leafTop-5,face*14,14,15,13)
    }
  }
  beam(upper,'wood',walnut,mid,(track+crown)/2,0,length,crown-track,26)
  beam(upper,'wood',oak,mid,crown,0,length+2,6,30)
  beam(upper,'iron',0x302822,0,track,0,width,3,13)
  for(const face of sides){
    beam(upper,'wood',oak,0,track+6,face*15,width+30,11,8)
    beam(upper,'wood',edge,0,track+12,face*16,width+36,3,11)
  }
  beam(base,'wood',oak,0,.4,0,width,1,24)
  const leaves=sides.map(s=>pocketPanel(a,upper,s,half))
  const pulls=passage===primaryPassage?leaves.map((leaf,i)=>foldingPull(a,leaf,sides[i],half)):null
  const face=Math.sign(Math.cos(passage.angle)),points=[]
  let last,hold=0,open=0
  return (t,people,occupied=false)=>{
    let nearby=false,crossing=false,behind=false
    for(const p of people){
      if(p.absent||p.private||p.zone&&p.zone!=='hall')continue
      const y=feet(p)
      const [along,out]=passage.local(p.x,y)
      const status=passageStatus(passage,p,occupied)
      if(status)nearby=true
      if(status===2)crossing=true
      // Section this wall alone when it would obscure the bed-side aisle.
      if(passage===mainPassage){
        if(out>12&&p.x<540&&y<530&&(p.id==='zhou'||p.visibility>=.42))behind=true
      }else if(passage===sparePassage&&out<0&&along>-center&&along<length-center){
        if(p.x>=passage.x-19&&p.x<=right+19&&y<front-6&&p.visibility!==0)behind=true
      }
    }
    const dt=last==null||t<last?1:Math.min(.2,t-last)
    last=t
    hold=nearby?.35:Math.max(0,hold-dt)
    open=crossing?1:Math.max(0,Math.min(1,open+dt*(hold?3.6:-2.25)))
    const ease=open*open*(3-2*open)
    const travel=half/2+ease*(half+1)
    leaves[0].position.x=-travel
    leaves[1].position.x=travel
    upper.visible=!behind
    points.length=0
    if(base.visible&&upper.visible){
      if(pulls)for(const update of pulls)update(ease,points)
      else for(const side of sides)projectGrip(points,passage,side*(travel-half/2+inset),face*gripDepth,face*18)
    }
    recordGrips(people,doorIds.get(passage),points)
  }
}

function beamStop(x,width,height){
  return new Matrix4().makeScale(width,height,25).setPosition(x,height/2,0)
}

export function bedroomDoors(a){
  const main=partition(a,mainPassage),spare=partition(a,sparePassage)
  return (t,people=[])=>{main(t,people);spare(t,people)}
}
