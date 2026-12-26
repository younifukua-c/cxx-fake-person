import * as T from '/three/three.module.js'
import {noise,paint} from './garden-craft.js'

// The dining room is on the negative-Z side. Keep the front lip behind
// the round stool. The crest clears the cabinet crown and the cutaway cap.
const left=23,right=105,sill=88,spring=147,crown=170
const centre=(left+right)/2,walnut=0x65361e,oak=0xb9773f,gold=0xdba363
const relief=(path,depth,bevel=0)=>new T.ExtrudeGeometry(path,{
  depth,curveSegments:22,bevelEnabled:bevel>0,bevelSize:bevel,bevelThickness:bevel,bevelSegments:2
})

// Lime wash, scuffed sill and contact shade mapped in one continuous wall
// coordinate system, including the two shoulders above the curved opening.
function limewash(width,height){
  return paint(512,(ctx,n)=>{
    const random=noise(763)
    ctx.fillStyle='#f3ead9'
    ctx.fillRect(0,0,n,n)
    for(const size of [48,17,6,2]){
      const tile=document.createElement('canvas')
      tile.width=Math.ceil(n/size)
      tile.height=Math.ceil(n/size*.6)
      const c=tile.getContext('2d')
      for(let y=0;y<tile.height;y++)for(let x=0;x<tile.width;x++){
        c.fillStyle=random()<.55?'rgba(102,66,38,.078)':'rgba(255,253,220,.38)'
        c.fillRect(x,y,1,1)
      }
      ctx.drawImage(tile,0,0,n,n)
    }
    ctx.scale(n/width,-n/height)
    ctx.translate(0,-height)
    function shade(x,y,u,v,w,h){
      const g=ctx.createLinearGradient(x,y,u,v)
      g.addColorStop(0,'#33190b99')
      g.addColorStop(.32,'#49250e3d')
      g.addColorStop(1,'#42251700')
      ctx.fillStyle=g
      ctx.fillRect(x,y,w,h)
    }
    shade(0,69,0,91,width,22)
    shade(0,height-12,0,height-38,width,-26)
    shade(5,0,18,0,13,height)
    shade(width-5,0,width-26,0,-21,height)
    shade(244,0,261,0,17,178)
    shade(126,0,110,0,-16,178)
    shade(10,sill-5,10,sill-25,108,-20)
    ctx.beginPath()
    ctx.moveTo(left-7,sill)
    ctx.lineTo(left-7,spring+3)
    ctx.quadraticCurveTo(centre,2*crown-spring+13,right+7,spring+3)
    ctx.lineTo(right+7,sill)
    for(const line of [15,9,5,3]){
      ctx.lineWidth=line
      ctx.strokeStyle='#45230f26'
      ctx.stroke()
    }
  })
}

function shell(a,p,width,h){
  const outline=new T.Shape()
  outline.moveTo(0,0)
  outline.lineTo(0,h)
  outline.lineTo(width,h)
  outline.lineTo(width,0)
  outline.closePath()
  // Cut into the timber lining on all four sides. Coplanar plaster and
  // oak flicker at normal play distance, especially on the horizontal sill.
  const inset=1.2,pass=new T.Path()
  pass.moveTo(left-inset,sill-inset)
  pass.lineTo(right+inset,sill-inset)
  pass.lineTo(right+inset,spring)
  pass.quadraticCurveTo(centre,2*(crown+inset)-spring,left-inset,spring)
  pass.closePath()
  outline.holes.push(pass)
  const geo=relief(outline,17)
  const {position,uv}=geo.attributes
  for(let i=0;i<position.count;i++)uv.setXY(i,position.getX(i)/width,position.getY(i)/h)
  const coat=a.surfaces.plaster.clone()
  coat.map=limewash(width,h)
  coat.color.setScalar(1)
  coat.normalScale.setScalar(.165)
  a.surfaces.receptionLime=coat
  a.piece(p,geo,'receptionLime',0xe4b47d,0,0,-17,1,1,1)
}

// Milled walnut archivolt. Map the same oak scan used by the furniture
// along the curve, so the grain follows the arch round both ends.
function arch(a,p,offset,band,z,depth,tint){
  const shape=new T.Shape()
  const peak=crown+offset
  // All three profiles land on the same horizontal impost.
  shape.moveTo(left-offset,spring)
  shape.quadraticCurveTo(centre,2*peak-spring,right+offset,spring)
  shape.lineTo(right+offset+band,spring)
  shape.quadraticCurveTo(centre,2*(peak+band)-spring,left-offset-band,spring)
  shape.closePath()
  const geo=relief(shape,depth,.29)
  const {position,uv}=geo.attributes
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),u=(x-centre)/(centre-left+offset)
    uv.setXY(i,.29+(y-peak+(peak-spring)*u*u+position.getZ(i)*.45)*.008,x/128)
  }
  a.piece(p,geo,'wood',tint,0,0,z,1,1,1)
}

