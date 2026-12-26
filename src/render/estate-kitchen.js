import * as T from '/three/three.module.js'
import {depth,vertical,ground,group,v} from './estate-craft.js'

const oak=0xa56437, walnut=0x5b311c, honey=0xc68e55
const cream=0xeee0c8, copper=0xc47541, brass=0xd4a360, iron=0x393632
const halfPi=Math.PI/2

// Roll the edges in world units so the enamel lip stays narrow even on a tall door.
function enamelShape(w,h,d,r){
  const geo=new T.BoxGeometry(w,h,d,5,5,5)
  const {position,normal}=geo.attributes
  const limit=v(w/2-r,h/2-r,d/2-r)
  const bevel=t=>Math.sign(t)*Math.max(0,(Math.abs(t)-.1)*2.5)
  for(let i=0;i<position.count;i++){
    const p=v().fromBufferAttribute(position,i)
    const c=v(Math.sign(p.x),Math.sign(p.y),Math.sign(p.z)).multiply(limit)
    const n=v(bevel(p.x/w),bevel(p.y/h),bevel(p.z/d)).normalize()
    c.addScaledVector(n,r)
    position.setXYZ(i,c.x,c.y,c.z)
    normal.setXYZ(i,n.x,n.y,n.z)
  }
  return geo
}

function fittings(a){
  const shapes=new Map()
  const use=(key,build)=>{
    if(!shapes.has(key))shapes.set(key,build())
    return shapes.get(key)
  }
  const {piece}=a
  a.surfaces.enamel=a.surfaces.glaze
  const rounded=(p,k,c,x,y,z,w,h,d,r,...angles)=>{
    const shape=use([w,h,d,r].join('/'),()=>enamelShape(w,h,d,r))
    piece(p,shape,k,c,x,y,z,1,1,1,...angles)
  }
  const turn=(p,k,c,x,y,z,profile,...scale)=>{
    const shape=use('turn'+profile.flat(),()=>new T.LatheGeometry(profile.map(pt=>new T.Vector2(...pt)),28))
    piece(p,shape,k,c,x,y,z,...(scale.length?scale:[1,1,1]))
  }
  const pipe=(p,k,c,x,y,z,r,points)=>{
    const geo=use('pipe'+[r,...points].flat(),()=>new T.TubeGeometry(
      new T.CatmullRomCurve3(points.map(pt=>v(...pt))),20,r,8,false))
    piece(p,geo,k,c,x,y,z,1,1,1)
  }
  return {...a,rounded,turn,pipe}
}

function cabinet(a,p,x,w,d,h,doors){
  const {beam,rod,oval,shade}=a
  const z=d/2
  shade(p,x,1,w*1.55,d*1.8,1.3)
  beam(p,'wood',walnut,x,4,0,w-4,8,d-6)
  beam(p,'wood',walnut,x,h/2+4,-2,w-.5,h-8,d-4)
  for(const y of [9,h-2])beam(p,'wood',oak,x,y,0,w,4,d)
  const width=w/doors
  for(let i=0;i<doors;i++){
    const cx=x+width*(i+.5-doors/2),side=i%2?-1:1
    const panel=h-31
    beam(p,'wood',oak,cx,panel/2+11,z-2.5,width-1,panel,4)
    for(const s of [-1,1]){
      beam(p,'wood',honey,cx+s*(width/2-3),panel/2+11,z,width>32?4.5:3,panel,2)
      beam(p,'wood',honey,cx,11+panel/2+s*(panel/2-2),z,width-10,4,2)
      beam(p,'brass',0x896541,cx-side*(width/2-1.5),11+panel/2+s*panel*.31,z+1,2,4,1)
    }
    beam(p,'wood',oak,cx,h-11,z-2,width-1,15,4)
    beam(p,'wood',honey,cx,h-11,z,width-8,10,1)
    for(const [u,y] of [[cx,h-11],[cx+side*(width/2-8),h-28]]){
      rod(p,'brass',brass,[u,y,z],[u,y,z+3.1],2)
      oval(p,'brass',brass,u,y,z+3.6,2.3,2.3,1.6)
    }
  }
}

