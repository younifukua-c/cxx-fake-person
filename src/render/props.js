import {feet} from '../core/room.js'
import {planPoint} from '../core/plan-angle.js'
import {stoveBack,vapor} from './kitchen-heat.js'
import {smooth} from '../core/gait.js'

const mix=(a,b,k)=>a+(b-a)*k
const between=(a,b,k)=>[mix(a[0],b[0],k),mix(a[1],b[1],k)]
const point=(p,i)=>[p.x+(p.palms?.[i][0]||0),feet(p)+(p.palms?.[i][1]||-124)]
const palms=p=>between(point(p,0),point(p,1),.5)

function polygon(ctx,points,color){
  ctx.beginPath()
  for(const p of points)ctx.lineTo(...p)
  ctx.closePath()
  ctx.fillStyle=color
  ctx.fill()
}
function beam(ctx,from,to,color,width){
  ctx.strokeStyle=color;ctx.lineWidth=width
  ctx.beginPath();ctx.moveTo(...from);ctx.lineTo(...to);ctx.stroke()
}
function oval(c,x,y,w,h,color){
  c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,0,0,Math.PI*2);c.fill()
}

// Reuse the wood, floor and brass edging of the room for the small service
// passage and the two faces of its hinged crate. The moving lid shares its
// rear edge with the original floor painting.
export function furnishings(c,art,print=false,models=null){
  const hatch=new Path2D('M434 770 L480 624 L560 738 L604 804 L573 829 L472 866 L433 846 Z')
  const gate=new Path2D('M444 770 L446 592 L477 616 L568 744 L573 820 L482 850 L438 840 Z')
  const floor=document.createElement('canvas')
  floor.width=1672;floor.height=941
  const layer=floor.getContext('2d')
  layer.drawImage(art,0,0,1672,941)
  if(!print&&!models)stoveBack(layer)
  const crop=(x,y,w,h,u,v,a,b)=>layer.drawImage(art,x*art.width/1672,y*art.height/941,w*art.width/1672,h*art.height/941,u,v,a,b)
  layer.save()
  layer.clip(gate)
  crop(833,684,160,67,428,750,172,103)
  crop(864,711,154,42,434,712,187,50)
  const dim=layer.createLinearGradient(455,665,506,866)
  dim.addColorStop(0,'#1c0f08d9');dim.addColorStop(1,'#20120935')
  layer.fillStyle=dim;layer.fillRect(428,581,206,290)
  layer.restore()
  layer.save()
  layer.clip(hatch)
  crop(302,850,97,33,426,820,120,43)
  layer.restore()
  // Inner face of the rear doorpost.
  polygon(layer,[[437,598],[456,608],[463,755],[449,788],[434,780]],'#1a0e07')
  crop(974,393,14,133,438,602,13,173)
  beam(layer,[451,611],[458,756],'#8b5930',2)
  // Door casing and the threshold follow the perspective of the cut wall.
  layer.save()
  layer.clip(gate)
  for(let i=0;i<6;i++){
    const u=438+i*24
    beam(layer,[u,740],[u+33,842],'#170c074f',1.5)
  }
  layer.restore()
  const molding=(a,b,w)=>{
    beam(layer,a,b,'#160c06',w+4)
    beam(layer,a,b,'#422616',w)
    beam(layer,[a[0]-2,a[1]],[b[0]-2,b[1]],'#654023',w*.48)
    beam(layer,[a[0]-w/2,a[1]],[b[0]-w/2,b[1]],'#97613b',1.4)
  }
  molding([454,757],[535,844],7)
  molding([557,742],[560,831],15)
  molding([445,597],[558,750],13)
  beam(layer,[437,591],[553,744],'#a17b4d',2)
  for(const [x,y] of [[448,607],[552,741],[559,762],[560,817]]){
    oval(layer,x,y,2.4,2.8,'#0d0905')
    oval(layer,x-1,y-1,1.4,1.3,'#936a36')
  }
  function chest(box){
    if(!box.lid)return
    const a=[302,723],b=[401,704],d=[326,752],e=[426,733]
    const angle=box.lid*1.85
    const u=24*Math.cos(angle),v=29*Math.cos(angle)-60*Math.sin(angle)
    const left=[302+u,723+v],right=[401+u,704+v]
    polygon(c,[a,b,e,d],'#98673c')
    polygon(c,[[308,724],[399,708],[420,732],[328,747]],'#1f120a')
    polygon(c,[[318,733],[408,720],[420,732],[328,747]],'#492c18')
    beam(c,d,e,'#d8a163',2)
    c.save()
    c.setTransform(...matrix(c.getTransform(),.99,-.19,u/32,v/32,a[0],a[1]))
    c.drawImage(floor,307,751,96,38,0,0,100,32)
    c.fillStyle='#3319026b';c.fillRect(0,0,100,32)
    c.restore()
    beam(c,left,right,'#4c3019',7)
    beam(c,left,right,'#bf8952',1.6)
    for(const x of [8,82])beam(c,[302+x,723-x*.19],[302+x+u*.23,723-x*.19+v*.23],'#201508',5)
    if(!box.taken&&box.phase<.56)provisionTin(c,models,376,728,.86)
  }
  function room(box,heat,people,time){
    c.drawImage(floor,0,0)
    if(models)models.room(c,box,heat,people,time)
    else chest(box)
  }
  const objects=carriedObjects(c,print,models)
  return {room,objects,floor}
}

