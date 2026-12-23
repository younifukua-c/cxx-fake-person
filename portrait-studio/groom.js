import * as T from '/three/three.module.js'
import {drapeShader,strandFrames} from '/src/render/inspection-hair-motion.js'

// Only the strand guides and points come from the local UE assets. The
// preview uses WebGL lines, its own shading and a scalp-space fit.
const cache=new Map()
async function readStyle(id){
 if(!cache.has(id)){
   const response=await fetch('/cache/'+id+'.strand')
   if(!response.ok)throw Error('缺少本地发丝采样 · '+id)
   const data=await response.arrayBuffer()
   cache.set(id,data)
   if(cache.size>4)cache.delete(cache.keys().next().value)
 }
 return cache.get(id)
}
function curves(bytes){
 const strands=new Uint32Array(bytes,0,1)[0],data=new Int16Array(bytes,4)
 const size=(data.length-strands)/3,points=new Float32Array(size*3)
 const tipY=new Float32Array(size)
 const flow=new Float32Array(size*3),local=new Float32Array(size*3),index=new Uint32Array((size-strands)*2)
 let p=0,j=0,l=0
 for(let i=0;i<strands;i++){
   const count=data[p++]
   tipY.fill(data[p+3*(count-1)+1]/32,j,j+count)
   const seed=(Math.imul(i+7,2654435761)>>>0)/4294967296
   const grey=(Math.imul(i+177,1709994337)>>>0)/4294967296
   for(let k=0;k<count;k++,j++){
     const next=Math.min(1,count-1-k)*3,prev=Math.min(1,k)*3
     for(let a=0;a<3;a++){
       points[j*3+a]=data[p+a]/32
       flow[j*3+a]=(data[p+next+a]-data[p-prev+a])/32
     }
     local[j*3]=k/(count-1);local[j*3+1]=seed;local[j*3+2]=grey
     if(k){index[l++]=j-1;index[l++]=j}
     p+=3
   }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('tipY',new T.BufferAttribute(tipY,1))
 for(const [name,array] of Object.entries({position:points,flow,local}))geo.setAttribute(name,new T.BufferAttribute(array,3))
 geo.setIndex(new T.BufferAttribute(index,1))
 return geo
}
function hairMaterial(){
 return new T.ShaderMaterial({
   transparent:true,depthWrite:false,
   uniforms:Object.fromEntries(['lift','lengths','tone','shape','hairline','curve','dye'].map(k=>[k,{value:new T.Vector4()}])),
   vertexShader:`
     ${drapeShader}
     attribute vec3 local,flow;
     attribute float tipY;
     uniform vec4 lift,lengths,tone,shape,hairline,curve,dye;
     varying vec4 strand;
     void main(){
       vec3 p=position;
       float t=local.x,seed=local.y;
       float band=smoothstep(56.,144.,p.y);
       float front=smoothstep(39.,95.,p.z);
       float outer=smoothstep(42.,87.,abs(p.x));
       float occiput=1.-smoothstep(-64.,2.,p.z);
       float root=1.-smoothstep(.0,.7,t);
       float volume=lift.x*(.41+.59*t);
       float bend=(lift.y*.98+.06)*t;
       float wave=(p.y*.077+.046*p.x)*(1.+.55*curve.y)+seed*.55;
       float temple=exp(-pow(abs(abs(p.x)-61.)/21.,2.))*front;
       float peak=exp(-pow(abs(p.x)/15.,2.))*front;
       p.y+=root*(hairline.x*15.*front-hairline.y*17.*peak+hairline.z*17.*temple);
       p.y-=hairline.w*outer*(1.-band)*smoothstep(-38.,3.,p.z)*26.;
       p.y+=curve.x*19.*smoothstep(135.,195.,p.y);
       p.x+=t*t*outer*sign(p.x)*curve.z*19.;
       p+=curve.w*(seed-.5)*t*vec3(12.,14.,12.)*sin(t*4.+local.z*6.);
       p.x+=bend*(5.*sin(wave)+5.6*cos(wave*1.43));
       p.z+=bend*6.*cos(wave+.07*p.z);
       p.x+=lift.z*front*(1.-.42*band)*42.+lengths.y*outer*sign(p.x)*17.*t;
       p.y-=lift.w*t*front*59.+lengths.x*occiput*t*85.;
       p.x*=1.038+.147*volume+shape.x*.086+shape.y*.06;
       p.z+=sign(p.z+21.)*(volume*14.+2.);
       p.y+=smoothstep(94.,186.,p.y)*(12.+volume*22.+shape.z*16.);
       p.y+=shape.w*(p.y-78.)*.076;
       vec3 tangent=normalize(flow+vec3(.001));
       float trailing=smoothstep(63.,132.,-tipY+lengths.x*85.);
       vec3 end=hangingStrand(p+tangent,t,trailing);
       p=hangingStrand(p,t,trailing);
       vec3 f=normalize(normalMatrix*normalize(end-p+vec3(.00001)));
       vec3 m=(modelViewMatrix*vec4(p,1.)).xyz;
       vec3 view=normalize(-m);
       float a=dot(f,normalize(mat3(viewMatrix)*vec3(.91,.6,.38)+view));
       float b=dot(f,normalize(mat3(viewMatrix)*vec3(-.8,.89,-.65)+view));
       vec3 rim=vec3(.17,.122,.077)*exp(-49.*a*a)+vec3(.053,.094,.142)*exp(-56.*b*b);
       float variation=.38+.62*seed;
       float salt=step(local.z,clamp(.092+tone.x*(tone.x<0.?.092:.86)+(.048+.72*dye.z)*outer,0.,1.));
       vec3 dark=vec3(.012,.0095,.008)*exp2(tone.z*3.9);
       vec3 base=mix(dark,vec3(.28,.26,.228),salt)*variation*exp2(dye.x*vec3(2.1,.25,-.93)+2.7*t*dye.y);
       float gleam=(.035+.27*band+.11*outer)*variation*(1.+.94*tone.w);
       float coverage=smoothstep(.019,.19,t)+.68*root;
       float alpha=(.34+tone.y*.22)*min(coverage,1.)*(1.-.89*smoothstep(.58,1.,t));
       strand=vec4((base+gleam*rim)*(.57+.43*band),alpha);
       gl_Position=projectionMatrix*vec4(m,1.);
     }`,
   fragmentShader:`varying vec4 strand;
   void main(){
     gl_FragColor=strand;
     #include <colorspace_fragment>
   }`
 })
}
export function attachHair(head){
 const old=head.children.find(o=>o.isLineSegments)
 const material=hairMaterial()
 const drape=strandFrames(head)
 Object.assign(material.uniforms,drape.uniforms)
 let current,revision=0,pending=null
 return async function update(style,v){
   const u=material.uniforms
   u.lift.value.set(v.volume,v.curl,v.sweep,v.fringe)
   u.lengths.value.set(v.nape,v.side,0,0)
   u.tone.value.set(v.grey,v.density,v.strand,v.shine)
   u.shape.value.set(v.width,v.temple,v.skull,v.length)
   u.hairline.value.set(v.line,v.widow,v.templeHair,v.sideburn)
   u.curve.value.set(v.crown,v.waves,v.ends,v.fly)
   u.dye.value.set(v.hue,v.tips,v.salt,0)
   old.material.opacity=.34+v.density*.22
   if(pending===style||(!pending&&current?.name===style))return
   const ticket=++revision
   pending=style
   try{
     const raw=style==='none'||style==='game'?null:await readStyle(style)
     if(ticket!==revision)return
     if(current){head.remove(current);current.geometry.dispose();current=null}
     old.visible=style==='game'
     if(raw){
       current=new T.LineSegments(curves(raw),material)
       current.onBeforeRender=drape.update
       current.name=style
       current.raycast=()=>{}
       current.frustumCulled=false
       head.add(current)
     }
   }finally{if(ticket===revision)pending=null}
 }
}