function basin(a,p,x,y,z,w,d){
  const {rounded,rod,pipe,turn,oval}=a
  const pan=group(p,x,y,z)
  rounded(pan,'enamel',0xcebea6,0,-15,0,w,4,d,1.8)
  rounded(pan,'enamel',cream,0,-6,-d/2+5,w,16,10,1.8)
  rounded(pan,'enamel',cream,0,-6,d/2-2,w,16,4,1.75)
  for(const s of [-1,1]){
    rounded(pan,'enamel',cream,s*(w/2-2),-6,3,4,16,d-12,1.6)
    const u=s*10,t=-d/2+5
    turn(pan,'brass',brass,u,2,t,[[0,0],[3,0],[3,1],[2,2],[1.3,5],[0,5]])
    for(const k of [-1,1])rod(pan,'brass',brass,[u-3,7,t-2*k],[u+3,7,t+2*k],1.2)
    oval(pan,'enamel',s>0?0x476e86:0xba5040,u,7.7,t,1,.7,1)
  }
  const tap=-d/2+5
  pipe(pan,'brass',0xb69262,0,2,tap,1.35,[[0,0,0],[0,15,0],[0,20,3],[0,21,10],[0,17,15],[0,14,15]])
  for(const [h,dz] of [[2,0],[5,0],[16,15]])rod(pan,'brass',brass,[0,h,tap+dz],[0,h+2,tap+dz],4)
  turn(pan,'iron',iron,0,-13,3,[[0,0],[3,0],[3,.4],[1,.5],[0,.5]])
}

function range(a,p){
  const {beam,rod,turn,rounded,oval}=a
  for(const x of [-31,31])for(const z of [-20,20])beam(p,'iron',iron,x,4,z,7,8,6)
  rounded(p,'iron',0x393936,0,45,-3,82,75,58,2.7)
  beam(p,'iron',0x171615,0,84,-3,82,4,59)
  rounded(p,'iron',iron,0,36,26,78,50,5,2)
  rounded(p,'enamel',0x1a1819,0,35,29,63,30,2,.9)
  for(const x of [-31,31])rod(p,'brass',brass,[x,55,27],[x,55,35],4)
  rod(p,'brass',brass,[-34,55,35],[34,55,35],3)
  for(let i=-2;i<=2;i++){
    rod(p,'brass',brass,[i*14,72,25],[i*14,72,29],8)
    rod(p,'iron',iron,[i*14,72,29],[i*14,72,32],6)
    oval(p,'enamel',cream,i*14,74,32,.6,.8,.5)
  }
  for(const [x,z,s] of [[0,0,1],[-29,-12,.48],[29,-12,.48],[-29,12,.48],[29,12,.48]]){
    turn(p,'iron',0x292927,x,86,z,[[0,0],[14,0],[15,1],[14,2],[12,2],[12,1],[0,1]],s,1,s)
    for(let i=0;i<6;i++){
      const t=i*Math.PI/3
      beam(p,'iron',iron,x+Math.cos(t)*14*s,88.5,z-Math.sin(t)*14*s,10*s,5,1.8,0,t)
    }
  }
  const fire=group(p,0,87,0)
  const jet=new T.ConeGeometry(1.45,3.8,7)
  for(let i=0;i<26;i++){
    const t=i*Math.PI/13
    a.piece(fire,jet,'bulb',i%3?0x68d6ff:0xffc475,14*Math.cos(t),1.9,14*Math.sin(t),1,1,1)
  }
  const light=new T.PointLight(0xff9954,620,54)
  light.position.set(0,2,12)
  fire.add(light)
  fire.visible=false
  return cooking=>{fire.visible=!!cooking}
}

function hangingPans(a,p){
  const {rod,turn,beam,oval}=a
  rod(p,'iron',iron,[-65,161,0],[65,161,0],2.6)
  for(const x of [-60,60])rod(p,'brass',brass,[x,161,x<0?-28:-36],[x,161,2],4)
  for(const [x,r,y] of [[-51,12,124],[-23,14,114],[4,11,127],[30,13,118],[55,10,124]]){
    const z=x===-23||x===30?12:5
    rod(p,'iron',iron,[x,161,0],[x,154,z],1.7)
    beam(p,'wood',walnut,x,(y+154+r)/2,z,3.5,154-y-r+3,3)
    oval(p,'brass',brass,x,154,z,2.5,2.5,2)
    turn(p,'brass',copper,x,y,z,[[0,0],[8,0],[10,.7],[11,2],[12,6],[11,6],[10,3],[9,1],[0,1]],
      r/12,r/12,r/12,-halfPi)
    turn(p,'brass',0x9a4627,x,y,z+.4,[[0,0],[7,0],[7,.6],[0,.6]],r/12,1,r/12,halfPi)
  }
}

