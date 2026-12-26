import {group} from './estate-craft.js'

// Each prop has its own local frame. The cover, the hinged lid and the
// striker may move while the same object is being carried or put away.
function volume(a,root,id){
  const {beam,rod}=a,green=id==='fieldGuide'
  const cover=green?0x325748:0x853e2a,foil=0xc4a358
  beam(root,'linen',cover,0,-1.75,0,12,.5,19)
  beam(root,'matte',0xe2cba1,.15,-.12,0,11.1,2.8,18.1)
  for(let i=0;i<4;i++)beam(root,'matte',0xad8b59,5.73,i*.57-1,0,.07,.065,17.9)
  rod(root,'linen',cover,[-5.35,0,-9.5],[-5.35,0,9.5],2.2)
  for(let i=0;i<4;i++)beam(root,'brass',foil,-5.72,0,i*5-7.5,1.5,2.64,.42)
  const leaf=group(root,-5.7,1.5)
  beam(leaf,'linen',cover,5.7,.25,0,12,.5,19)
  for(const sign of [-1,1]){
    beam(leaf,'brass',foil,5.7,.53,sign*8.1,9,.06,.18)
    beam(leaf,'brass',foil,5.7+4.45*sign,.53,0,.18,.06,16.1)
  }
  for(let i=0;i<3;i++)for(const sign of [-1,1])
    rod(leaf,'brass',foil,[5.7,.61,-4+i*1.8],[5.7+sign*(1.1+i*.76),.61,-2+i*2],.24)
  beam(leaf,'linen',foil,5.7,.61,.5,.2,.13,8)
  beam(root,'linen',green?0xad5037:0x456f64,2,-.6,9.6,1.4,.21,2.6)
  for(let i=0;i<10;i++){
    const w=i===0?5.6:7.4+(i%3)*.25
    beam(root,'matte',0x75644f,0,1.31,i*1.41-6.7,w,.035,.17)
    beam(leaf,'matte',0x665242,5.7,-.13,i*1.41-6.7,w,.035,.17)
  }
  beam(leaf,'matte',0xf0dcad,5.7,-.055,0,11,.11,18)
  return u=>{leaf.rotation.z=u*2.72}
}
function firstAid(a,root){
  const {beam,rod}=a,body=0xc3d1b6,enamel=0x285a47
  beam(root,'glaze',body,0,-1.6,0,30,12.8,19)
  for(const sign of [-1,1]){
    beam(root,'iron',0x928d70,0,2.2+sign*6,0,30.6,1.2,19.5)
    beam(root,'brass',0xb99953,sign*10,4,10,3.6,5,1)
  }
  beam(root,'glaze',enamel,0,-1.2,9.58,9,3,.22)
  beam(root,'glaze',enamel,0,-1.2,9.59,3,9,.22)
  const lid=group(root,0,4.9,-9.5)
  beam(lid,'glaze',body,0,1.5,9.5,31,3,20)
  for(const sign of [-1,1])rod(lid,'iron',enamel,[sign*6,3,9.5],[sign*6,7,9.5],1.4)
  rod(lid,'iron',enamel,[-6,7,9.5],[6,7,9.5],1.6)
  return u=>{lid.rotation.x=u*-.92}
}
function lighter(a,root){
  const {beam,oval,rod}=a,gold=0xd6a85b
  beam(root,'brass',gold,0,-1,0,4.6,5,2)
  for(const s of [-1,1])rod(root,'brass',gold,[s*2.3,-3.5,0],[s*2.3,1.5,0],1.9)
  beam(root,'iron',0xa59987,.36,2.22,0,2.6,1.45,1.58)
  for(let i=0;i<3;i++)beam(root,'matte',0x231811,-.54+i*.88,2.29,.81,.33,.46,.05)
  oval(root,'iron',0x554d39,-1.22,2,0,.64,.75,.78)
  const cap=group(root,-2.77,1.54)
  beam(cap,'brass',gold,2.77,1,0,5.7,1.97,2)
  const flame=group(root,.61,2.95)
  flame.name='lighter flame'
  oval(flame,'bulb',0xffb752,0,1.86,0,.88,2.1,.81)
  oval(flame,'bulb',0xfff6c7,0,1,.25,.79,1.17,.69)
  a.glow(flame,0,1,0,28,0xffab52,.75)
  return (u,lit,t)=>{
    cap.rotation.z=lit?2.36:Math.sin(u*Math.PI)*2.36
    flame.visible=lit
    flame.scale.y=.95+Math.sin(t*16)*.1+Math.sin(t*29)*.06
  }
}

export function supply(a,id){
  const root=group(a.scene)
  root.name='house item '+id
  const pose=id==='lighter'?lighter(a,root):id==='firstAid'?firstAid(a,root):volume(a,root,id)
  const height=id==='firstAid'?8:id==='lighter'?1:2
  return {root,pose,height}
}
