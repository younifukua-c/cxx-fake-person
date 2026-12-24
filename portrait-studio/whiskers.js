import * as T from '/three/three.module.js'
import {resolveCut,beardKeys} from './beards.js'
import {distribution} from './follicles.js'

const {smoothstep:S,clamp}=T.MathUtils
const fade=(value,start,end)=>1-S(value,start,end)
const sat=value=>clamp(value,0,1)

// Millimetres on the neutral head. Evaluate the same contours for follicles
// and the soft contact shadow under them, independent of the current smile.
function contours(cut,v){
 const {whiskers:lip,patch,goatee,cheeks}=cut
 const length=1+v.beardLength*.72
 const color=1+v.beard*.83
 const pencil=lip==='pencil',bushy=lip==='walrus'||lip==='dense'
 const lipWidth=(pencil?28:bushy?33:31)+v.beardSpan*7
 const split=(lip==='split'?6:pencil?2:0)+v.beardGap*4
 const band=(pencil?2.2:bushy?6:5.3)*(1+v.beardBand*.47)
 const beardWidth=({point:17,anchor:33,broad:42,long:32,fork:28,short:26,stubble:31}[goatee]||27)*(1+v.beardBase*.44)
 const patchWidth=({bar:4,dart:11,bridge:12,dot:8}[patch]||0)*(1+.64*v.beardPatch)
 const jawHeight=({dust:-9,rim:-26,boxed:-6,wild:3,chops:2}[cheeks]??0)+13*v.beardRise
 const density=[
   color*(1+v.beardLip*.88)*(lip==='brush'?.47:lip==='shadow'?.28:.72),
   color*.54,
   color*(1+v.beardChin*.88)*(goatee==='short'?.56:goatee==='stubble'?.3:.72),
   color*(1+v.beardSide*.88)*(cheeks==='dust'?.19:.54)
 ]
 const lengths=[
   ({shadow:1,brush:4.5,dense:7.5,pencil:3.2,chevron:7,split:7,curl:8,trail:8,walrus:11}[lip]||0)*(1+.68*v.beardDrop),
   (patch==='bridge'?9:5)*(1+.8*v.beardTuft),
   ({stubble:1.5,short:4.8,point:20,broad:15,fork:27,anchor:8,long:33}[goatee]||0)*(1+.82*v.beardTail),
   ({rim:5,dust:1.6,boxed:9,wild:16,chops:13}[cheeks]||0)*(1+.79*v.beardJaw)
 ].map(n=>n*length)
 function amount(region,u,y){
   if(region===0){
     const arc=lip==='pencil'?16-.008*u*u:lip==='chevron'?21-.32*u:19-.0088*u*u
     const edge=fade(u,lipWidth-6,lipWidth+2)*S(u,split-1,split+5)
     const base=edge*fade(Math.abs(y-arc),band*.23,band+2.2)
     if(lip!=='trail')return base
     return Math.max(base,fade(Math.abs(u-lipWidth+2+.1*y),2,6)*S(y,-12,-4)*fade(y,8,15))
   }
   if(region===1){
     const wide=patchWidth*(patch==='dart'?clamp((15+y)/9,.07,1):1)
     return fade(u,wide*.31,wide+2.5)*fade(y,-8,-3.5)*S(y,patch==='bridge'?-28:-15,patch==='bridge'?-19:-8)
   }
   const jaw=-41+.0068*u*u
   const edge=S(y,jaw-6,jaw+4)
   if(region===2){
     const width=beardWidth*(goatee==='point'?1-.009*(y+26):1)
     const top=goatee==='anchor'?-24+.023*u*u:goatee==='short'?-25+.009*u*u:-17+.0038*u*u
     return edge*fade(u,width*.51,width+5)*fade(y,top-7,top+6)
       *(goatee==='fork'?S(u,0,6):1)
   }
   const bottom=cheeks==='rim'?jaw+3:jaw-1
   const top=jawHeight+.006*u*u+.36*Math.max(0,u-40)
   return S(y,bottom-5,bottom+5)*fade(y,top-10,top+10)*
     S(u,cheeks==='chops'?36:19,cheeks==='chops'?47:32)*fade(u,68,78)*
     S(Math.hypot(u*.66,y-6),16,23)
 }
 const active=[lip,patch,goatee,cheeks].map(c=>c!=='none')
 return {amount,active,density,lengths,lipWidth}
}