function fridge(a,p){
  const {rounded,beam,rod,oval}=a
  const ivory=0xd6bd92
  rounded(p,'enamel',ivory,0,78,-6,65,150,52,5)
  beam(p,'iron',iron,0,77,20,61,145,3)
  for(const [y,h] of [[54,100],[129,46]]){
    rounded(p,'enamel',ivory,0,y,25,65,h,11,4)
    const dy=h*.15
    for(const k of [-1,1]){
      rod(p,'brass',brass,[-24,y+k*dy,30],[-24,y+k*dy,36],4)
      beam(p,'iron',0x867457,31,y+h*.32*k,20,4,8,5)
    }
    rod(p,'brass',brass,[-24,y-dy,36],[-24,y+dy,36],3)
  }
  for(const x of [-24,24])for(const z of [-22,19])beam(p,'iron',iron,x,2,z,6,4,6)
  oval(p,'brass',brass,7,140,30.5,8,2,1)
  beam(p,'matte',cream,9,112,31,16,20,.5,0,0,-.1)
  oval(p,'enamel',0x99432d,8,120,31.5,2,2,1.2)
}

function pantry(a,p){
  const {beam,turn,rod,oval}=a
  for(const side of [-1,1])beam(p,'wood',walnut,36*side,128,-3,4,84,25)
  for(let i=0;i<3;i++){
    const y=94+i*32
    beam(p,'wood',oak,0,y-1.5,-3,72,3,25)
    beam(p,'wood',honey,0,y-1,9,73,3,2)
    for(let j=0;j<5;j++){
      const x=(j-2)*13
      const h=[14,19,22,13,17][(j+i*2)%5]
      const glaze=[0xa75f39,cream,0x6e8468,0xc7a074,0x827466][(j*3+i)%5]
      turn(p,'enamel',glaze,x,y,0,[[0,0],[4,0],[5,1],[5,11],[4,13],[4,14],[0,14]],1,h/14,1)
      rod(p,'wood',oak,[x,y+h,0],[x,y+h+2,0],9)
      oval(p,'brass',brass,x,y+h+2.5,0,1.8,1.4,1.8)
      if(j%2)turn(p,'enamel',0xf4dfbc,x,y+h*.45,0,[[5.05,-2],[5.05,2]])
    }
  }
}

