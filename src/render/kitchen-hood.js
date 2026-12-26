import * as T from '/three/three.module.js'
import {group} from './estate-craft.js'
import {sheetMetal} from './kitchen-canopy.js'
import {hoodLift} from '../core/kitchen-layout.js'

const brass=0xc49a61,black=0x2b2926

function switches(a,p){
  const {rod,oval,rounded}=a
  rounded(p,'nickel',brass,0,179,27,21,11.2,1.4,.64)
  rounded(p,'japan',black,0,179,27.7,20.3,10.4,1.5,.73)
  const lamps=[]
  for(let i=-1;i<=1;i++){
    const x=i*6
    rod(p,'nickel',brass,[x,178,28.25],[x,178,29.55],4.45)
    rod(p,'japan',0x231d19,[x,178,29.53],[x,178,30],3.54)
    const lamp=group(p,x,181.8,28.6)
    lamp.name=['Hood lamp','Hood low','Hood high'][i+1]
    oval(p,'blackiron',black,x,181.8,28.5,1.24,1.1,.22)
    oval(lamp,'pilot',i===-1?0xffefa5:0xa6ffd9,0,0,0,1,.81,.28)
    lamp.visible=false
    lamps.push(lamp)
  }
  // Lamp, then one and two speed bars engraved on the push buttons.
  oval(p,'nickel',brass,-6,178.28,30,.72,.76,.22)
  for(const [x,y,h] of [[-6,177.45,.48],[0,178,1.95],[5.45,178,1.95],[6.55,178,1.95]])
    rod(p,'nickel',brass,[x,y-h/2,30],[x,y+h/2,30],.42)
  return (on,speed)=>{
    lamps[0].visible=on
    lamps[1].visible=speed===1
    lamps[2].visible=speed===2
  }
}

export function extractor(a,parent){
  const p=group(parent,0,hoodLift,0),{beam,oval,rounded}=a
  p.name='Range hood'
  sheetMetal(a,p)
  rounded(p,'blackiron',black,0,168,-44.5,99,5,142,2)
  rounded(p,'brushed',0x674837,0,259,-84,54,3,66,1.4)
  for(const [y,w,d,z,h] of [[169,101,145,-44.5,2.2],[172,100,144,-44.5,1.1],
    [187,97,142,-46,1.5],[230,54,67,-83,1.3],[233,55,68,-83,2.4],[257,56,69,-83,1.8]])
    rounded(p,'nickel',brass,0,y,z,w,h,d,h*.42)
  rounded(p,'blackiron',0x1b1918,0,179,25.3,92,12,3,1.4)
  for(let i=5;i<=19;i++){
    for(const side of [-1,1])rounded(p,'brushed',0xa98151,side*i*2.26,179,26.9,1.08,9.8,1.52,.43,0,side*.5,-.07)
  }
  const show=switches(a,p)
  const bulbs=group(p)
  for(const s of [-1,1]){
    rounded(p,'blackiron',black,23*s,165,-23,42,2.6,71,1)
    for(let i=-3;i<=3;i++)beam(p,'nickel',0x857a67,23*s+i*5.3,163,-23,2.4,1.8,68)
    oval(p,'nickel',brass,34*s,165,19,6,1.4,6)
    oval(bulbs,'pilot',0xfff5dc,34*s,164,19,4.5,.9,4.5)
  }
  const light=new T.PointLight(0xffd59e,0,154)
  light.userData.appliance=true
  bulbs.visible=false
  light.position.set(0,156,14)
  p.add(light)
  return (cooking,state)=>{
    const on=state?.light??!!cooking
    light.intensity=on?35000:0
    bulbs.visible=on
    show(on,state?.speed??0)
  }
}
