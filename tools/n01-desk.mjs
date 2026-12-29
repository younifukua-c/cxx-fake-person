// Independent props. Desktop height, drawer, screen and key pitches are centimetres.
import * as T from 'three'
const oak=11, walnut=302, brass=247, steel=252, black=259, charcoal=71, ivory=246

export function readingDesk({slab,turn,tube}){
  slab(oak,0,74,0,160,4,71,.69)
  slab(walnut,0,71,0,156,2,67,.33)
  for(const x of [-73,73])for(const z of [-29,29]){
    turn(walnut,x,0,z,[[0,0],[2.6,0],[2.85,.3],[2.9,1.7],[2.3,2.2],[2.1,4.4],
      [2.15,5.2],[2.4,5.8],[2.3,6.3],[3.2,48],[3.6,49],[3.2,50],[3.6,52],[3.6,55],[0,55]],0,28)
    slab(oak,x,62,z,7.9,16,7.9,.32)
  }
  slab(walnut,0,54,-29,141,31,2.8)
  slab(oak,-17,66.1,28,106,7.8,2.6)
  // Open knee bay to the left of the small right pedestal.
  for(const x of [36,71])slab(oak,x,45,0,2.2,50,56,.39)
  slab(walnut,53.5,20,0,37.2,2.8,56,.38)
  for(const [y,h] of [[31,17.9],[48.1,15.6],[63,13.5]]){
    slab(oak,53.5,y,29,32.4,h,3.1,.43)
    slab(walnut,53.5,y,30.45,28.6,h-3,1.1,.3)
    slab(oak,53.5,y,31,27.5,h-4,.65,.26)
    tube(brass,[[47,y,31.2],[47,y,33.6],[48,y,34.4],[59,y,34.4],[60,y,33.6],[60,y,31.2]],.45)
    for(const x of [47,60])turn(brass,x,y,31.2,[[0,0],[1,0],[1,.5],[.7,.8],[0,.8]])
  }
}

function monitor({slab,turn,tube}){
  turn(charcoal,0,0,0,[[0,0],[10,0],[10,.39],[9.8,.7],[8.5,1],[3.5,1.3],[0,1.3]],0,60).scale.x=1.4
  slab(black,0,9,-3,6.7,16,5,.95)
  slab(charcoal,0,24.5,-1.7,40,25,5.9,2.6)
  slab(black,0,24.5,1,52.4,34.4,3.7,.66)
  slab(13,0,24.9,2.91,49.7,30.95,.27,.1)
  slab(black,0,24.9,3.07,49.15,30.45,.14,.05)
  for(let i=0;i<5;i++)slab(steel,16+1.6*i,8.42,2.9,.82,.27,.21,.09,1)
  turn(255,24,8.42,2.91,[[0,0],[.27,0],[.23,.1],[0,.1]],Math.PI/2,16)
  for(let i=-11;i<=11;i++)slab(black,i*1.32,34,-4.65,.43,2.03,.29,.14,1)
  tube(black,[[5,19,-4.5],[4,15,-5.8],[2,8,-6.2],[1,2,-7],[1,.3,-12]],.24)
}

function keyboard({slab}){
  slab(black,0,.59,0,44.8,1.18,16.2,.45)
  // Six rows, staggered typing field, navigation cluster and number pad.
  function key(x,row,width=1,height=1){
    const z=(row-2.5)*2.12+(height-1)*1.06
    const y=1.56+(5-row)*.1
    slab(charcoal,x,y-.28,z,1.93*width-.12,y-.57,height*2.12-.28,.19,1)
    slab(13,x,y+.41,z,1.93*width-.43,.29,2.12*height-.55,.13,1)
  }
  const rows=[[1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],[...Array(13).fill(1),2],
    [1.5,...Array(12).fill(1),1.5],[1.75,...Array(11).fill(1),2.25],
    [2.25,...Array(10).fill(1),2.75],[1.25,1.25,1.25,6.25,1.25,1.25,1.25,1.25]]
  rows.forEach((row,j)=>{
    let x=-21.68
    for(const span of row){key(x+span*.965,j,span);x+=span*1.93}
    for(let n=0;n<3;n++)if(j<3||j===5||j===4&&n===1)key(8.86+1.93*n,j)
    for(let n=0;n<4;n++){
      if(j===0||n===3&&[3,5].includes(j)||j===5&&n===1)continue
      key(14.85+n*1.93+(n===0&&j===5?.965:0),j,n===0&&j===5?2:1,n===3&&j!==1?2:1)
    }
  })
  for(let i=0;i<3;i++)slab(i===1?255:steel,16+i*2,.99,-6.54,.94,.48,.43,.12,1)
}

function mouse({slab,add}){
  slab(black,0,.69,0,6.35,1.38,10.6,.66)
  const shell=new T.SphereGeometry(1,36,22,0,2*Math.PI,0,Math.PI/2)
  add(charcoal,shell,0,1.18,0).scale.set(3.33,2.53,5.54)
  for(const side of [-1,1]){
    const button=add(13,new T.SphereGeometry(1,24,14),side*1.38,2.59,-2.51,.0)
    button.scale.set(1.31,.58,2.75)
    button.rotation.x=-.31
  }
  add(black,new T.CylinderGeometry(.93,.93,.56,30),0,3.02,-2.12).rotation.z=Math.PI/2
}

function tower({slab,turn}){
  for(const x of [-7,7])for(const z of [-15,15])slab(black,x,.55,z,3,1.1,3,.28)
  slab(charcoal,0,22,0,18.5,42,40,.69)
  slab(black,0,22,19.86,18,41,2.45,.72)
  for(const y of [38,34,30]){
    slab(13,0,y,21.05,15.4,3.7,.47,.16)
    slab(black,0,y+.56,21.33,13.25,.26,.17,.09,1)
  }
  for(let i=0;i<15;i++)slab(charcoal,0,4+i*.78,21.12,14,.41,.41,.16,1)
  for(const x of [-5.6,-3.5])slab(steel,x,23,21.1,1.46,.53,.47,.12,1)
  turn(steel,4,23,21.1,[[0,0],[1.93,0],[1.87,.53],[0,.63]])
  turn(black,4,23,21.68,[[0,0],[1.44,0],[1.4,.18],[0,.22]])
}
export function peripherals(make){
  for(const [key,shape] of Object.entries({Monitor:monitor,Keyboard:keyboard,Mouse:mouse,Tower:tower}))make(key,shape)
}