function prepIsland(a,p){
  const {beam,rod,turn,rounded,oval,shade}=a
  cabinet(a,p,0,124,40,84,3)
  beam(p,'wood',honey,0,85,0,128,2,44)
  for(let i=-2;i<=2;i++)beam(p,'wood',i%2?0xcd9461:0xe0b582,0,88.5,i*9,131,5,8.96)
  const board=group(p,3,91,1)
  board.rotation.y=-.09
  rounded(board,'wood',0xefcc8b,0,1.5,0,52,3,31,1.3)
  // Full tang kitchen knife with a sloping point and riveted walnut scales.
  const knife=group(board,2,3.1,9)
  knife.rotation.y=.1
  const steel=new T.Shape()
  steel.moveTo(6,-2.5)
  steel.lineTo(-5,-2.5)
  steel.quadraticCurveTo(-10,-2.5,-14,2)
  steel.lineTo(6,2)
  steel.closePath()
  const blade=new T.ExtrudeGeometry(steel,{depth:.48,bevelEnabled:false})
  a.piece(knife,blade,'enamel',0xb7b9b7,0,.48,0,1,1,1,halfPi)
  rounded(knife,'wood',walnut,12,.8,0,13,1.6,3,.65)
  for(const x of [8,12,16])oval(knife,'brass',brass,x,1.6,0,.55,.22,.55)
  const carrot=group(board,-4,5.8,-4)
  carrot.rotation.y=.28
  turn(carrot,'matte',0xe97820,0,0,0,[[0,0],[3,0],[3,2],[1,16],[0,17]],1,1,1,0,0,-halfPi)
  for(let i=0;i<4;i++)turn(carrot,'matte',0xf6902c,-3-i*3,-.2,Math.sin(i)*1.7,
    [[0,0],[2.7,0],[2.7,1.6],[0,1.6]],1,1,1,0,.2*i,-halfPi)
  // Wheel-thrown produce bowl, with the rim and foot formed by the same profile.
  shade(p,-45,0,35,35,91.2)
  turn(p,'enamel',0x92a696,-45,91,0,[[0,0],[7,0],[7,1],[10,3],[13,7],[14,11],[13,11],[11.5,7],[8,3],[0,2]])
  for(const [x,y,z,c] of [[-6,9,2,0xbc3921],[5,9,4,0xe05c26],[3,9,-5,0xaa2f12],[-2,16,0,0xdb4a20]]){
    oval(p,'enamel',c,x-45,y+91,z,5.5,4.8,5.2)
    for(let j=0;j<3;j++)oval(p,'matte',0x586a27,x-45,y+95.6,z,2.7,.55,.7,0,Math.PI*j/3)
  }
  for(let i=0;i<3;i++){
    const x=39+8*i
    const stalk=group(p,x,94,2)
    stalk.rotation.y=-.21
    rod(stalk,'matte',0xecdfb1,[0,0,-4],[0,0,9],4)
    oval(stalk,'matte',0xf6eeca,0,0,9,3,3,5)
    for(let k=-1;k<=1;k++)oval(stalk,'matte',k?0x678342:0x879c49,k*1.4,1,-9,1.4,1.5,10,.12,k*.14)
  }
}

function towelRail(a,p){
  const {rod,piece}=a
  for(const x of [-17,17])rod(p,'brass',brass,[x,0,-10],[x,0,0],2.5)
  rod(p,'brass',brass,[-19,0,0],[19,0,0],2)
  const cloth=new T.Shape()
  cloth.moveTo(-2,-30)
  cloth.lineTo(-2,0)
  cloth.bezierCurveTo(-2,3,2,3,2,0)
  cloth.lineTo(3,-40)
  cloth.lineTo(2,-40)
  cloth.lineTo(1,0)
  cloth.bezierCurveTo(1,1.5,-1,1.5,-1,0)
  cloth.lineTo(-1,-30)
  cloth.closePath()
  const drape=new T.ExtrudeGeometry(cloth,{depth:23,steps:20,bevelEnabled:false})
  const pos=drape.attributes.position
  for(let i=0;i<pos.count;i++){
    const u=pos.getZ(i),h=pos.getY(i)
    const fold=Math.sin(u*.9)+.5*Math.sin(u*1.7)
    pos.setX(i,pos.getX(i)+fold*(-h/42))
    pos.setY(i,h+Math.sin(u*.4)*(-h/95))
  }
  drape.computeVertexNormals()
  piece(p,drape,'matte',0xcdad85,11.5,0,0,1,1,1,0,-halfPi)
}