function provisionTin(c,models,x,y,s){
  if(models)return models.provisions(c,x,y,s)
  c.save();c.translate(x,y);c.scale(s,s)
  const metal=c.createLinearGradient(-13,0,13,0)
  ;['#27170f','#835b3e','#ead89b','#805535','#332219'].forEach((v,i)=>metal.addColorStop(i/4,v))
  oval(c,0,12,14,5,'#271709')
  c.fillStyle=metal;c.fillRect(-13,-13,26,26)
  c.fillStyle='#9f351fbe';c.fillRect(-13,-9,26,17)
  oval(c,0,0,8,6,'#e6b869')
  c.fillStyle='#9c3221';c.fillRect(-4,-1,8,3)
  oval(c,0,-13,13.6,5,'#eec180')
  oval(c,0,-13,11.6,4,'#7b573a')
  oval(c,-2,-14,7,2,'#baa472')
  c.restore()
}

export function carriedObjects(c,print,source){
  function objects(props,all,time,frame){
    const {box,soup,pass}=props
    const lifting=box.phase>=.56&&box.phase<.8
    if(!lifting&&!soup.owner)return false
    const models=typeof source==='function'?source():source
    const player=all.find(p=>p.id==='zhou')
    function projected([x,y],base){
      if(!frame?.angle)return [x,y]
      const [u,v]=planPoint(frame,x,base,base-y)
      return [(u-frame.x)/frame.scale,(v-frame.y)/frame.scale]
    }
    const hands=p=>projected(palms(p),feet(p))
    if(lifting){
      const lift=smooth(.56,.69,box.phase)
      const pickup=models?.pickup?.length?models.pickup:[376,728]
      const pos=between(projected(pickup,pickup[1]+82),projected(point(player,0),feet(player)),lift)
      pos[1]+=smooth(.68,.8,box.phase)*21
      provisionTin(c,models,...pos,(models?mix(.86,1,lift):1)-smooth(.735,.8,box.phase)*.94)
    }
    if(!soup.owner)return
    let owner=all.find(p=>p.id===soup.owner)
    let center=hands(owner)
    if(pass?.t){
      const other=pass.partner.person
      center=between(hands(pass.pickup?other:player),hands(pass.pickup?player:other),soup.blend)
    }
    const [x,y]=center
    const scale=owner.height/221
    c.save()
    c.translate(x,y-2);c.scale(scale,scale)
    if(models){
      models.exchange(c,owner.heatGear==='towel')
      vapor(c,0,-8,time,soup.steam,.85)
      c.restore()
      return
    }
    if(owner.heatGear==='towel'){
      polygon(c,[[-21,5],[17,5],[20,16],[-21,14]],'#ddc89c')
      polygon(c,[[-21,10],[20,12],[20,13],[-21,11]],'#913422')
    }
    if(print){
      polygon(c,[[-19,-3],[19,-3],[15,6],[8,12],[-9,12],[-16,7]],'#09141d')
      oval(c,0,-4,19,5,'#09141d')
      oval(c,0,-5,17,3.2,'#ffe4a6')
      oval(c,1,-5,13,1.6,'#ed8927')
      vapor(c,0,-8,time,soup.steam,.85)
      c.restore()
      return
    }
    const enamel=c.createLinearGradient(-18,0,18,0)
    enamel.addColorStop(0,'#725038');enamel.addColorStop(.39,'#f9dcaa');enamel.addColorStop(1,'#795135')
    c.fillStyle=enamel;c.beginPath()
    c.moveTo(-18,-4);c.bezierCurveTo(-14,16,14,16,18,-4);c.fill()
    oval(c,0,-4,18,7,'#1b313c')
    oval(c,0,-4,16.8,5.8,'#fbdeb4')
    oval(c,0,-3,15.7,4.3,'#b76d29')
    oval(c,-5,-4,3,1.6,'#667136');oval(c,7,-2,2.5,1.2,'#70813b')
    vapor(c,0,-8,time,soup.steam,.85)
    c.restore()
  }
  return objects
}

function matrix(base,...coefficients){
  const m=base.multiply(new DOMMatrix(coefficients))
  return [m.a,m.b,m.c,m.d,m.e,m.f]
}
