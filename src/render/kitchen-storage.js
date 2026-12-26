import {group} from './estate-craft.js'
import {smooth} from '../core/gait.js'
import {trackHandle} from './house-reach.js'
import {fridgeHeight} from '../core/kitchen-layout.js'
import {centimeters} from '../core/home-scale.js'

const ivory=0xdec6a3,brass=0xbd955d,cream=0xf1e6d3,iron=0x393632
const sides=[-1,1]

export function refrigerator(a,p){
  const {rounded,beam,rod,oval,turn}=a
  const divider=centimeters(126),height=fridgeHeight-3
  rounded(p,'enamel',ivory,0,3+height/2,-42,65,height,47,4)
  for(const x of sides)rounded(p,'enamel',ivory,x*30,3+height/2,0,5,height-3,42,2)
  for(const y of [6,divider,fridgeHeight-3])rounded(p,'enamel',ivory,0,y,0,63,5,42,2)
  for(const y of [33,64,103,131]){
    rounded(p,'enamel',cream,0,y,1,56,1.9,37,.8)
    beam(p,'brass',0xa6a093,0,y,19.4,55,1,.6)
  }
  for(const [x,h,c] of [[-15,23,0x637b55],[0,18,0x9b4022],[15,19,0xdc9f5f]]){
    turn(p,'enamel',c,x,34,9,[[0,0],[6,0],[6,h-3],[5,h],[0,h]])
    rod(p,'brass',brass,[x,34+h,9],[x,36+h,9],11)
    const y=34+h*.48
    oval(p,'matte',cream,x,y,14.7,4.3,4.7,.6)
    for(const d of [-1,1])oval(p,'matte',c,x+d*.9,y,15.3,.78,1.85,.22,0,0,-.5*d)
  }
  for(const x of [-16,-3])turn(p,'enamel',cream,x,65,6,[[0,0],[5,0],[6,17],[3,21],[3,24],[0,24]])
  for(const [y,color] of [[104,0x798d83],[132,cream]]){
    rounded(p,'enamel',color,4,y+5,3,36,10,24,2)
    rounded(p,'enamel',0x503e2e,4,y+10,3,37,2,25,.9)
  }
  rounded(p,'enamel',0x988b64,0,20,4,54,21,31,1.4)
  const hinge=group(p,32.5,0,31)
  const door=group(hinge,-32.5,0,-31)
  const handleX=-27,handleZ=40
  const handle=group(door,handleX,centimeters(80),handleZ)
  handle.name='Refrigerator grip'
  for(const [panel,base,top] of [[door,4,divider],[p,divider+2,fridgeHeight-1]]){
    const y=(base+top)/2,h=top-base
    rounded(panel,'enamel',ivory,0,y,25,65,h,11,4)
    rounded(panel,'matte',0x635544,0,y,20.4,62,h-3,1.5,.7)
    const dy=panel===door?22:13,gripY=panel===door?centimeters(80):y-9
    for(const k of sides){
      turn(panel,'nickel',brass,handleX,gripY+k*dy,30,
        [[0,0],[3.45,0],[3.45,.8],[2.85,1.3],[1.55,2],[1.5,8],[1.72,9.4],[0,9.4]],1,1,1,Math.PI/2)
      beam(p,'iron',0x867457,31,y+h*.32*k,20,4,8,5)
    }
    turn(panel,'nickel',brass,handleX,gripY,handleZ,
      [[0,-dy-1.5],[1.35,-dy-1.4],[1.75,-dy-.9],[1.75,dy+.9],[1.35,dy+1.4],[0,dy+1.5]])
  }
  for(const x of [-24,24])for(const z of [-22,19])beam(p,'iron',iron,x,2,z,6,4,6)
  oval(p,'nickel',brass,7,fridgeHeight-17,30.5,8,2,1)
  const note=group(door,0,divider-138,0)
  beam(note,'matte',cream,9,116,31,16,17,.5,0,0,-.1)
  for(const [i,w] of [7,9,5,8].entries()){
    const y=120-i*2.65
    beam(note,'matte',0x735f50,5+w*.5-i*.26,y,31.31,w,.3,.1,0,0,-.1)
    beam(note,'matte',0x985134,3-i*.26,y+.5,31.31,.95,.85,.1,0,0,-.1)
  }
  oval(note,'enamel',0x99432d,8,123,31.5,2,2,1.2)
  return (people=[])=>{
    const person=people.find(q=>q.active?.fixture==='fridge')
    const u=person?.active.started?person.phase/person.active.duration:0
    hinge.rotation.y=.96*smooth(.26,.53,u)*(1-smooth(.66,.93,u))
    if(person)trackHandle(person.active.homeReach,handle)
  }
}

export function drainingRack(a,p){
  const {beam,rod,turn,shade}=a
  const rack=group(p,158,91,-59)
  const beech=0xc09059
  shade(rack,0,0,96,58,.3)
  for(const s of sides){
    shade(rack,16*s,0,54,43,.3)
    beam(rack,'wood',beech,0,1.6,s*12,60,3.2,3)
    beam(rack,'wood',beech,28*s,1.6,0,4,3.2,28)
    // Cross rails carry the plate rims and bowl feet between the uprights.
    beam(rack,'wood',beech,0,1.7,s*3.2,52,2.6,2.6)
    for(const x of [-23,-17,-11,-5,1,7])rod(rack,'wood',beech,[x,2,s*12],[x+2.1,18,s*12],1.7)
  }
  for(let i=0;i<5;i++){
    const china=group(rack,-21+i*6,16.2,0)
    china.rotation.z=-Math.PI/2-Math.atan2(2.1,16)
    turn(china,'enamel',i%3?cream:0x85a19c,0,0,0,[[0,0],[7,0],[13,2.5],[13,3.4],[7,1.2],[0,1.2]])
    turn(china,'enamel',0x4a615d,0,0,0,[[12.8,2.3],[13.2,2.5],[13.2,3.1],[12.8,3.3]])
  }
  for(let i=0;i<3;i++)turn(rack,'enamel',i===1?0x9ba993:cream,19,3+i*3.6,0,
    [[0,0],[5,0],[5,1],[9,6],[9,7],[8,7],[4,2],[0,2]])
}