function washroom(a){
  const {beam,turn,rod,rounded,oval,shade}=a
  const vanity=ground(a.scene,1347,339)
  vanity.name='Washstand'
  vanity.rotation.y=Math.atan(.152/depth)
  beam(vanity,'wood',walnut,0,123,7,55,47,10)
  beam(vanity,'enamel',0x718188,0,123,12.4,47,39,1)
  for(const s of [-1,1]){
    beam(vanity,'wood',honey,s*25,123,13,3,45,2)
    beam(vanity,'wood',honey,0,123+s*21,13,50,3,2)
  }
  beam(vanity,'brass',brass,0,151,11,43,6,22)
  beam(vanity,'bulb',0xffe4ac,0,149,20,37,4,6)
  basin(a,vanity,0,82,34,60,46)
  // Pedestal and exposed trap from the bowl to the wall.
  turn(vanity,'enamel',cream,0,1,34,[[0,0],[14,0],[14,2],[11,4],[7,8],[7,51],[10,59],[15,64],[0,64]])
  rod(vanity,'iron',iron,[0,50,0],[0,50,32],5)
  shade(vanity,0,34,55,46,2.7)
  towelRail(a,group(vanity,-55,123,12))
  turn(vanity,'enamel',0x749b93,21,84,16,[[0,0],[3,0],[3,9],[2,10],[2,12],[0,12]])
  rod(vanity,'brass',brass,[21,96,16],[21,99,16],1.7)
  rod(vanity,'brass',brass,[20,99,16],[25,99,16],1.5)
  const WC=ground(a.scene,1460,346)
  WC.name='Water closet'
  WC.rotation.y=-.76
  rounded(WC,'enamel',cream,0,56,15,44,39,18,3.2)
  rounded(WC,'enamel',cream,0,77,15,45,4,20,1.9)
  oval(WC,'brass',brass,0,79,15,3.2,1.1,3.2)
  rounded(WC,'enamel',cream,0,23,18,22,44,20,4)
  turn(WC,'enamel',cream,0,1,44,[[0,0],[14,0],[14,2],[12,5],[10,18],[13,22],[18,25],
    [20,31],[20,37],[19,39],[15,39],[14,35],[11,27],[5,22],[0,22]],1,1,1.24)
  turn(WC,'enamel',0xe1d0af,0,40,44,[[15,0],[20,0],[20,2],[19,3],[14,3],[14,1],[15,0]],1,1,1.24)
  oval(WC,'enamel',0x889690,0,31,44,11,.25,14)
  shade(WC,0,35,73,92,2.7)
}

export function kitchenAndBath(craft){
  const a=fittings(craft)
  const {scene,beam,rod,turn,oval}=a
  // Preserve the original kettle base at (678,186) and all four enamel mug
  // contacts. The active kettle, cups and oven gloves live in furnishings().
  const run=ground(scene,678,186+91*vertical)
  run.name='Farmhouse kitchen'
  run.rotation.y=Math.atan(.1/depth)
  const cooking=range(a,run)
  for(const [x,w,n] of [[-66,50,1],[87,92,2],[220,38,1]]){
    cabinet(a,run,x,w,54,85,n)
    beam(run,'stone',0xd9b68a,x,88,0,w,6,57)
  }
  cabinet(a,run,167,68,54,74,2)
  basin(a,run,167,90,0,68,57)
  const back=group(run,67,0,-77)
  beam(back,'wood',walnut,0,42.5,0,328,85,90)
  beam(back,'wood',honey,0,88,1.5,328,6,94)
  pantry(a,group(back,0,0,-14))
  hangingPans(a,group(back,-124,0,-28))
  // Swivel light reaches over the counter from a wall bracket under the cornice.
  beam(back,'brass',brass,31,160,-66,8,14,10)
  rod(back,'brass',brass,[31,160,-65],[43,160,39],2.6)
  rod(back,'iron',iron,[43,145,39],[43,160,39],2)
  turn(back,'brass',copper,43,141,39,[[14,0],[15,1],[12,4],[5,7],[4,10],[0,10]])
  oval(back,'bulb',0xffedbe,43,141,39,6,7,6)
  // Two brackets meet the sloped removable glove rail in tableware.kitchenRack.
  const rackZ=(128+139*vertical)/depth
  for(const offset of [-8,40]){
    const pos=run.worldToLocal(v(738+offset*Math.cos(.065),139+offset*Math.sin(.065),rackZ))
    rod(run,'iron',iron,[pos.x,91,pos.z],[pos.x,pos.y,pos.z],2.5)
  }
  const herbs=group(back,144,91,24)
  turn(herbs,'matte',0xad5e35,0,0,0,[[0,0],[7,0],[10,15],[11,15],[11,18],[8,18],[8,16],[0,16]])
  for(let i=0;i<12;i++){
    const t=i*2.4,r=i%3?9:5,h=27+i%4*4
    const x=Math.cos(t)*r,z=Math.sin(t)*r
    rod(herbs,'matte',0x536438,[0,16,0],[x,h,z],.8)
    oval(herbs,'matte',i%2?0x738c45:0x526436,x,h,z,2.7,1.1,6,.6,-t+halfPi)
  }
  fridge(a,group(run,274,0,-66))
  const island=ground(scene,702,312)
  island.name='Butcher block'
  island.rotation.y=.26
  prepIsland(a,island)
  washroom(a)
  return cooking
}
