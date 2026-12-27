import {primaryOutline,primaryPassage} from '../core/primary-bath.js'
import {wallHeight} from '../core/home-scale.js'
import {depth,ground} from './estate-craft.js'
import {partition} from './estate-bedroom-doors.js'

// The bedroom side contains the only passage. The three outside walls
// use the same glazed tile, mouldings and board joints as the shared bath.
export function primarySuite(a,deck,wall){
  const [nw,ne,se,sw]=primaryOutline
  deck(a,'En suite tile',primaryOutline,true)
  wall(a,'En suite basin wall',[...nw,...ne],wallHeight,null,true)
  wall(a,'En suite tub wall',[...sw,...nw],wallHeight,null,true)
  const front=wall(a,'En suite front',[...se,...sw],wallHeight,null,true)
  const doors=partition(a,primaryPassage)
  for(const [u,v] of [[sw,nw],[nw,ne],[se,sw]]){
    const base=ground(a.scene,...u)
    const dx=v[0]-u[0],dz=(v[1]-u[1])/depth
    base.rotation.y=-Math.atan2(dz,dx)
    const width=Math.hypot(dx,dz)
    a.beam(base,'stone',0x645444,width/2,-17,-4,width+6,36,23)
    if(u===se){
      a.beam(base,'wood',0x63402c,width/2,9,-5,width,18,18)
      a.beam(base,'wood',0x96603b,width/2,19,-5,width+2,4,22)
    }
  }
  return (time,people,occupied)=>{
    doors(time,people,!!occupied)
    const observer=people.find(p=>p.id==='zhou')
    front.visible=observer?.zone==='yard'||observer?.zone==='outside'
  }
}