// Surface-area sampling avoids vertical strips of hair along the model's
// edge loops. Barycentric roots survive UV seams, pose and face edits.
function seeds(geometry){
 const rest=geometry.attributes.rest,indices=geometry.index.array
 const a=new T.Vector3(),b=a.clone(),c=a.clone(),n=a.clone(),p=a.clone()
 const triangle=new T.Triangle(a,b,c)
 const list=[]
 let state=9481
 const next=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
 for(let t=0;t<indices.length;t+=3){
   const i=indices[t],j=indices[t+1],k=indices[t+2]
   a.fromBufferAttribute(rest,i)
   if(a.y>56||a.y< -59||a.z<8)continue
   b.fromBufferAttribute(rest,j);c.fromBufferAttribute(rest,k)
   T.Triangle.getNormal(a,b,c,n)
   if(n.z<.06&&n.x*a.x<25)continue
   const perArea=a.y>3&&Math.abs(a.x)<43?6:2.4
   const count=Math.floor(triangle.getArea()*perArea+next())
   for(let h=0;h<count;h++){
     const w=Math.sqrt(next()),r=w*next(),q=w-r
     p.copy(a).multiplyScalar(1-w).addScaledVector(b,r).addScaledVector(c,q)
     const u=Math.abs(p.x)
     if(p.z<15||p.y< -48||p.y>Math.max(29,.8*u-8)||u>78||Math.hypot(u/26,(p.y-6)/8)<.94)continue
     list.push({i,j,k,a:1-w,b:r,c:q,x:p.x,y:p.y,z:p.z,dice:next(),size:next(),lean:next()-.5,shade:next(),phase:next()*6.28,white:next()})
   }
 }
 return list
}

const segments=5
// Apply the same two skinning transforms to the root of each strand.
// Moving the whole strand by the root displacement preserves its curl.
export function bindWhiskerRoots(face,collar,fromBody,bodyFit){
 const obj=face.getObjectByName('studio-beard')
 const {geometry:g,material:mat}=obj
 const compile=mat.onBeforeCompile
 mat.onBeforeCompile=function(shader,...args){
   compile.call(this,shader,...args)
   Object.assign(shader.uniforms,{collar,fromBody,bodyFit})
   shader.vertexShader=`attribute vec4 hairBasePoint, hairFitPoint;
     uniform float bodyFit; uniform mat4 collar,fromBody;
   `+shader.vertexShader.replace('#include <project_vertex>',`
     vec3 root=hairBasePoint.xyz;
     vec3 carried=mix(root,(collar*vec4(root,1.)).xyz,hairBasePoint.w);
     vec3 anchored=(fromBody*vec4(hairFitPoint.xyz,1.)).xyz;
     transformed+=mix(carried,anchored,hairFitPoint.w*bodyFit)-root;
     #include <project_vertex>
   `)
 }
 mat.needsUpdate=true
 const {position,fitPosition}=face.geometry.attributes
 let selection,version
 const base=new T.Vector3(),target=new T.Vector3(),p=new T.Vector3()
 return ()=>{
   if(!obj.visible||!g.userData.roots?.length)return
   if(selection===g.userData.roots&&version===fitPosition.version)return
   selection=g.userData.roots
   version=fitPosition.version
   const count=g.attributes.position.count
   for(const key of ['hairBasePoint','hairFitPoint']){
     if(g.attributes[key]?.count!==count)g.setAttribute(key,new T.BufferAttribute(new Float32Array(count*4),4))
   }
   const {hairBasePoint,hairFitPoint}=g.attributes
   let index=0
   for(const {i,j,k,a,b,c} of selection){
     base.setScalar(0);target.setScalar(0)
     let weight=0
     for(const [v,w] of [[i,a],[j,b],[k,c]]){
       base.addScaledVector(p.fromBufferAttribute(position,v),w)
       const influence=w*fitPosition.getW(v)
       weight+=influence
       target.addScaledVector(p.fromBufferAttribute(fitPosition,v),influence)
     }
     if(weight)target.divideScalar(weight)
     const jaw=S(base.z,58,83)*S(base.y,-72,-40)
     const neck=(1-S(base.y,-94,-32))*(1-jaw)
     for(let h=0;h<=segments;h++,index++){
       hairBasePoint.setXYZW(index,base.x,base.y,base.z,neck)
       hairFitPoint.setXYZW(index,target.x,target.y,target.z,weight)
     }
   }
   hairBasePoint.needsUpdate=hairFitPoint.needsUpdate=true
 }
}

