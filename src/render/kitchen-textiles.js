import {joint,oval,paint,panel,seam} from './sculpt.js'
import {soupBowl} from './tableware.js'

// Hand-local cloth follows the same wrist and rim sockets as the bare grip.
function mitten({hand,sign},skin){
  const mitt=joint(hand)
  const shell=paint(0x99401c),binding=paint(0xe2b879)
  oval(mitt,shell,0,-37,-3,23,61,38)
  oval(mitt,shell,-sign*17,-27,24,14,31,16).rotation.z=-sign*.53
  oval(mitt,shell,0,4,0,30,26,37)
  oval(mitt,binding,0,17,0,31,9,36)
  for(const y of [-34,-55,-72]){
    const x=sign*(y===-72?16:21)
    seam(mitt,binding,1.2,[[x*.59,y-8,-28],[x,y,-6],[x*.67,y+9,23]])
  }
  const fabric=[mitt.children[0],mitt.children[1],mitt.children[2]]
  const bare=[skin.palm,skin.thenar,...skin.digits.flatMap(d=>[d.pad,d.plate])]
  return item=>{
    mitt.visible=item==='amber'||item==='blue'
    for(const part of bare)part.visible=!mitt.visible
    if(mitt.visible)for(const part of fabric)part.material=item==='blue'?paint(0x335868):shell
  }
}
export function kitchenTextiles({limbs,bowl},hands){
  const gloves=limbs.map((limb,i)=>mitten(limb,hands[i]))
  const folded=joint(limbs[0].hand,0,-64,18)
  panel(folded,0xe3ceaa,0,-25,0,17,88,62,4)
  panel(folded,0x882e19,0,-55,0,21,3,68,1)
  const {broth,towel}=soupBowl(bowl)
  broth.name='Bowl contents'
  return p=>{
    for(const show of gloves)show(p.heatGear)
    folded.visible=p.heatGear==='towel'&&!bowl.visible&&!p.holding&&!p.transfer
    towel.visible=p.heatGear==='towel'
    broth.visible=p.serving!=='sink'&&(p.task==='eat'||p.serving==='table'||p.task==='carry'||p.task==='serve')
  }
}
