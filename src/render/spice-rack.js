import {group} from './estate-craft.js'
import {spices} from '../core/seasoning.js'

const oak=0xa56437,walnut=0x5b311c,honey=0xc68e55,brass=0xd4a360,cream=0xeee0c8

export function pantry(a,p){
  const {beam,turn,rod,oval}=a
  const jars=[]
  for(const side of [-1,1])beam(p,'wood',walnut,36*side,123,-3,4,67,25)
  for(let i=0;i<2;i++){
    const y=94+i*32
    beam(p,'wood',oak,0,y-1.5,-3,72,3,25)
    beam(p,'wood',honey,0,y-1,9,73,3,2)
    for(let j=0;j<3;j++){
      const jar=group(p,(j-1)*21,y,1),slot=j+i*3
      jar.name=spices[slot]
      jars.push(jar)
      const h=[17,22,18,16,19,20][slot]
      const glaze=[cream,0x4b382b,0x6e8468,0xa54829,0xcb9142,0x486a6b][slot]
      turn(jar,'enamel',glaze,0,0,0,[[0,0],[5,0],[6,1],[6,11],[4.8,13],[4.8,14],[0,14]],1,h/14,1)
      rod(jar,'wood',oak,[0,h,0],[0,h+2,0],10)
      oval(jar,'brass',brass,0,h+2.5,0,1.8,1.4,1.8)
      turn(jar,'enamel',j?0xf4dfbc:0x754d2c,0,h*.45,0,[[6.05,-2],[6.05,2]])
    }
  }
  return held=>{for(const jar of jars)jar.visible=held!==jar.name}
}
