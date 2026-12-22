// A layered linocut puppet, projected from the shared foot, spine, hand
// and prop transforms. All measurements here are in the actor's local units.
import {Vector3} from '/three/three.module.js'
import {depth} from '../core/gait.js'

const up=Math.sqrt(1-depth*depth)
const ink='#08131d',navy='#122b38',paper='#ffdc96',gold='#ffab46'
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
  const toe=62+Math.abs(dir)*101
  cut(c,ink,-39,-64,32,-62,52,-10,toe,-4,toe-18,22,-44,25)
  cut(c,navy,39,-22,toe-8,-3,toe-39,4)
  cut(c,'#b06937',-52,22,toe-14,19,toe-23,26,-52,29)
  c.restore()
}
function leg(c,a,b,d,dir,near){
  const length=along(c,a,b)
  cut(c,ink,-68,-44,72,-32,40,length+18,33,length+46,-50,length+24,-58,length-7)
  if(near)cut(c,navy,-68,3,-50,5,-51,length-13)
  cut(c,ink,27,62,84,47,76,136,42,152)
  c.restore()
  const drop=along(c,b,d)
  cut(c,ink,-40,-27,46,-29,35,drop-78,45,drop-62,31,drop+4,-35,drop+8,-37,drop-92,-61,drop-65)
  cut(c,navy,-38,33,-12,16,-39,60)
  cut(c,navy,-45,drop-79,32,drop-108,34,drop-92)
  c.restore()
  boot(c,d,dir)
}