function lines(face){
 // Light every strand with the interpolated skin normal in the current scene.
 const geometry=new T.BufferGeometry(),material=new T.MeshLambertMaterial({vertexColors:true,transparent:true,depthWrite:false})
 const obj=new T.LineSegments(geometry,material)
 obj.name='studio-beard'
 obj.receiveShadow=true
 obj.raycast=()=>{}
 obj.frustumCulled=false
 const speech={value:0}
 obj.onBeforeRender=()=>{speech.value=face.morphTargetInfluences[1]}
 material.onBeforeCompile=shader=>{
   shader.uniforms.speaking=speech
   shader.vertexShader='attribute vec2 jawShift; uniform float speaking;\n'+shader.vertexShader
     .replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed.yz+=jawShift*speaking;')
 }
 face.add(obj)
 let capacity=0
 return chosen=>{
   const count=chosen.length
   geometry.userData.roots=chosen
   if(count>capacity){
     capacity=Math.max(8192,count*2)
     geometry.dispose()
     const size=capacity*(segments+1),index=[]
     for(let i=0;i<size;i++)if(i%(segments+1)!==segments)index.push(i,i+1)
     geometry.setIndex(index)
     for(const [key,n] of [['position',3],['normal',3],['color',4],['jawShift',2]]){
       geometry.setAttribute(key,new T.BufferAttribute(new Float32Array(size*n),n).setUsage(T.DynamicDrawUsage))
     }
   }
   obj.visible=count>0
   geometry.setDrawRange(0,count*segments*2)
   for(const attr of Object.values(geometry.attributes)){
     attr.clearUpdateRanges()
     attr.addUpdateRange(0,count*(segments+1)*attr.itemSize)
     attr.needsUpdate=true
   }
   return geometry.attributes
 }
}

