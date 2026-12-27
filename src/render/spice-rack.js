import {group} from './estate-craft.js'
import {trackHandle} from './house-reach.js'
import {spiceRack,spiceSlots,shelfHeights} from '../core/spice-layout.js'
import {LatheGeometry,Vector2} from '/three/three.module.js'

const oak=0xa56437,walnut=0x5b311c,honey=0xc68e55,brass=0xd4a360,cream=0xeee0c8

export function spiceJar(a,parent,id){
  const index=spiceSlots.findIndex(slot=>slot.id===id)
  const {h,label,column}=spiceSlots[index]
  const {rod,oval}=a,jar=group(parent)
  // The rack receives kitchen fittings. A jar created after the initial
  // scene flush receives only the base estate builder.
  const turn=a.turn??((p,k,c,x,y,z,profile,w=1,h=1,d=1)=>{
    const shape=new LatheGeometry(profile.map(pt=>new Vector2(...pt)),28)
    a.piece(p,shape,k==='enamel'?'glaze':k,c,x,y,z,w,h,d)
  })
  jar.name=id
  const glaze=[cream,0x4b382b,0x6e8468,0xa54829,0xcb9142,0x486a6b][index]
  turn(jar,'enamel',glaze,0,0,0,[[0,0],[5,0],[6,1],[6,11],[4.8,13],[4.8,14],[0,14]],1,h/14,1)
  rod(jar,'wood',oak,[0,h,0],[0,h+2,0],10)
  oval(jar,'brass',brass,0,h+2.5,0,1.8,1.4,1.8)
  turn(jar,'enamel',column?0xf4dfbc:0x754d2c,0,label,0,[[6.05,-2],[6.05,2]])
  return jar
}

export function pantry(a,run){
  const {beam}=a
  const {x,z,width,depth}=spiceRack
  const p=group(run,x,0,z),jars=new Map()
  for(const side of [-1,1])beam(p,'wood',walnut,width/2*side,123,0,3,64,depth)
  for(const y of shelfHeights){
    beam(p,'wood',oak,0,y-1.5,0,width-3,3,depth)
    beam(p,'wood',honey,0,y-1,depth/2,width+3,3,2)
  }
  for(const {id,local,label} of spiceSlots){
    const jar=spiceJar(a,p,id)
    jar.position.set(...local)
    jars.set(id,group(jar,0,label,0))
  }
  return (held,people,placed)=>{
    for(const [id,grip] of jars)grip.parent.visible=held!==id&&!placed?.[id]
    for(const {active} of people){
      if(active?.spiceJar&&jars.has(active.spiceJar))trackHandle(active.homeReach,jars.get(active.spiceJar))
    }
  }
}
