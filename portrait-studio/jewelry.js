import * as T from '/three/three.module.js'
import {finishes} from './ornaments.js'

// Units match the unscaled head mesh. Each design faces +Z, with the
// piercing or the bridge of the glasses at the local origin.
function alloy(color,reflect=.75){
 const m=new T.MeshPhongMaterial({color,specular:0xffedd5,shininess:64})
 // Two soft box reflections, also visible under the porch lights.
 m.onBeforeCompile=s=>{
   s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
     vec3 r=reflect(-normalize(vViewPosition),normal);
     float h=dot(r,vec3(.43,.83,-.21));
     float light=.36+.48*r.y+.56*pow(abs(r.y),5.)
       +1.58*exp(-pow(abs(h-.39)*8.,2.))+.66*exp(-pow(abs(h+.53)*18.,2.));
     outgoingLight=mix(outgoingLight,diffuseColor.rgb*light+reflectedLight.directSpecular,${reflect.toFixed(2)});
     #include <opaque_fragment>`)
 }
 m.customProgramCacheKey=()=>'studio-metal-'+reflect
 return m
}
export function palette({metal,stone,lens}){
 const [,tint,opacity]=finishes.lens[lens]
 return {
   metal:alloy(finishes.metal[metal][1],metal==='night'?.31:.75),
   stone:Object.assign(alloy(finishes.stone[stone][1],.58),{flatShading:true}),
   pearl:new T.MeshPhongMaterial({color:0xfce8ca,specular:0xffffff,shininess:32}),
   dark:alloy(0x211f20,.43),
   lens:new T.MeshPhongMaterial({color:tint,transparent:true,opacity,depthWrite:false,side:T.DoubleSide,shininess:135,specular:0x898588})
 }
}
export const group=(parent,x=0,y=0,z=0)=>{
 const node=new T.Group()
 parent.add(node);node.position.set(x,y,z)
 return node
}
export function shape(parent,geometry,material,x=0,y=0,z=0){
 const node=new T.Mesh(geometry,material)
 parent.add(node);node.position.set(x,y,z)
 return node
}
export function oval(p,m,x,y,z,a,b=a,c=a){
 const item=shape(p,new T.SphereGeometry(1,24,16),m,x,y,z)
 item.scale.set(a,b,c)
 return item
}
export function wire(p,m,points,width,closed=false){
 const path=new T.CatmullRomCurve3(points.map(v=>new T.Vector3(...v)),closed)
 return shape(p,new T.TubeGeometry(path,Math.max(18,points.length*3),width,10,closed),m)
}
function loop(p,m,x,y,z,r,w,tilt=0){
 const item=shape(p,new T.TorusGeometry(r,w,12,56),m,x,y,z)
 item.rotation.y=tilt
 return item
}
function stone(p,m,x,y,z,r,stretch=1){
 const gem=shape(p,new T.DodecahedronGeometry(r),m,x,y,z)
 gem.scale.set(1,stretch,.77)
 return gem
}
function charm(p,m,x,y,r,n,inner=.45){
 const star=new T.Shape()
 for(let i=0;i<2*n;i++){
   const a=i*Math.PI/n,d=r*(i%2?inner:1)
   star[i?'lineTo':'moveTo'](d*Math.sin(a),d*Math.cos(a))
 }
 star.closePath()
 return shape(p,new T.ExtrudeGeometry(star,{depth:.61,bevelThickness:.25,bevelSize:.19,bevelSegments:3}),m,x,y,.32)
}
function flower(p,M,n,r){
 for(let i=0;i<n;i++){
   const a=2*Math.PI*i/n
   oval(p,n===4?M.stone:M.pearl,r*Math.sin(a),r*Math.cos(a),.9,r*.57,r*.79,r*.38).rotation.z=-a
 }
 stone(p,n===4?M.metal:M.stone,0,0,2,r*.6)
}
function mount(p,M,r){
 oval(p,M.metal,0,0,.15,r,r,r*.48)
 stone(p,M.stone,0,0,r*.53,r*.83)
}
function string(p,M,x,y,n,d){
 for(let j=0;j<n;j++){
   const ring=loop(p,M.metal,x,y-j*d,.1,d*.68,.34,j%2?.9:0)
   ring.scale.x=.66
 }
 return y-n*d
}

