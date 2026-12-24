import * as T from '/three/three.module.js'

// Project each root onto the outer surface. A vertex chosen by proximity
// alone may instead be on the inside of the folded eyelid.
function follicles({attributes:{rest},index}){
 const fibres=[]
 for(const side of [-1,1])for(const upper of [true,false]){
   // A fixed sample set keeps individual hairs in place as density varies.
   const count=upper?222:116
   const row=Array.from({length:count},(_,n)=>{
     const a=(n+.5+.25*Math.sin(73.7*n+side))/count
     const x=21+27*a,dx=x-35.6
     const noise=Math.sin(a*1483.74+side),tuft=Math.cos(56*a+side)
     const edge=upper?85.42-.016*dx*dx+.072*dx:77.36+.014*dx*dx+.037*dx
     const length=(2+4.84*Math.sin(Math.PI*a*.89))*(.94+.15*noise+.10*tuft)
     return {x:x*side,y:edge+.16*noise,z:64,side,upper,a,noise,tuft,length,rank:(n*.618034+.3*side+1)%1}
   })
   for(let t=0;t<index.count;t+=3){
     const i=index.getX(t),ax=rest.getX(i),ay=rest.getY(i)
     if(ax*side<15||ax*side>55||ay<70||ay>94||rest.getZ(i)<55)continue
     const j=index.getX(t+1),k=index.getX(t+2)
     const bx=rest.getX(j)-ax,by=rest.getY(j)-ay,cx=rest.getX(k)-ax,cy=rest.getY(k)-ay
     const det=bx*cy-cx*by
     if(Math.abs(det)<1e-7)continue
     for(const root of row){
       const x=root.x-ax,y=root.y-ay
       const u=(x*cy-y*cx)/det,v=(y*bx-x*by)/det,w=1-u-v
       if(u<0||v<0||w<0)continue
       const z=rest.getZ(i)*w+rest.getZ(j)*u+rest.getZ(k)*v
       if(z>root.z)Object.assign(root,{i,j,k,w,u,v,z})
     }
   }
   fibres.push(...row.filter(root=>root.i!==undefined))
 }
 return fibres
}
const sample=(attribute,{i,j,k,w,u,v},axis)=>{
 const a=attribute.array,d=attribute.itemSize
 return w*a[i*d+axis]+u*a[j*d+axis]+v*a[k*d+axis]
}

// Give each fibre a camera-facing edge. Below a pixel in width, reduce
// coverage instead of letting hardware rasterization turn it into dots.
function lashMaterial(){
 const material=new T.MeshBasicMaterial({color:0x211712,side:T.DoubleSide,transparent:true,depthWrite:false})
 const viewport=new T.Vector4()
 const height={value:1}
 material.onBeforeRender=renderer=>{height.value=renderer.getCurrentViewport(viewport).w}
 material.onBeforeCompile=shader=>{
   shader.uniforms.lashHeight=height
   const varying='varying vec2 edgeFade;\n'
   shader.vertexShader=varying+'uniform float lashHeight; attribute vec3 along; attribute vec2 fibre;\n'+shader.vertexShader
     .replace('#include <project_vertex>',`
       #include <project_vertex>
       vec3 direction=mat3(modelViewMatrix)*along;
       vec2 lineDir=direction.xy*(-mvPosition.z)+mvPosition.xy*direction.z;
       vec2 normal2d=vec2(-lineDir.y,lineDir.x)/max(.00001,length(lineDir));
       float pixel=2.*gl_Position.w/(lashHeight*projectionMatrix[1][1]);
       float radius=fibre.y*length(modelViewMatrix[0].xyz)/pixel;
       float extent=max(.83,radius+.35);
       gl_Position.xy+=normal2d*vec2(projectionMatrix[0][0],projectionMatrix[1][1])*pixel*extent*fibre.x;
       edgeFade=vec2(fibre.x,min(1.,1.55*radius/extent));
     `)
   shader.fragmentShader=varying+shader.fragmentShader.replace('#include <color_fragment>',`
     #include <color_fragment>
     diffuseColor.a*=edgeFade.y*(1.-smoothstep(.18,1.,abs(edgeFade.x)));
   `)
 }
 return material
}

