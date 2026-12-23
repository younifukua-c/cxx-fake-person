import * as T from '/three/three.module.js'

// Trace the lash-bearing strip on the neutral scan, before facial edits.
// The most forward vertex in each slice lies on the outer lip of the lid.
function line(rest,side,upper){
 const roots=new Map()
 for(let i=0;i<rest.count;i++){
   const x=side*rest.getX(i),h=rest.getY(i),z=rest.getZ(i)
   if(x<21||x>48||z<65)continue
   const dx=x-35.6
   const edge=upper?85.03-.016*dx*dx+.072*dx:77.08+.014*dx*dx+.037*dx
   const dist=h-edge
   if(Math.abs(dist)>1.12)continue
   const score=z-2.7*dist*dist
   const bin=Math.round(x)
   if(!roots.has(bin)||score>roots.get(bin).score)roots.set(bin,{score,x,i})
 }
 return [...roots.values()].sort((a,b)=>a.x-b.x)
}

// Fixed sampling on the lid. Changing density reveals a subset of the
// same follicles without re-seeding the face or shifting adjacent hairs.
function follicles(rest){
 const fibres=[]
 for(const side of [-1,1])for(const upper of [true,false]){
   const curve=line(rest,side,upper)
   for(let k=0;k<curve.length-1;k++){
     const lo=curve[k],hi=curve[k+1]
     const count=Math.max(1,Math.round((hi.x-lo.x)*(upper?8.2:4.3)))
     for(let j=0;j<count;j++){
       const t=(j+.44+.22*Math.sin(j*15.33+k*5.479))/count
       const a=(T.MathUtils.lerp(lo.x,hi.x,t)-21)/27
       const noise=Math.sin(a*1483.74+side)
       const tuft=Math.cos(56*a+side)
       const length=(2.8+4.45*Math.sin(Math.PI*a*.84))*(.93+.13*noise+.09*tuft)
       const rank=(fibres.length*.618034)%1
       fibres.push({lo:lo.i,hi:hi.i,t,side,upper,rank,a,noise,tuft,length})
     }
   }
 }
 return fibres
}

export function attachLashes(face){
 const {rest,position,lidCorrection}=face.geometry.attributes
 const blink=face.geometry.morphAttributes.position[0]
 const geometry=new T.BufferGeometry(),index=[],fibres=follicles(rest)
 for(let start=0;start<fibres.length*10;start+=10){
   for(let n=start;n<start+8;n+=2)index.push(n,n+2,n+1,n+2,n+3,n+1)
 }
 const points=new T.BufferAttribute(new Float32Array(fibres.length*30),3).setUsage(T.DynamicDrawUsage)
 geometry.setAttribute('position',points)
 geometry.setIndex(index)
 const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({color:0x211712,side:T.DoubleSide,transparent:true,opacity:.77,depthWrite:false}))
 mesh.frustumCulled=false
 face.add(mesh)
 let closed=-1,version=-1,active=[]
 function apply(v){
   const upper=(1+v.lashDensity)*.5,lower=(1+v.lowerDensity)*.5
   active=fibres.filter(f=>f.rank<(f.upper?upper:lower)).map(f=>{
     const {a,noise,tuft,upper}=f
     return {...f,
       length:f.length*(upper?1+.63*v.lashLength:.5+.36*v.lowerLash),
       width:(upper?.127:.069)*(1+.72*v.lashGauge)*(.95+noise*.13),
       sweep:f.side*((a-.21)*(.72+.61*v.lashFan)+.13*noise+.095*tuft),
       bend:(upper?.68+.63*v.lashCurl:-.33)+.12*tuft+.063*noise}
   })
   mesh.material.color.setHex(0x291911).multiplyScalar(2**(-v.lashShade*3.4))
   mesh.material.opacity=.81+.16*v.lashShade
   geometry.setDrawRange(0,24*active.length)
   version=-1
 }
 function pose(){
   const amount=face.morphTargetInfluences[0]
   if(amount===closed&&version===position.version)return
   closed=amount;version=position.version
   let i=0
   for(const {lo,hi,t,side,length,sweep,bend,width,upper} of active){
     const x=T.MathUtils.lerp(position.getX(lo),position.getX(hi),t)
     const y=T.MathUtils.lerp(position.getY(lo),position.getY(hi),t)+(upper?-.12:.14)+amount*
       T.MathUtils.lerp(blink.getY(lo)+lidCorrection.getX(lo),blink.getY(hi)+lidCorrection.getX(hi),t)
     const z=T.MathUtils.lerp(position.getZ(lo),position.getZ(hi),t)-.28+
       amount*T.MathUtils.lerp(blink.getZ(lo),blink.getZ(hi),t)
     for(let k=0;k<=4;k++){
       const r=k/4,d=length*r,w=width*(1-r*r)
       const angle=bend*r-(upper?.27+amount*.97:.38)
       const px=x+sweep*d,py=y+Math.sin(angle)*d,pz=z+Math.cos(angle)*d
       points.setXYZ(i++,px-w,py-w*side*.36,pz)
       points.setXYZ(i++,px+w,py+w*side*.36,pz)
     }
   }
   points.needsUpdate=true
 }
 return {apply,pose}
}