function frame(a,p){
  const {beam,oval}=a
  arch(a,p,0,7.5,-18,25,0xffdbad)
  arch(a,p,1.1,1.55,7,1.1,0xffedc6)
  arch(a,p,7,2.2,0,8,0xffdbad)
  const key=new T.Shape()
  key.moveTo(-5,0)
  key.lineTo(5,0)
  key.lineTo(7,14)
  key.lineTo(-7,14)
  key.closePath()
  a.piece(p,relief(key,4,.55),'wood',0xf2c28a,centre,crown-2,6,1,1,1)
  beam(p,'wood',oak,centre,crown+12,9,15,2,6)
  beam(p,'iron',0xa67439,centre,crown+5,10.4,4.4,4.4,1,0,0,Math.PI/4)
  oval(p,'iron',0xebc681,centre,crown+5,11,1.5,1.5,.8)
  const support=new T.Shape()
  support.moveTo(0,0)
  support.lineTo(0,14)
  support.lineTo(10,14)
  support.lineTo(10,12)
  support.bezierCurveTo(3,10,6,4,0,0)
  const corbel=relief(support,4,.4)
  for(const sign of [-1,1]){
    const x=sign<0?left:right
    beam(p,'wood',walnut,x+sign*3.8,118,-5.5,7.6,61,25)
    beam(p,'wood',oak,x+sign*1.8,118,7,1.6,60,2)
    beam(p,'wood',oak,x+sign*8,118,4,2.3,64,9)
    for(const [y,w,d] of [[90,10,9],[144,11,10],[147,13,11]])
      beam(p,'wood',y===146?walnut:oak,x+sign*4,y,d/2,w,3,d)
    a.piece(p,corbel,'wood',0xe5a46a,x+sign*4+2,68,2,1,1,1,0,-Math.PI/2)
    for(const y of [99,140])oval(p,'iron',0xc58f53,x+sign*5,y,7.4,.85,.85,.6)
  }
  for(const [y,w,z,d,h,tint] of [[80,101,2,10,5,walnut],[83,108,-4,32,3,oak],
    [86,111,-4,36,4,walnut],[87.2,111,14,1.4,1.3,0xcc8a4b]])
    beam(p,'wood',tint,centre,y,z,w,h,d)
}

// Keep the central part of the serving ledge clear. The little slipware
// jug sits just inside the near edge, with the handle turned into the room.
function sillJug(a,p){
  const x=left+16,z=-1,ivory=0xffecc8,teal=0x41615a
  const profile=[[0,0],[5.8,0],[6,.65],[5.6,1.3],[7.5,4.6],[8,7.7],[7.4,11],
    [5,14.2],[4.6,16],[5,18.8],[5.4,19.2],[5.4,20],[4.5,20],[4.1,19.5],[3.9,15],[0,14]]
  const jug=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),28)
  const handle=new T.CatmullRomCurve3([[4.5,17],[10.3,16.9],[10.9,12.5],[7.25,7.7]]
    .map(([r,y])=>new T.Vector3(r*.88,y,r*.48)))
  a.shade(p,x,z,31,25,sill+.13)
  a.piece(p,jug,'china',ivory,x,sill,z,1,1,1)
  a.piece(p,new T.TubeGeometry(handle,16,1,7),'china',ivory,x,sill,z,1,1,1)
  const stripe=new T.TorusGeometry(1,.036,5,30)
  for(const [h,r,t] of [[2.3,6.24,1],[8.6,7.87,2.4],[10.2,7.59,1],[19.7,5.42,2]])
    a.piece(p,stripe,'china',teal,x,sill+h,z,r,r,r*t,Math.PI/2)
  const rng=noise(835),petal=new T.SphereGeometry(1,7,4)
  for(let i=0;i<9;i++){
    const angle=i*2.4,radius=6+rng()*11
    const dx=Math.cos(angle)*radius,dz=Math.sin(angle)*radius*.56
    const h=30+rng()*14-radius*.28
    const at=t=>[x+dx*t,sill+17+(h-17)*t,z+dz*t]
    a.rod(p,'matte',0x969151,at(0),at(1),.43)
    for(const sign of [-1,1]){
      const [u,y,v]=at(.39+rng()*.42)
      a.oval(p,'foliage',i%2?0x859657:0x617044,u+sign*2,y+1,v,3.2,.75,1.1,0,.5*sign,.5*sign)
    }
    const [u,y,v]=at(1)
    for(let j=0;j<5;j++){
      const theta=j*2*Math.PI/5
      a.piece(p,petal,'matte',i%3?0xffedcd:0xdf9d3d,u+Math.cos(theta)*1.2,y+Math.sin(theta),v,.98,1.1,.85)
    }
    a.piece(p,petal,'matte',0xd38e2a,u,y,v+.76,.86,.81,.84)
  }
}

function panels(a,p,width){
  const {beam}=a
  const end=width-6,count=9,step=(end-6)/count
  beam(p,'wood',0x281913,width/2,34,.6,width,67,1.2)
  for(let i=0;i<count;i++){
    const x=6+step*(i+.5)
    beam(p,'wood',i%3===1?0x845338:0x74452d,x,35,1.45,step-9,41,2)
    for(const sign of [-1,1]){
      beam(p,'wood',oak,x+sign*(step-8)/2,35,2.9,1.75,43,2.2)
      beam(p,'wood',sign>0?walnut:oak,x,35+sign*21,2.8,step-9,1.7,2)
    }
    if(i)beam(p,'wood',walnut,x-step/2,35,2.5,5.2,48,5)
  }
  for(const [y,h,d,color] of [[4,8,7,walnut],[10,4,5.8,oak],[13,2,4,walnut],
    [58,4,5,walnut],[62,3,6.5,oak],[65,3,7.5,walnut],[67,1.3,8,gold]])
    beam(p,'wood',color,width/2,y,d/2,width,h,d)
  for(const x of [0,width]){
    beam(p,'wood',walnut,x,100,-6,15,201,29)
    beam(p,'wood',oak,x+(x?-6:6),100,8,2,198,3)
    for(const y of [8,181,188])beam(p,'wood',y===181?oak:walnut,x,y,-4,18,6,29)
  }
  for(const [y,h,d,c] of [[185,2,20,oak],[190,8,22,walnut],[196,4,26,oak],[201,7,29,walnut]])
    beam(p,'wood',c,width/2,y,-5,width+13,h,d)
}

export function receptionWall(a,p,width){
  shell(a,p,width,201)
  panels(a,p,width)
  frame(a,p)
  sillJug(a,p)
}