function arm(c,part,id,holding){
  const [body,shade,light]=dyes[id]
  const {a,b,w,palm}=part
  const rain=id==='gu',short=id==='zhou'
  const h=along(c,a,b)
  cut(c,ink,-48,-13,-17,-45,43,-21,54,h+7,-39,h+32,-57,h-45)
  cut(c,body,-39,-10,-21,-31,32,-8,47,h-11,-32,h+19,-47,h-43)
  cut(c,shade,-41,16,-21,41,-6,h+6,-33,h+17)
  cut(c,light,24,-9,33,-7,43,h-68)
  if(short){
    cut(c,ink,-51,h-25,54,h-44,54,h-7,-49,h+13)
    cut(c,light,-51,h-27,50,h-51,53,h-31,-49,h-11)
  }
  c.restore()
  const t=along(c,b,w)
  cut(c,ink,-42,-22,34,-24,39,t+10,-34,t+17)
  if(!short){
    cut(c,body,-34,-18,29,-12,rain?65:44,t+6,-39,t-8)
    cut(c,shade,-32,18,-3,65,-8,t-9,-38,t-9)
    cut(c,ink,-27,t-17,35,t-61,13,t-13)
    cut(c,light,23,-9,31,-8,56,t-9)
  }
  c.restore()
  const n=along(c,w,palm)
  cut(c,ink,-26,-10,24,-7,33,n-7,16,n+33,-14,n+40,-31,n+18)
  cut(c,ink,-8,n-24,-46,n-24,-55,n+9,-33,n-3,-12,n+12)
  if(holding)cut(c,paper,-47,n-24,-16,n-27,-32,n-20)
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
  const dir=forward[0]<0?-1:1,side=Math.abs(forward[0])
  const facing=forward[2]>0,guest=id==='gu',mom=id==='mom'
  const length=along(c,shoulders,hip)
  c.scale(dir*(1-.23*side),Math.max(.59,length/309))
  if(guest&&facing)pack(c,side)
  if(id==='zhou'){
    const wave=22*Math.sin(t*3.5)
    cut(c,ink,-57,239,-134,257,-253,288+wave,-185,303+wave,-234,381+wave,-64,303)
    cut(c,gold,-80,253,-232,289+wave,-193,276+wave)
  }
  cut(c,ink,-148,-8,-56,-63,60,-61,146,-12,115,224,150,357,12,333,-141,362,-110,236)
  cut(c,color,-135,0,-65,-54,52,-48,131,-6,113,126,87,242,-114,252,-103,129)
  cut(c,shade,-120,19,-41,114,-68,96,-31,208,40,236,-108,246,-100,137)
  cut(c,light,-110,-12,-57,-48,29,-47,-55,-37)
  cut(c,ink,-71,-37,11,27,69,-21,52,-53,-38,-60)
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
    if(!facing)pack(c,side*.65)
  }else if(mom){
    cut(c,paper,-119,167,120,158,171,454,-170,448)
    cut(c,'#e1a461',-105,178,-31,203,-84,235,-154,439)
    cut(c,ink,-126,170,114,152,123,164,-125,188)
    cut(c,paper,-96,169,-228,124,-212,198,-119,174,-193,301,-143,259)
  }else if(id==='dad'){
    cut(c,ink,-127,-14,-95,-33,16,61,71,-37,118,-12,143,312,-116,303)
    cut(c,'#784425',-95,-22,19,54,40,21,4,124)
    cut(c,shade,-118,37,-78,51,-98,113)
  }else{
    cut(c,ink,-118,228,125,210,139,319,80,297,61,323,-139,306)
    cut(c,'#e4ae5e',-120,232,112,219,115,235,-115,245)
    cut(c,'#b47340',-104,246,-47,243,-37,317,-100,319)
    cut(c,ink,-109,251,-45,247,-74,278)
    if(facing)cut(c,navy,32,32,55+46*side,221,57+46*side,199)
  }
  c.restore()
}
function portrait(c,id,p,at,face,look){
  const parent=id==='mom'||id==='dad'
  const hair=parent?paper:ink
  const k=Math.abs(face[0]),nose=86+35*k
  const tilt=Math.atan2(look[0]-at[0],at[1]-look[1])
  c.save()
  c.translate(at[0],at[1]);c.scale(face[0]<0?-1:1,1)
  c.rotate((face[0]<0?-1:1)*tilt*.64+.1*(p.gait?.velocity||0))
  cut(c,ink,-42,-58,39,-72,44,14,2,39,-48,21)
  cut(c,ink,-87,-84,-80,-151,-34,-193,53,-185,90,-137,82,-98,nose,-60,79,-57,67,-13,1,-13,-56,-27)
  if(id==='mom'){
    disk(c,-66*k,-207,49,hair)
    cut(c,hair,-77,-52,-105,-109,-90,-163,-60,-194,12,-212,68,-186,100,-126,45,-144,16,-103,-66,-60,-71,-19)
    cut(c,gold,-57,-163,-21,-197,51,-181,-15,-187)
  }else if(id==='dad'){
    cut(c,hair,-71,-51,-137,-18,-108,-86,-161,-72,-117,-124,-133,-131,-70,-182,-105,-180,-7,-218,38,-207,96,-184,75,-174,107,-126,19,-152,-43,-100,-39,-63)
    if(face[2]>-.46)cut(c,hair,-14,-48,17,-74,64,-84,nose,-55,80,-57,116,1,81,-12,68,46,30,7,11,36)
    cut(c,gold,-117,-95,-44,-161,-79,-147)
  }else{
    const swept=id==='zhou'
    cut(c,hair,-80,-32,-84,-78,-151,-44,-111,-112,-163,-93,-92,-162,-139,-156,-32,-216,
      -49,-237,32,-219,92,swept?-238:-205,77,-196,144,-161,91,-160,110,-133,40,-151,48,-106,12,-126,-47,-63)
    cut(c,navy,-127,-105,-46,-179,20,-200,-52,-160)
    cut(c,navy,60,-189,92,-168,23,-186)
    cut(c,paper,-133,-153,-36,-216,24,-216,-37,-207)
    if(!swept)cut(c,ink,-48,-56,51,-29,81,-42,54,8,23,32,-13,-5)
  }
  if(parent&&face[2]<0)cut(c,hair,-85,-132,47,-168,78-65*k,-86,47-79*k,-31,-24,-47,-58,-35)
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
    const a=project(bone,0,-23,0),b=project(bone,0,-119,0)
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

export function silhouette(c,rig,id,p){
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
  for(const [i,limb] of legs.entries())leg(c,limb.a,limb.b,limb.d,limb.dir,i===1)
  const arms=limbs.map(({arm,elbow,hand})=>({
    a:project(arm),b:project(elbow),w:project(hand),palm:project(hand,0,-49,5)
  })).sort((a,b)=>a.a[2]-b.a[2])
  const holding=!!(p.holding||p.transfer)
  const behind=arm=>arm.a[2]<shoulders[2]-39||arm.w[2]<hip[2]-30
  for(const part of arms)if(behind(part))arm(c,part,id,holding)
  torso(c,id,shoulders,hip,direction(spine),p.elapsed)
  portrait(c,id,p,project(head),direction(head),project(head,0,148))
  for(const part of arms)if(!behind(part))arm(c,part,id,holding)
  tool(c,rifle,project,'rifle')
  tool(c,knife,project,'knife')
  tool(c,handset,project,'phone')
  tool(c,ladle,project,'ladle')
  tool(c,bowl,project,'bowl')
}
