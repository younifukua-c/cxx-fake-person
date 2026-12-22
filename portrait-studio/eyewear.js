import * as T from '/three/three.module.js'
import {group,shape,wire,oval} from './jewelry.js'

const styles={
 // lens half-width, height, squareness, rim gauge
 round:[26,26,1,1.1],boston:[29,24,.79,1.85],rect:[30,16,.48,1.45],aviator:[30,25,.83,1.16],
 hex:[29,23,1,1.26],cat:[29,19,.71,2.2],club:[30,22,.79,1.05],oct:[28,25,1,1.18],
 bold:[29,21,.54,3.25],retro:[31,30,1,2.65]
}
export function eyewear(parent,id,M,edits={}){
 const {spread=0,tall=0,curve:round=0,lift=0,gauge:weight=0,bridge:gap=0,level=0}=edits
 const [radius,height,square,thickness]=styles[id]
 const w=radius*(1+.00145*spread),h=height*(1+.0025*tall)
 const gauge=thickness*(1+.0062*weight),curve=square*(1+.005*round)
 const bridge=Math.max(4.4,36-radius)+.024*gap,center=bridge+w
 const {metal, dark}=M
 const rim=['cat','bold','retro'].includes(id)?dark:metal
 const n=id==='hex'?6:id==='oct'?8:60
 function contour(a){
   const power=v=>Math.abs(v)<1e-8?0:Math.sign(v)*Math.pow(Math.abs(v),curve)
   let x=power(Math.cos(a)),y=power(Math.sin(a))
   if(id==='aviator'){x*=.94+.12*y;y-=x*(1-y)*.15}
   if(id==='cat')y+=Math.max(x,0)**2*.62-.1
   if(id==='club'||id==='boston')y*=1-y*.12
   return [x*w,y*h+lift*.092*Math.max(0,x)]
 }
 // Fit the bridge, brow bar and pads on the actual rim polygon. A fixed
 // crossbar would float or cross the lenses on a narrow or upswept frame.
 const points=Array.from({length:n},(_,i)=>contour(2*Math.PI*(i+(n===8?.5:0))/n))
 function inner(t){
   const f=(.5-t)*n-(n===8?.5:0),i=Math.floor(f),a=points[i],b=points[i+1]
   const x=T.MathUtils.lerp(a[0],b[0],f-i),y=T.MathUtils.lerp(a[1],b[1],f-i)
   return [center+x*Math.cos(.139),y,-2.7-x*Math.sin(.139)]
 }
 const [bx,by,bz]=inner(.017)
 for(const s of [-1,1]){
   const side=group(parent);side.scale.x=s
   const front=group(side,center,0,-2.7)
   front.rotation.y=.139
   const lens=new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)))
   shape(front,new T.ShapeGeometry(lens),M.lens)
   const path=new T.CurvePath()
   for(let i=0;i<n;i++)path.add(new T.LineCurve3(new T.Vector3(...points[i]),new T.Vector3(...points[(i+1)%n])))
   shape(front,new T.TubeGeometry(path,120,gauge,10,true),rim)
   if(id==='club')wire(front,dark,Array.from({length:28},(_,j)=>[...contour(.07+j*.111),.25]),3.26)
   const [hx,hy]=contour(.29)
   const hinge=group(side,center+hx,hy,-2.7-hx*.139)
   oval(hinge,metal,1.5,0,.3,4.7,2.3,1.55)
   const arm=84-center-hx,rise=10-hy-level*.066
   wire(hinge,rim,[[2,0,0],[6,.3,-3],[Math.min(arm,12),0,-16],[arm,rise*.7,-64],[arm+1,rise,-109],[arm,rise-2,-124],[arm-4,rise-17,-147]],Math.max(1.45,gauge*.86))
   oval(hinge,metal,3,0,1.67,.83)
   oval(side,metal,10,-6,-6,1.45,4.4,2.5).rotation.z=-.3
   wire(side,metal,[inner(-.013),[10,-1,-3],[10,-6,-5]],.65)
 }
 wire(parent,metal,[[-bx,by,bz],[-bx*.64,by+2,3],[0,by+4,4],[bx*.64,by+2,3],[bx,by,bz]],Math.max(1.25,gauge*.88))
 if(['aviator','oct','club'].includes(id)){
   const [x,y,z]=inner(.135)
   wire(parent,metal,[[-x,y,z],[0,y+2,3],[x,y,z]],1.12)
 }
}
