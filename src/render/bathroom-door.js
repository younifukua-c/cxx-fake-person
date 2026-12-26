import {bathroomPassage} from '../core/wash-layout.js'
import {feet} from '../core/walk-plane.js'
import {group} from './estate-craft.js'
import {pocketPanel} from './estate-bedroom-doors.js'

const height=258
export const washOpening={x:bathroomPassage.center,width:bathroomPassage.width,high:height}

// Stack both leaves inside the bathroom beside the window. The short
// return on the other side is too narrow to conceal a full leaf.
export function bathroomDoor(a,outer){
  const {beam}=a,{center,width}=bathroomPassage,half=width/2
  const p=group(outer,center,0,0)
  p.name=bathroomPassage.name
  for(const side of [-1,1]){
    beam(p,'wood',0x67412c,side*(half+5),height/2,-6,11,height,25)
    beam(p,'wood',0xb98656,side*(half+2),height/2,7,3,height,3)
  }
  beam(p,'wood',0x67412c,0,height+6,-4,width+28,12,26)
  beam(p,'wood',0xb98656,0,height+12,9,width+34,3,5)
  beam(p,'wood',0x91603d,0,.5,-5,width,1,22)
  beam(p,'iron',0x393632,half/2,height+1,-35,width+half+8,5,27)
  const front=pocketPanel(a,p,-1,half),rear=pocketPanel(a,p,1,half)
  front.position.z=-28
  rear.position.z=-42
  let previous,lift=0
  return (time,people)=>{
    let near=false,crossing=false
    for(const person of people){
      if(person.absent||person.private||person.zone!=='hall')continue
      const [u,v]=bathroomPassage.local(person.x,feet(person))
      if(Math.abs(u)>half+22)continue
      const distance=Math.abs(v+35)
      if(distance<61)crossing=true
      if(distance<144&&person.walking)near=true
    }
    const dt=previous==null||time<previous?1:Math.min(.2,time-previous)
    previous=time
    lift=crossing?1:Math.max(0,Math.min(1,lift+dt*(near?3.8:-2.3)))
    const ease=lift*lift*(3-2*lift)
    front.position.x=-half/2+ease*(width+2)
    rear.position.x=half/2+ease*(half+2)
  }
}