export function earring(p,id,M){
 const {metal:m,stone:g,pearl}=M
 oval(p,m,0,0,-1,.59,.59,2.2)
 if(id==='bead'||id==='pearl')oval(p,id==='bead'?m:pearl,0,0,1.85,id==='bead'?2.85:4.05)
 if(id==='prism'){
   mount(p,M,3.7)
   for(let j=0;j<6;j++)oval(p,m,3*Math.cos(j*Math.PI/3),3*Math.sin(j*Math.PI/3),2,.54,.54,1.4)
 }
 if(id==='onyx'){
   oval(p,M.dark,0,0,1.3,4.9,4.9,2)
   loop(p,m,0,0,2.55,4.18,.49)
   loop(p,M.dark,0,0,2.65,3.2,.67)
 }
 if(id==='square'){
   shape(p,new T.BoxGeometry(6.8,6.8,1.8),m,0,0,1).rotation.z=.785
   shape(p,new T.OctahedronGeometry(4),g,0,0,2).scale.z=.55
 }
 if(id==='daisy'||id==='clover')flower(p,M,id==='daisy'?7:4,3.1)
 if(id==='star'){charm(p,m,0,0,5,5);stone(p,g,0,0,1.55,1.43)}
 if(id==='bolt')wire(p,m,[[-1,4,1],[-2,-.5,1],[2,.5,1],[0,-5,1]],1.25)
 if(id==='spike')shape(p,new T.ConeGeometry(3.5,7,16),m,0,0,3.3).rotation.x=Math.PI/2
 if(id==='studbar')oval(p,m,0,0,.96,1.3,5,1.13).rotation.z=.62
 if(id==='cluster')for(let i=-1;i<=1;i++)mount(group(p,3.62*i,1.7*i,0),M,i?1.54:2.43)
 if(['huggie','halo','twins','pave','captive'].includes(id)){
   const r=({halo:15,huggie:6.8,captive:9.6,twins:10,pave:8})[id]
   const frame=group(p,0,-r,.27)
   frame.rotation.y=1.13
   loop(frame,m,0,0,0,r,id==='huggie'?1.92:id==='halo'?.77:1.05)
   if(id==='twins')loop(frame,m,0,2.6,0,r-2.6,.78,-.24)
   if(id==='captive')stone(frame,g,0,-r,0,2.65)
   if(id==='pave')for(let i=1;i<12;i++)stone(frame,g,-r*Math.sin(.31*i),r*Math.cos(.31*i),.63,1.24)
 }
 if(id==='crescent'){
   const points=Array.from({length:24},(_,i)=>{const a=1.05+i*4.46/23;return [Math.cos(a)*5,Math.sin(a)*5-4.32,.9]})
   wire(p,m,points,1.2);charm(p,g,2.9,-4.5,2.3,4)
 }
 if(['teardrop','orbit','chain','cross','chime','compass','lantern','leaf','comet','lotus'].includes(id)){
   mount(p,M,2.6)
   const d=group(p,0,-2.2,1.55)
   d.userData.drop=true
   loop(d,m,0,-1.4,0,1.66,.42,.8)
   if(id==='teardrop'||id==='leaf'){
     const y=string(d,M,0,-4,3,3)
     const pts=[[-.01,y,0],[-4.9,y-9,0],[0,y-15,0],[4.9,y-9,0]]
     wire(d,m,pts,.62,true)
     stone(d,g,0,y-9,0,4.25,1.35)
     if(id==='leaf'){
       wire(d,m,[[0,y,.7],[.2,y-9,3.7],[0,y-15,.7]],.42)
       d.rotation.y=.63
     }
   }
   if(id==='orbit'){
     loop(d,m,0,-12,0,9,.65);loop(d,m,0,-12,0,7,.46,1)
     stone(d,g,0,-12,0,4.4);oval(d,pearl,7.65,-16.5,0,1.65)
   }
   if(id==='chain')stone(d,g,0,string(d,M,0,-4,9,3.5),0,2.4)
   if(id==='cross'){
     const y=string(d,M,0,-4,3,3)
     shape(d,new T.BoxGeometry(2.6,18,1.9),m,0,y-9,0)
     shape(d,new T.BoxGeometry(12,2.6,2),m,0,y-6,0)
     stone(d,g,0,y-6,1.3,1.34)
   }
   if(id==='chime'||id==='comet')for(let j=-1;j<=1;j++){
     const strand=group(d,0,-3,0);strand.rotation.z=j*.21
     const y=string(strand,M,0,0,(j===0?8:6)+j,3.3)
     if(id==='chime')oval(strand,j?m:pearl,0,y-4,0,.9,6,1)
     else charm(strand,j?m:g,0,y-1.7,3,5)
   }
   if(id==='compass'){
     loop(d,m,0,-13,0,8,.45)
     charm(d,m,0,-13,10,8,.36);stone(d,g,0,-13,1.7,3)
   }
   if(id==='lantern'){
     stone(d,g,0,-12,0,6,1.3)
     for(let i=0;i<4;i++)loop(d,m,0,-12,0,6,.43,i*.785).scale.y=1.48
     oval(d,m,0,-22,0,1.6)
   }
   if(id==='lotus'){
     flower(group(d,0,-10,0),M,6,4)
     oval(d,pearl,0,-20,1,2.7,4.3,2.7)
   }
 }
}

