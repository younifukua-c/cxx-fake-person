// A layered linocut puppet, projected from the shared foot, spine, hand
// and prop transforms. All measurements here are in the actor's local units.
import {Vector3} from '/three/three.module.js'
import {depth} from '../core/gait.js'
import {palm,vertical as up} from './actor-contacts.js'
const ink='#08131d',navy='#122b38',paper='#ffdc96',gold='#ffab46'
const skin={
  zhou:['#eea660','#9f482b'],dad:['#cd7e47','#743a26'],
  gu:['#c77a48','#793b2f'],mom:['#edaa6b','#984b2d']
}
const dyes={
  zhou:['#397b96','#21546d','#78b3c3'],
  gu:['#ff6116','#b83b11','#ffb438'],
  mom:['#a13626','#652022','#e05a32'],
  dad:['#a85125','#633129','#df8a39']
}

function cut(c,color,...v){
  c.beginPath();c.moveTo(v[0],v[1])
  for(let i=2;i<v.length;i+=2)c.lineTo(v[i],v[i+1])
  c.closePath();c.fillStyle=color;c.fill()
}
function disk(c,x,y,r,color){
  c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fillStyle=color;c.fill()
}
function along(c,a,b){
  const x=b[0]-a[0],y=b[1]-a[1]
  c.save();c.translate(a[0],a[1]);c.rotate(-Math.atan2(x,y))
  return Math.hypot(x,y)
}
function boot(c,at,dir){
  c.save();c.translate(at[0],at[1]);c.scale(dir<0?-1:1,1)
  const toe=58+Math.abs(dir)*82
  cut(c,ink,-39,-64,32,-62,52,-10,toe,-4,toe-18,22,-44,25)
  cut(c,'#52352a',-30,-60,28,-60,45,-7,toe-7,1,toe-17,11,-32,15)
  cut(c,'#ab6632',-27,-48,27,-56,-15,-39,-26,-6)
  cut(c,'#cc8753',31,-16,toe-6,-1,toe-38,4)
  cut(c,ink,-35,1,36,-22,6,6,-32,14)
  cut(c,'#b06937',-52,22,toe-14,19,toe-23,26,-52,29)
  c.restore()
}
function leg(c,a,b,d,dir,near,id){
  const fabric=id==='zhou'?'#463630':id==='gu'?'#35372b':id==='dad'?'#24313a':'#42282c'
  const length=along(c,a,b)
  cut(c,ink,-68,-44,72,-32,40,length+18,33,length+46,-50,length+24,-58,length-7)
  cut(c,fabric,-60,0,62,0,23,length*.67,31,length-19,-12,length-6,-41,length-74,-57,length-19)
  cut(c,ink,-54,length-48,23,length-23,-18,length-16)
  if(near)cut(c,'#bd895a',-62,10,-55,10,-51,length*.63)
  if(id==='gu'||id==='zhou'){
    cut(c,ink,24,54,75,47,71,132,29,147)
    cut(c,fabric,31,61,68,58,65,119,33,135)
    cut(c,'#9c704a',32,59,68,54,42,71)
  }
  c.restore()
  const drop=along(c,b,d)
  cut(c,ink,-40,-27,46,-29,35,drop-78,45,drop-62,31,drop+4,-35,drop+8,-37,drop-92,-61,drop-65)
  cut(c,fabric,-37,-6,32,3,18,drop-70,-29,drop-60,0,drop-85,-31,drop-112)
  cut(c,ink,-36,38,16,12,-33,57)
  cut(c,ink,-24,drop-117,26,drop-92,13,drop-69)
  cut(c,'#684f39',-43,drop-73,18,drop-97,-24,drop-66)
  c.restore()
  boot(c,d,dir)
}

