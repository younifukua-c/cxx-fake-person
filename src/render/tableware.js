import {joint,mesh,oval,seam,batchParts} from './sculpt.js'
import {block,finish,ring,turned,drape,contact} from './interior-craft.js'
import * as T from '/three/three.module.js'

const celadon=finish('glaze',0xe0d5b5),indigo=finish('glaze',0x243e4c)
const brass=finish('brass',0xd79b56),iron=finish('steel',0x353135)
const cream=finish('linen',0xeedbb5)

// Miniature hand space. The bowl origin is the palm midpoint, with the
// load-bearing ring at -28 and the rolled lip at +27 (see projectBowl).
export function soupBowl(parent){
  const shell=joint(parent)
  turned(shell,celadon,0,0,0,[[0,-25],[30,-25],[31,-28],[39,-28],[40,-24],
    [49,-20],[58,-14],[66,-5],[73,9],[78,22],[79,27],[77,29],[74,28],
    [71,16],[65,2],[56,-9],[45,-16],[28,-20],[0,-20]],56)
  ring(shell,indigo,0,27,0,77,2.4)
  ring(shell,indigo,0,18,0,76.7,1.4)
  ring(shell,indigo,0,-25,0,39,1.5)
  for(let i=0;i<24;i++){
    const a=i*Math.PI/12
    oval(shell,indigo,72.5*Math.sin(a),8,72.5*Math.cos(a),2.7,4.2,2.7)
  }
  const broth=joint(parent)
  const stock=new T.MeshStandardMaterial({color:0x9d4619,roughness:.21})
  mesh(broth,new T.CylinderGeometry(73,68,6,56),stock,0,17,0)
  for(let i=0;i<11;i++){
    const line=[]
    for(let j=0;j<=9;j++){
      const a=i*2.4+j*.33,r=17+i*3.1+Math.sin(j*1.1+i)*8
      line.push([r*Math.cos(a),20+1.2*Math.cos(a*3+i),r*Math.sin(a)])
    }
    seam(broth,i%3===0?0xe6ad53:0xfed788,2.15,line)
  }
  for(let i=0;i<26;i++){
    const a=i*2.4,x=Math.cos(a)*Math.sqrt(i)*12,z=Math.sin(a)*Math.sqrt(i)*12
    if(i%4===0)oval(broth,0xe48529,x,22,z,5,2,4)
    else if(i%3===0)ring(broth,0x779234,x,23,z,4,1.8)
    else oval(broth,i%2?0x55651d:0x88922b,x,23,z,7,1.8,3.2).rotation.y=a
  }
  batchParts(shell);batchParts(broth)
  const towel=joint(parent,0,-31,0)
  towel.rotation.y=Math.PI/2
  drape(towel,cream,119,[[-28,-106],[-13,-101],[-2,-99],[2,-93],[3,-75],[3,0],
    [3,75],[2,93],[-2,99],[-13,101],[-28,107]],2.2)
  drape(towel,cream,112,[[-24,-101],[-7,-95],[-3,-84],[-3,85],[-7,95],[-26,102]],1.5)
  return {broth,towel}
}

export function kettle(root){
  const copper=finish('steel',0xab7b55)
  contact(root,0,0,0,30,28)
  turned(root,copper,0,0,0,[[0,0],[14,0],[17,2],[18,6],[18.2,17],[17.8,20],[18,22],[17,23],[16,21],[16,3],[0,3]],52)
  ring(root,brass,0,22,0,18,1.1)
  ring(root,iron,0,20,0,17.95,.55)
  ring(root,iron,0,2,0,16,.85)
  const reflection=new T.PointLight(0xffce85,470,67,2)
  reflection.position.set(-23,23,29);root.add(reflection)
  for(const s of [-1,1]){
    seam(root,iron,1.4,[[16*s,17,-6],[24*s,19,-5],[24*s,19,5],[16*s,17,6]])
    for(const z of [-7,7])oval(root,brass,16.9*s,17,z,1.55,1.55,1.55)
  }
  const lid=joint(root,0,22,0)
  turned(lid,copper,0,0,0,[[0,0],[19,0],[19,1],[16,1],[15,2],[12,3],[7,4],[0,4]],52)
  ring(lid,brass,0,1,0,18.8,.6)
  ring(lid,iron,0,2,0,15,.4)
  ring(lid,brass,0,4,0,5,.6)
  turned(lid,iron,0,3,0,[[2,0],[2,2],[4,3],[3,5],[0,5]])
  const food=joint(root)
  oval(food,0xa04a18,0,19,0,16.6,1,16.6)
  for(let i=0;i<11;i++)oval(food,i%3?0xefbb60:0x627c30,12*Math.cos(i*2.4),20,8*Math.sin(i*2.4),1.9,.6,.9)
  return cooking=>{lid.visible=!cooking;food.visible=!!cooking}
}

export function pantryTin(root){
  const tin=finish('steel',0xc4a47d)
  turned(root,tin,0,0,0,[[0,-14],[12,-14],[13,-12],[13,13],[12,14],[0,14]],40)
  for(const s of [-1,1])ring(root,brass,0,13*s,0,13,.87)
  ring(root,iron,0,14,0,10,.48)
  ring(root,brass,0,14,0,7,.47)
  turned(root,0x98291a,0,0,0,[[13.2,-9],[13.2,9]],40)
  oval(root,celadon,0,0,13,6.6,6.5,.75)
  oval(root,0xad3614,0,-1,14,4,3.6,.7)
  oval(root,0x576132,1,2,14,2.5,1,.6).rotation.z=.6
}

export function kitchenRack(root){
  const bar=joint(root)
  bar.rotation.z=.065
  block(bar,iron,16,0,0,53,2.4,2)
  const hooks=[]
  for(const [x,id,color] of [[0,'amber',0xb6542a],[15,'blue',0x426773],[32,'towel',0xdfcb9c]]){
    oval(bar,brass,x,0,2,1.7,1.7,1.7)
    const hook=joint(bar,x,-3,2)
    const fabric=finish('linen',color)
    seam(hook,brass,.52,[[-2,-1,0],[0,3,1],[2,-1,0]])
    if(id==='towel')drape(hook,fabric,13,[[-18,-1],[0,-1],[0,2],[-21,2]],.5)
    else{
      block(hook,fabric,0,-8,0,9,16,5,2.4)
      oval(hook,fabric,-4,-9,0,2.5,4,2.6).rotation.z=.53
      block(hook,cream,0,-2,0,9.8,2,5.5)
    }
    hooks.push([id,hook])
  }
  return worn=>{for(const [id,hook] of hooks)hook.visible=!worn.includes(id)}
}