export function piercing(p,kind,id,M){
 const m=M.metal
 if(kind==='ear')return earring(p,id,M)
 if(kind==='cuff'){
   const n=({duet:2,trio:3})[id]||1
   for(let i=0;i<n;i++){
     const points=[]
     for(let j=0;j<=32;j++){
       const a=-2.22+j*4.44/32
       points.push([5*Math.sin(a),3.1*(i-(n-1)/2)+(id==='vine'?1.9*a:0),4.75*Math.cos(a)-2.15])
     }
     wire(p,m,points,id==='band'?2.3:1.06)
   }
   if(id==='crest')mount(group(p,0,0,3),M,2.8)
   if(id==='coral')for(let i=-1;i<=1;i++)oval(p,M.pearl,3*i,0,2-i*i,1.65)
 }else if(kind==='nose'){
   if(id==='pin')oval(p,m,0,0,.6,1.7)
   if(id==='crystal')mount(p,M,1.85)
   if(id==='petal')flower(p,M,5,1.38)
   if(['arc','sleeve','beaded'].includes(id)){
     loop(p,m,0,-4.3,0,4.6,.63,.38)
     if(id==='sleeve')loop(p,m,1.7,-4,.26,4.9,.58,.24)
     if(id==='beaded')oval(p,m,.8,-8.7,.2,1.27)
   }
 }else if(kind==='brow'){
   if(id==='stud')mount(p,M,2.65)
   if(id==='line')for(let i=-1;i<=1;i++)oval(p,m,i*3.9,-i,1,1.48)
   if(id==='ring'||id==='pair'){
     loop(p,m,0,0,0,5.35,.9,1.35)
     if(id==='pair')loop(p,m,3.26,-.3,0,5,.86,1.35)
   }
   if(id==='bar'||id==='thorn')for(const s of [-1,1]){
     if(id==='bar')oval(p,m,1.25*s,4.6*s,.58,2.16)
     else shape(p,new T.ConeGeometry(1.99,5,14),m,1.25*s,4.5*s,1.85).rotation.x=1.3
   }
 }
}