function arm(c,part,id,holding){
  const [body,shade,light]=dyes[id]
  const {a,b,w,palm,sign}=part
  const [lit,warm]=part.gear==='amber'?['#e39143','#963d18']:part.gear==='blue'?['#689eb2','#253945']:skin[id]
  const rain=id==='gu',short=id==='zhou'
  const h=along(c,a,b)
  cut(c,ink,-48,-13,-17,-45,43,-21,54,h+7,-39,h+32,-57,h-45)
  cut(c,body,-39,-10,-21,-31,32,-8,47,h-11,-32,h+19,-47,h-43)
  cut(c,shade,-41,16,-21,41,-6,h+6,-33,h+17)
  cut(c,light,24,-9,33,-7,43,h*.55)
  cut(c,shade,15,h*.4,39,h*.33,13,h*.61,46,h*.58,15,h*.8)
  cut(c,shade,-36,h*.59,33,h*.72,-37,h*.74)
  if(rain){
    cut(c,ink,-13,18,26,25,24,59,3,72,-16,56)
    cut(c,gold,-6,29,20,33,17,54,3,62,-9,53)
  }
  if(short){
    cut(c,ink,-51,h-25,54,h-44,54,h-7,-49,h+13)
    cut(c,light,-51,h-27,50,h-51,53,h-31,-49,h-11)
  }
  c.restore()
  const t=along(c,b,w)
  cut(c,ink,-42,-22,34,-24,39,t+10,-34,t+17)
  if(short){
    cut(c,warm,-33,-9,27,-19,31,t,-25,t,-35,t*.29)
    cut(c,lit,-22,-6,26,-16,24,t-14,-4,t-2,8,t*.28)
    cut(c,paper,25,-1,29,t*.57,15,11)
    cut(c,navy,-46,-14,37,-27,44,-8,-39,12)
    cut(c,light,-47,-13,38,-31,40,-20,-38,0)
  }else{
    cut(c,body,-34,-18,29,-12,rain?65:44,t+6,-39,t-8)
    cut(c,shade,-32,18,-3,65,-8,t-9,-38,t-9)
    cut(c,ink,-27,t-17,35,t-61,13,t-13)
    cut(c,light,23,-9,31,-8,rain?56:41,t-9)
    cut(c,shade,-35,t-30,41,t-26,37,t-13,-29,t-7)
  }
  c.restore()
  const n=along(c,w,palm)
  c.scale(sign,1)
  cut(c,ink,-27,-10,26,-7,34,n-3,18,n+33,-13,n+39,-29,n+19)
  cut(c,warm,-22,-9,16,-7,26,n-7,13,n+24,-10,n+30,-21,n)
  cut(c,lit,-15,-9,14,-6,23,n-11,6,n+13,3,n-7,-22,n-10)
  cut(c,ink,-17,n-27,-39,n-17,-45,n+6,-30,n+8,-9,n-2)
  cut(c,lit,-21,n-26,-33,n-14,-36,n+1,-26,n-4,-1,n-15)
  cut(c,ink,7,n+32,13,n+2,15,n+20)
  if(holding)cut(c,paper,-39,n-15,-22,n-26,-26,n-17)
  if(part.gear==='towel'){
    cut(c,paper,-28,n+12,32,n+6,36,n+68,-23,n+63)
    cut(c,'#943722',-24,n+47,34,n+51,35,n+56,-24,n+51)
  }
  c.restore()
}