export function attachLashes(face){
 const {position,lidCorrection}=face.geometry.attributes
 const blink=face.geometry.morphAttributes.position[0]
 const geometry=new T.BufferGeometry(),index=[],fibres=follicles(face.geometry)
 for(let start=0;start<fibres.length*10;start+=10){
   for(let n=start;n<start+8;n+=2)index.push(n,n+2,n+1,n+2,n+3,n+1)
 }
 const points=new T.BufferAttribute(new Float32Array(fibres.length*30),3).setUsage(T.DynamicDrawUsage)
 const along=new T.BufferAttribute(new Float32Array(fibres.length*30),3).setUsage(T.DynamicDrawUsage)
 const width=new T.BufferAttribute(new Float32Array(fibres.length*20),2)
 geometry.setAttribute('position',points)
 geometry.setAttribute('along',along)
 geometry.setAttribute('fibre',width)
 geometry.setIndex(index)
 const mesh=new T.Mesh(geometry,lashMaterial())
 mesh.name='studio-lashes'
 mesh.raycast=()=>{}
 mesh.frustumCulled=false
 face.add(mesh)
 let closed=-1,version=-1,active=[]
 function apply(v){
   const upper=(1+v.lashDensity)*.5,lower=(1+v.lowerDensity)*.5
   active=fibres.filter(f=>f.rank<(f.upper?upper:lower)).map(f=>{
     const {a,noise,tuft,upper}=f
     return {...f,
       length:f.length*(upper?1+.63*v.lashLength:(.43+.32*v.lowerLash)*(1+.15*noise)),
       radius:(upper?.069:.043)*(1+.8*v.lashGauge)*(.93+noise*.14),
       sweep:f.side*((a-.21)*(upper?.65+.65*v.lashFan:.52)+.13*noise+.095*tuft),
       bend:(upper?.51+.62*v.lashCurl:-.25)+.105*tuft+.078*noise}
   })
   let j=0
   for(const {radius} of active)for(let k=0;k<=4;k++){
     const w=radius*(1-(k/4)**1.5)
     width.setXY(j++,-1,w);width.setXY(j++,1,w)
   }
   width.needsUpdate=true
   mesh.material.color.setHex(0x291911).multiplyScalar(2**(-v.lashShade*3.4))
   mesh.material.opacity=.78+.19*v.lashShade
   geometry.setDrawRange(0,24*active.length)
   version=-1
 }
 function pose(){
   const amount=face.morphTargetInfluences[0]
   if(amount===closed&&version===position.version)return
   closed=amount;version=position.version
   let i=0
   for(const f of active){
     const {length,sweep,bend,upper,noise,tuft}=f
     const x=sample(position,f,0)+amount*sample(blink,f,0)
     const y=sample(position,f,1)+amount*(sample(blink,f,1)+sample(lidCorrection,f,0))
     const z=sample(position,f,2)-.07+amount*sample(blink,f,2)
     for(let k=0;k<=4;k++){
       const r=k/4,d=length*r
       const turn=bend*r*(upper?1-.60*amount:1)
       const angle=turn-(upper?.26+amount*.86:.40)+.09*noise+.07*tuft
       const sin=Math.sin(angle),cos=Math.cos(angle)
       const px=x+sweep*d,py=y+sin*d,pz=z+cos*d
       for(let edge=0;edge<2;edge++){
         points.setXYZ(i,px,py,pz)
         along.setXYZ(i++,sweep,sin+turn*cos,cos-turn*sin)
       }
     }
   }
   points.needsUpdate=along.needsUpdate=true
 }
 return {apply,pose}
}