export function createBeard(face){
 const g=face.geometry,{rest,normal,position}=g.attributes
 const roots=seeds(g),prepare=lines(face)
 const shadow=new T.BufferAttribute(new Float32Array(rest.count),1)
 g.setAttribute('beardMask',shadow)
 const jaw=g.morphAttributes.position[1]
 const blend=(a,m,h)=>a.array[m.i*3+h]*m.a+a.array[m.j*3+h]*m.b+a.array[m.k*3+h]*m.c
 let last=''
 return (parts,v,reshaped,ink)=>{
   const cut=resolveCut(parts)
   const key=[ink.revision,...Object.values(cut),...beardKeys.map(id=>v[id])].join('/')
   if(!reshaped&&key===last)return
   last=key
   const {amount,active,density,lengths,lipWidth}=contours(cut,v)
   const weights=[1.2,1,.89,.82].map((d,i)=>d*Math.min(1,lengths[i]*.13+.27)*density[i])
   const zones=[0,1,2,3].filter(i=>active[i])
   const sample=distribution(v)
   const paintedZone=(u,y)=>u>32?3:y>5?0:y> -14&&u<14?1:2
   function weight(zone,x,y,du,dy,shadow){
     const u=Math.abs(x)
     if(zone===0&&(y< -22||u>53)||zone===1&&(y>6||u>33||y< -36)||
        zone===2&&y>11||zone===3&&u<10)return 0
     const a=sample(x,y,zone)
     // Move the growth boundary on the skin. Never translate attached hairs in space.
     const width=Math.max(0,Math.abs(x+du)-a.Reach*(zone===1?4:8))
     const h=y+dy-a.Lift*(zone<2?4:8)
     const coverage=amount(zone,width,h)*a.density
     return shadow?coverage*weights[zone]*a.shadow:coverage*density[zone]
   }
   shadow.array.fill(0)
   for(let h=0;h<rest.count;h++){
     const y=rest.getY(h),x=rest.getX(h),u=Math.abs(x),z=rest.getZ(h)
     if(z<15||y>55||y< -51)continue
     let dark=0
     for(const zone of zones)dark=Math.max(dark,weight(zone,x,y,0,0,true))
     const stroke=ink.sample(x,y,z)
     if(stroke<0)dark*=1+stroke
     if(stroke>0&&y<Math.max(29,.8*u-8)&&Math.hypot(u/26,(y-6)/8)>.94){
       const a=sample(x,y,paintedZone(u,y))
       dark=Math.max(dark,.69*stroke*(1+.83*v.beard)*a.density*a.shadow)
     }
     shadow.setX(h,Math.min(.88,dark)*S(z,15,47))
   }
   shadow.needsUpdate=true
   const chosen=[]
   for(const m of roots){
     let best=0
     for(const zone of zones){
       const value=weight(zone,m.x,m.y,m.lean*3,2*Math.sin(m.phase),false)
       if(value>best){m.zone=zone;best=value}
     }
     const stroke=ink.sample(m.x,m.y,m.z)
     if(stroke<0)best*=1+stroke
     if(stroke>0){
       const u=Math.abs(m.x)
       const local=paintedZone(u,m.y)
       const painted=stroke*(1+.83*v.beard)*(1+.74*[v.beardLip,0,v.beardChin,v.beardSide][local])*sample(m.x,m.y,local).density
       if(painted>best){best=painted;m.zone=local}
     }
     if(best*.82>(m.dice+v.beardScatter*17.61+18)%1){m.weight=best;chosen.push(m)}
   }
   const {position:out,normal:facing,color,jawShift}=prepare(chosen)
   let index=0
   const warmth=v.beardWarm
   for(const m of chosen){
     const x=blend(position,m,0),y=blend(position,m,1),z=blend(position,m,2)
     const nx=blend(normal,m,0),ny=blend(normal,m,1),nz=blend(normal,m,2)
     const sy=blend(jaw,m,1),sz=blend(jaw,m,2)
     const side=Math.sign(m.x),u=Math.abs(m.x),zone=m.zone,lip=zone===0,chin=zone===2
     const hook=lip&&cut.whiskers==='curl',trail=lip&&cut.whiskers==='trail'
     const tip=S(u,lipWidth*.47,lipWidth)
     const taper=chin?1-(cut.goatee==='point'?.83:.36)*S(u,3,35):1
     const local=sample(m.x,m.y,zone)
     const length=Math.min(76,(lengths[zone]||6*(1+.72*v.beardLength))*(.47+m.size*.95)*(.74+.26*sat(m.weight*2))*taper*local.length)
     const sweep=lip?(trail?.27:hook?.88:cut.whiskers==='walrus'?.21:.50):chin?-.24*sat(u/25):zone===3?-.19:.02
     const curl=lip?tip*(v.beardCurl*6+(hook?10:trail?-9:0)):0
     const spread=lip?(hook?tip*10:trail?0:tip*1.6):chin?-sat(u/20)*v.beardPoint*length*.47:0
     const wave=(.085+.081*v.beardWave)*Math.min(length,16)
     const light=(m.white+local.shift)%1<local.grey
     const shade=light?.06+.23*m.shade**1.35:(.004+.047*m.shade**3)*local.pigment
     const tone=light?-.17:warmth
     const opacity=(light?.62:lip?.48:.44)*(.58+.42*sat(m.weight*2))
     for(let j=0;j<=segments;j++){
       const t=j/segments,curve=t*t
       const bend=wave*Math.sin(Math.PI*t)*Math.sin(t*(3.7+v.beardWave*2)+m.phase)
       const lift=.045+Math.min(length,19)*(.58*t-.36*curve)+t*.21
       const dx=side*(length*(sweep+m.lean*.63+.13*Math.sin(m.x*.9+m.y*.3))*t+spread*curve)+bend
       const dy=-length*t*(lip?(hook?.53:.78):.93)+curl*curve
       const dz=Math.max(0,-ny)*.16*length*t+length*.072*t+m.lean*t
       out.setXYZ(index,x+nx*lift+dx,y+ny*lift+dy,z+nz*lift+dz)
       facing.setXYZ(index,nx,ny,nz)
       jawShift.setXY(index,sy,sz)
       const l=shade*(.53+.27*t+.46*Math.sin(Math.PI*t))
       color.setXYZW(index,l*(1.16+tone*.86),l*(.91+tone*.30),l*(.82-tone*.20),opacity*(1-.73*curve))
       index++
     }
   }
 }
}