function pack(c,lean){
  c.save();c.translate(-lean*115,80);c.rotate(-.2)
  cut(c,ink,-117,-70,-74,-110,59,-91,118,-24,125,146,97,186,-91,174,-121,105)
  cut(c,'#362826',-95,59,92,37,92,53,-96,80)
  cut(c,'#81472b',-94,81,-87,136,-101,83,-92,18,82,1)
  cut(c,ink,-121,17,-145,-45,-123,-96,64,-123,95,-48,80,-1)
  disk(c,-70,-45,54,'#95512e');disk(c,-70,-45,42,ink)
  disk(c,-70,-45,24,'#7e462c');disk(c,-70,-45,12,ink)
  cut(c,paper,-118,-81,-79,-102,33,-118,-82,-94)
  cut(c,'#c88d48',31,-111,41,-109,47,-16,39,-15)
  c.restore()
}
function torso(c,id,shoulders,hip,forward,t){
  const [color,shade,light]=dyes[id]
  const dir=forward[0]<-.08?-1:1,side=Math.abs(forward[0])
  const facing=forward[2]>0,guest=id==='gu',mom=id==='mom'
  const length=along(c,shoulders,hip)
  c.scale(dir*(1-.23*side),Math.max(.59,length/309))
  if(guest&&facing)pack(c,side)
  if(id==='zhou'){
    const wave=22*Math.sin(t*3.5)
    cut(c,ink,-57,239,-134,257,-253,288+wave,-185,303+wave,-234,381+wave,-64,303)
    cut(c,gold,-80,253,-232,289+wave,-193,276+wave)
  }
  cut(c,ink,-143,2,-65,-59,57,-60,143,-6,110,224,128,333,12,308,-128,325,-106,236)
  cut(c,color,-135,0,-65,-54,52,-48,131,-6,113,126,87,242,-114,252,-103,129)
  cut(c,shade,-120,19,-41,114,-68,96,-31,208,40,236,-108,246,-100,137)
  cut(c,light,-110,-12,-57,-48,29,-47,-55,-37)
  const front=side*74
  cut(c,ink,-66,-37,front+11,36,front+64,-19,52,-53,-38,-60)
  cut(c,ink,118,47,89,146,105,125,81,205,114,138)
  if(guest){
    cut(c,color,-116,175,78,176,130,130,179,435,10,329,-77,450,-68,349,-178,481,-119,225)
    cut(c,shade,-114,251,-18,299,-74,399,-63,333,-157,448)
    cut(c,ink,53*side-12,17,89*side-16,190,22+42*side,337,67+42*side,392,37+51*side,65)
    cut(c,ink,-107,-16,-167,-94,-38,-122,126,-81,148,-18,11,21)
    cut(c,color,-114,-23,-154,-96,-45,-115,95,-76,138,-29,31,-20,-52,28)
    cut(c,light,-149,-92,-49,-116,100,-76,8,-86,-72,-91)
    cut(c,shade,-118,-27,44,-47,-57,9)
    cut(c,ink,-85,-23,-61,-23,-80,101,-67,147,-105,108)
    if(facing){
      cut(c,ink,110,-18,42,51,6,131,-93,215,-93,192,-11,114)
      cut(c,'#79503a',91,-2,35,49,0,119,-93,199,8,127,45,53)
      cut(c,light,60,32,70,40,51,64,39,54)
      cut(c,shade,-95,236,-25,226,-27,289,-103,299)
      cut(c,ink,-92,234,-23,225,-42,245,-89,253)
      cut(c,light,-85,235,-38,231,-85,245)
      cut(c,light,78,186,93,146,99,256)
    }else pack(c,side*.65)
  }else if(mom){
    cut(c,paper,-119,167,120,158,171,454,-170,448)
    cut(c,'#e1a461',-105,178,-31,203,-84,235,-154,439)
    cut(c,ink,-126,170,114,152,123,164,-125,188)
    cut(c,paper,-96,169,-210,131,-198,183,-119,174,-193,301,-143,259)
    cut(c,light,-87,-26,-44,48,8,36,-53,35)
    cut(c,shade,0,60,78,130,16,98,-100,144)
    if(facing){
      cut(c,'#cb8045',-76,247,50,240,45,328,-39,341,-71,323)
      cut(c,paper,-68,257,42,250,39,322,-36,334,-65,316)
      cut(c,'#bd6438',-157,421,162,427,163,436,-158,430)
    }else{
      cut(c,shade,-70,188,13,208,68,185,-25,203,42,330,-32,229,-79,321,-46,212)
    }
  }else if(id==='dad'){
    cut(c,ink,-127,-14,-95,-33,16,61,71,-37,118,-12,143,312,-116,303)
    cut(c,'#293138',-109,2,-8,96,-25,235,-96,261,-71,235,-119,216)
    cut(c,'#384044',110,13,40,86,21,239,117,247,76,231,96,169)
    if(facing){
      cut(c,'#9a4d2b',-94,-29,front+10,32,66+front*.47,-12,front+8,127)
      cut(c,shade,-28,34,front+32,47,front+8,68)
      for(let y=140;y<259;y+=43)disk(c,front+5,y,6,gold)
      cut(c,navy,-100,153,-31,151,-45,181,-98,197)
    }else cut(c,'#384044',-99,15,0,-12,100,10,13,162)
  }else{
    cut(c,ink,-118,228,125,210,139,319,80,297,61,323,-139,306)
    cut(c,'#e4ae5e',-120,232,112,219,115,235,-115,245)
    cut(c,'#b47340',-104,246,-47,243,-37,317,-100,319)
    cut(c,ink,-109,251,-45,247,-74,278)
    if(facing){
      cut(c,navy,-83,-40,front+5,39,-52,59)
      cut(c,light,-83,-41,front-4,30,-48,24)
      cut(c,shade,front+26,-32,front+63,40,front+12,31)
      cut(c,navy,front,29,front+8,29,front+22,222,front+15,224)
      for(let y=61;y<206;y+=43)disk(c,front+y*.087,y,4.6,gold)
      cut(c,shade,-86,69,-12,68,-12,132,-54,150,-89,138)
      cut(c,navy,-90,75,-8,68,-15,85,-46,97,-89,89)
      disk(c,-47,86,4.8,gold)
      cut(c,navy,-30,207,77,172,28,207,89,204,81,217)
    }else{
      cut(c,shade,-127,4,9,44,120,13,22,59,8,196,-22,53)
      cut(c,light,-95,8,12,42,112,14,4,47)
    }
    cut(c,'#944924',-111,232,128,213,127,246,-101,255)
    cut(c,'#ffbe5b',front-11,220,front+24,216,front+28,247,front-8,249)
    cut(c,ink,front-5,227,front+18,224,front+19,240,front-4,243)
  }
  c.restore()
}
function tool(c,bone,project,type){
  if(!bone.visible)return
  if(type==='rifle'){
    const a=project(bone,-230,0,0),b=project(bone,291,15,0)
    const span=along(c,a,b)
    cut(c,ink,-27,0,38,0,3,span*.31,28,span*.40,15,span*.45,11,span+8,-13,span+8,-13,span*.42)
    cut(c,gold,-16,1,-15,span+7,-9,span*.55)
  }else{
    const a=project(bone,0,type==='phone'?30:-23,0),b=project(bone,0,type==='phone'?-58:-119,0)
    const span=along(c,a,b)
    if(type==='knife')cut(c,paper,-5,0,19,0,65,span,9,span)
    if(type==='phone'){
      cut(c,ink,-31,-28,31,-28,31,span,-31,span)
      cut(c,'#78b3c3',-30,-28,31,-28,32,span,24,-19)
    }
    if(type==='ladle'){
      cut(c,ink,-9,-76,9,-74,8,span+30,-8,span+30)
      disk(c,0,span+31,26,ink)
    }
    if(type==='bowl'){
      cut(c,ink,-78,0,76,0,46,50,-47,50)
      cut(c,paper,-78,0,0,-15,76,0,4,9)
    }
  }
  c.restore()
}

