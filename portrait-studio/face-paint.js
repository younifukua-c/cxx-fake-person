import * as T from '/three/three.module.js'
import {isHair} from './detail-data.js'

// A shared cylindrical surface avoids doubling marks at UV seams. Keep the
// signed hair field separate so shaving cannot erase a blemish underneath.
const N=1024,density=N/256
const U=(x,z)=>(Math.atan2(x,z+18)*84+128)*density
const V=y=>(y+72)*density
function stamp(field,kind,u,v,r,opacity){
 const hair=isHair(kind)
 const channel=kind==='bump'?1:kind==='pit'?2:0
 for(let y=Math.max(0,Math.floor(v-r));y<Math.min(N,v+r);y++){
   for(let x=Math.max(0,Math.floor(u-r));x<Math.min(N,u+r);x++){
     const d=((x+.5-u)**2+(y+.5-v)**2)/(r*r)
     if(d>=1)continue
     const f=opacity*(1-T.MathUtils.smoothstep(d,kind==='mole'?.28:hair?.17:0,1))
     const i=y*N+x
     if(hair){
       const target=kind==='restore'?0:kind==='grow'?1:-1
       field[i]+=(target-field[i])*f
     }else if(kind==='wipe'){
       for(let k=0;k<3;k++)field[i*4+k]*=1-f
       field[i*4+3]+=(255-field[i*4+3])*f
     }else{
       const k=i*4+channel
       field[k]=Math.max(field[k],255*f)
     }
   }
 }
}

function raster(field,stroke){
 const {kind,points,mirror,radius,power}=stroke
 const r=radius*density
 for(const [x,y,z] of points){
   const u=U(x,z),v=V(y)
   function draw(a,b,size,w){
     stamp(field,kind,a,b,size,w*power/100)
     if(mirror&&Math.abs(a-N/2)>.5)stamp(field,kind,N-a,b,size,w*power/100)
   }
   if(kind!=='dust'){draw(u,v,r,1);continue}
   let state=(Math.round(u*100)*571+Math.round(v*100)*197)>>>0
   const random=()=>((state=Math.imul(1664525,state)+1013904223>>>0)/4294967296)
   for(let j=0;j<Math.max(1,radius*1.65);j++){
     const theta=random()*Math.PI*2,dist=Math.sqrt(random())*r
     draw(u+Math.cos(theta)*dist,v+Math.sin(theta)*dist,Math.min(r,1.2+random()*2.7),.38+.62*random())
   }
 }
}
export function facePaint(face){
 const skin=new Uint8Array(N*N*4)
 const map=new T.DataTexture(skin,N,N)
 map.magFilter=T.LinearFilter;map.minFilter=T.LinearFilter;map.needsUpdate=true
 const pattern={value:new T.Vector2()}
 const mat=face.material,compose=mat.onBeforeCompile
 mat.addEventListener('dispose',()=>map.dispose())
 mat.onBeforeCompile=shader=>{
   compose(shader)
   shader.uniforms.surfaceInk={value:map}
   shader.uniforms.sprayOffset=pattern
   shader.fragmentShader='uniform sampler2D surfaceInk; uniform vec2 sprayOffset;\n'+shader.fragmentShader
    .replace('vec2 spots=vec2',`
      vec2 paintUV=vec2(atan(vHead.x,vHead.z+18.)*84.+128.,h+72.)/256.;
      float inPaint=step(0.,min(paintUV.x,paintUV.y))*step(max(paintUV.x,paintUV.y),1.);
      vec4 ink=texture2D(surfaceInk,paintUV)*inPaint;
      vec2 spots=sprayOffset+vec2`)
    .replace('freckle*pigment.x','freckle*pigment.x*(1.-ink.a)')
    .replace('blotch*vec3','(1.-ink.a)*blotch*vec3')
    .replace('float zone=mask','float zone=(1.-ink.a)*mask')
    .replace('vec2 gridUv=vec2','vec2 gridUv=sprayOffset*5.7+vec2')
    .replace('#include <lights_physical_fragment>',`
      // Painted relief uses screen derivatives of the scalar height field.
      // Project the gradient onto the moving surface, including profile views.
      vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition);
      vec3 ax=cross(py,normal),ay=cross(normal,px);
      float det=dot(px,ax);
      float lift=ink.g*.57-ink.b*.61;
      vec3 grad=(ax*dFdx(lift)+ay*dFdy(lift))*sign(det)/max(.000001,abs(det));
      normal=normalize(normal-grad);
      diffuseColor.rgb*=1.-vec3(.81,.94,.97)*ink.r;
      diffuseColor.rgb*=1.+vec3(.24,-.53,-.49)*ink.g-vec3(.25,.32,.34)*ink.b;
      roughnessFactor=clamp(roughnessFactor+ink.b*.1-ink.g*.07,.16,.99);
      #include <lights_physical_fragment>`)
 }
 let lastSkin='',lastBeard='',field
 const ink={revision:0,sample(x,y,z){
   if(!field)return 0
   const u=Math.floor(U(x,z)),v=Math.floor(V(y))
   return u>=0&&v>=0&&u<N&&v<N?field[v*N+u]:0
 }}
 return details=>{
   const strokes=details?.strokes??[],n=details?.pattern??0
   pattern.value.set((n*37%977)*.239,(n*71%991)*.137)
   const pigment=strokes.filter(s=>!isHair(s.kind)),beard=strokes.filter(s=>isHair(s.kind))
   const sk=JSON.stringify(pigment),bk=JSON.stringify(beard)
   if(sk!==lastSkin){
     skin.fill(0)
     for(const s of pigment)raster(skin,s)
     map.needsUpdate=true;lastSkin=sk
   }
   if(bk!==lastBeard){
     if(beard.length){
       field??=new Float32Array(N*N);field.fill(0)
       for(const s of beard)raster(field,s)
     }else field=null
     ink.revision++;lastBeard=bk
   }
   return ink
 }
}
