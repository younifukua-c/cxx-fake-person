import {bathroomPassage} from '../core/wash-layout.js'
import {passageStatus} from '../core/room-sight.js'
import {group,depth,vertical} from './estate-craft.js'
import {pocketPanel} from './estate-bedroom-doors.js'
import {pocketGrip,projectGrip,recordBathroom} from './door-positions.js'

const height=258
export const washOpening={x:bathroomPassage.center,width:bathroomPassage.width,high:height}

// Both leaves stack on the bathroom side. The meeting stiles must overlap
// even along the oblique sight line through the two separated tracks.
const trackGap=14,frontTrack=-28,rearTrack=frontTrack-trackGap
const overlap=16,trim=8.5

// Both leaves travel parallel to the wall. Their projected bottom edges
// have a common slope, but the two tracks are at different depths.
function slidingScreen(half){
  const {point,angle}=bathroomPassage
  const c=Math.cos(angle),s=Math.sin(angle),slope=-depth*s/c
  const left=point(-half,trim)[0],right=point(half,trim)[0]
  const halfSpan=(half+overlap-.8)*c/2+4.3*Math.abs(s)
  const panels=[frontTrack,rearTrack].map(track=>{
    const [x,y]=point(0,track)
    return {x,base:y-slope*x}
  })
  const screen={panels,slope,height:height*vertical}
  return leaves=>{
    for(let i=0;i<panels.length;i++){
      const panel=panels[i],leaf=leaves[i]
      const center=panel.x+leaf.position.x*c
      panel.left=leaf.visible?Math.max(left,center-halfSpan):Infinity
      panel.right=Math.min(right,center+halfSpan)
    }
    return screen
  }
}

export function bathroomDoor(a,outer){
  const {beam}=a,{center,width}=bathroomPassage,half=width/2
  const p=group(outer,center,0,0)
  p.name=bathroomPassage.name
  for(const side of [-1,1]){
    beam(p,'wood',0x67412c,side*(half+5),height/2,-6,11,height,25)
    beam(p,'wood',0xb98656,side*(half+2),height/2,7,3,height,3)
  }
  // Return at the fixed strike only. Keep the opposite side clear so the
  // moving leaves can pass behind the jamb and into the pocket.
  beam(p,'wood',0x67412c,-half-13,height/2,-32,10,height,30)
  beam(p,'wood',0x91603d,-half-7,height/2,-20,14,height,6)
  beam(p,'wood',0x91603d,half+6,height/2,-19,12,height,7)
  beam(p,'wood',0x67412c,0,height-1,-30,width+2,8,36)
  beam(p,'wood',0x67412c,0,height+6,-4,width+28,12,26)
  beam(p,'wood',0xb98656,0,height+12,9,width+34,3,5)
  beam(p,'wood',0x91603d,0,.7,-20,width,1.6,57)
  beam(p,'iron',0x393632,half/2,height+1,-35,width+half+8,5,27)
  const front=pocketPanel(a,p,-1,half+overlap),rear=pocketPanel(a,p,1,half+overlap)
  front.position.set(-half/2,0,frontTrack)
  rear.position.set(half/2,0,rearTrack)
  const leaves=[front,rear],screen=slidingScreen(half)
  for(const leaf of leaves){
    beam(leaf,'wood',0x67412c,0,2,0,half+overlap-1,4,5)
  }
  let previous,lift=0
  const points=[]
  return (time,people)=>{
    let near=false,crossing=false
    for(const person of people){
      const status=passageStatus(bathroomPassage,person)
      if(status)near=true
      if(status===2)crossing=true
    }
    const dt=previous==null||time<previous?1:Math.min(.2,time-previous)
    previous=time
    lift=crossing?1:Math.max(0,Math.min(1,lift+dt*(near?3.8:-2.3)))
    const ease=lift*lift*(3-2*lift)
    const clearance=overlap/2+2
    front.position.x=-half/2+ease*(width+clearance)
    rear.position.x=half/2+ease*(half+clearance)
    points.length=0
    // The rear pull sits under the overlapping stile on the front track.
    const visible=outer.visible&&p.visible
    if(visible&&front.visible)projectGrip(points,bathroomPassage,
      front.position.x+(half+overlap)/2-pocketGrip.inset,frontTrack+pocketGrip.out,trim)
    recordBathroom(people,points,visible?screen(leaves):null)
  }
}