export function silhouette(c,rig,id,p,portrait){
  const v=new Vector3()
  const project=(bone,x=0,y=0,z=0)=>{
    v.set(x,y,z).applyMatrix4(bone.matrixWorld)
    return [v.x,depth*v.z-up*v.y,up*v.z+depth*v.y]
  }
  const direction=bone=>{
    const e=bone.matrixWorld.elements
    return [e[8],e[9],e[10]]
  }
  rig.root.updateWorldMatrix(true,true)
  const {head,spine,pelvis,limbs,rifle,knife,ladle,handset,bowl}=rig
  const hip=project(pelvis),shoulders=project(spine,0,329)
  const legs=limbs.map(({thigh,shin,boot})=>({
    a:project(thigh),b:project(shin),d:project(boot,0,-86),dir:direction(boot)[0]
  })).sort((a,b)=>a.d[2]-b.d[2])
  for(const [i,limb] of legs.entries())leg(c,limb.a,limb.b,limb.d,limb.dir,i===1,id)
  const arms=limbs.map(({arm,elbow,hand,sign})=>({
    sign,gear:p.heatGear,
    a:project(arm),b:project(elbow),w:project(hand),palm:project(hand,...palm)
  })).sort((a,b)=>a.a[2]-b.a[2])
  const holding=!!(p.holding||p.transfer)
  const behind=arm=>arm.a[2]<shoulders[2]-39||arm.w[2]<hip[2]-30
  for(const part of arms)if(behind(part))arm(c,part,id,holding)
  torso(c,id,shoulders,hip,direction(spine),p.elapsed)
  portrait(c,project(head),direction(head),project(head,0,148))
  for(const part of arms)if(!behind(part))arm(c,part,id,holding)
  tool(c,rifle,project,'rifle')
  tool(c,knife,project,'knife')
  tool(c,handset,project,'phone')
  tool(c,ladle,project,'ladle')
  tool(c,bowl,project,'bowl')
}
