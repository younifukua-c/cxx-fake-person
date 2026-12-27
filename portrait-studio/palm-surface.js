import {BufferAttribute,MathUtils} from '/three/three.module.js'

// Freeze coordinates on the neutral scan, before curl, grip and resizing.
// Both meshes use wrist coordinates in 6.25 units/cm, including UV seams.
export function palmSurface(geo,mat,local,rays,side,body){
 const count=geo.attributes.position.count
 const rest=new BufferAttribute(new Float32Array(count*4),4)
 const pad=new BufferAttribute(new Float32Array(count*4),4)
 let nearest=Infinity,tip,centerDistance=Infinity,center
 for(let k=0;k<local.length;k+=3){
   if(body&&(Math.abs(body[k])<=39||body[k+1]>=109))continue
   const sign=side||Math.sign(body[k])
   const x=local[k],y=local[k+1],z=local[k+2],i=k/3
   rest.setXYZW(i,x,-y,z,sign)
   if(sign<0){
     const distance=(x+10)**2+(y+32)**2+z*z
     if(distance<centerDistance){centerDistance=distance;center=i}
   }
   let best=Infinity
   for(const [j,[name,x0,y0,z0,x1,y1,z1]] of rays.entries()){
     const t=MathUtils.clamp((y-y0)/(y1-y0),0,1.18)
     const u=z-MathUtils.lerp(z0,z1,t),depth=x-MathUtils.lerp(x0,x1,t*t)
     const d=depth*depth+u*u+(y-MathUtils.lerp(y0,y1,t))**2
     if(sign<0&&name==='middle'){
       const dist=(x-x1+5)**2+(y-y1-4)**2+(z-z1)**2
       if(dist<nearest){nearest=dist;tip=i}
     }
     if(d>=best)continue
     best=d
     // Follow the slope of the distal phalanx around the pad.
     pad.setXYZW(i,u,(y1-y)*.86-(x-x1)*.51+3,depth,j+1)
   }
 }
 geo.setAttribute('palmRest',rest)
 geo.setAttribute('padRest',pad)
 const identity={value:[0,0]},wear={value:0},compile=mat.onBeforeCompile,key=mat.customProgramCacheKey()
 mat.customProgramCacheKey=()=>key+'-palm'
 mat.onBeforeCompile=shader=>{
   compile.call(mat,shader)
   shader.uniforms.palmId=identity
   shader.uniforms.printWear=wear
   shader.uniforms.skinWear??={value:0}
   shader.vertexShader='attribute vec4 palmRest,padRest; varying vec4 wristPoint,padPoint;\n'+shader.vertexShader
    .replace('#include <begin_vertex>','#include <begin_vertex>\nwristPoint=palmRest;padPoint=padRest;')
   shader.fragmentShader=functions+shader.fragmentShader.replace('#include <lights_physical_fragment>',relief+'\n#include <lights_physical_fragment>')
 }
 return {tip,center,update(seed,age=0){
   identity.value[0]=(seed&65535)/65536
   identity.value[1]=(seed>>>16)/65536
   wear.value=MathUtils.clamp(age,-1,1)
 }}
}

const functions=`
varying vec4 wristPoint,padPoint;
uniform vec2 palmId;
uniform float printWear,skinWear;
vec3 handNoise(float n){
 vec3 h=fract(vec3(palmId,palmId.x+palmId.y)*vec3(73.17,193.31,59.81)+n*vec3(.127,.831,.317));
 h+=dot(h,h.yzx+19.19);
 return fract((h.xxy+h.yzz)*h.zyx);
}
// All frequencies are in the neutral wrist frame, including the pore mask.
// Bilinear value noise keeps the fields continuous across UV islands.
float skinField(vec2 p){
 vec2 i=floor(p),t=fract(p);
 t=t*t*(3.-2.*t);
 vec4 k=i.x+vec4(0.,1.,0.,1.)+157.*(i.y+vec4(0.,0.,1.,1.));
 k=fract(k*.1031);
 k*=k+33.33;
 k=fract(k*(k+k));
 return mix(mix(k.x,k.y,t.x),mix(k.z,k.w,t.x),t.y)-.5;
}
float handFold(float d,float w){
 float aa=max(.01,fwidth(d)*.5);
 return (1.-smoothstep(0.,w+aa,abs(d)))*w/(w+aa);
}
float handRidge(float cycles,float offset){
 // Fade sub-pixel relief instead of producing interference at normal distance.
 float fade=1.-smoothstep(.18,.49,fwidth(cycles));
 float wave=cos(6.2831853*(cycles+offset));
 return fade*(wave-.2*wave*wave+.10);
}
float handRidge(float cycles){return handRidge(cycles,0.);}
float handSpan(float x,float radius){
 return 1.-smoothstep(.36*radius,radius,abs(x));
}
// Recurving loops open toward a side of the pad. The alternative whorl
// winds into a core and the arch rises through it. Below the core all
// three flows turn into the transverse ridges above the distal crease.
float fingerPrint(vec2 p,vec3 r,vec3 s,float warp){
 vec2 q=p+(r.xy-.5)*vec2(2.6,3.2);
 q.x*=s.x<.5?-1.:1.;
 q.x+=.31*sin(.55*q.y+5.*r.z)+.28*warp;
 q.y+=.16*sin(.78*q.x+4.*s.y)+.16*warp;
 float freq=2.98+.46*s.y;
 float angle=.52+.64*s.z;
 vec2 axis=vec2(cos(angle),sin(angle));
 vec2 loop=vec2(dot(axis,q),dot(vec2(-axis.y,axis.x),q));
 loop.x+=.045*min(loop.y,0.)*min(loop.y,0.);
 float hairpin=length(vec2(loop.x,.87*max(0.,loop.y)));
 vec2 core=vec2(q.x+.23*q.y,q.y*.79);
 float radius=length(core);
 // Keep the angle out of fwidth. Wrapping at +/- pi must not cut a
 // straight line into an otherwise continuous whorl.
 float turn=atan(core.y,core.x+.0001)*.15915494;
 float arch=(q.y-(1.7+1.8*r.x)*exp(-.13*q.x*q.x)+.08*q.x)*freq;
 float fork=smoothstep(-.6,.6,q.x+.32*q.y-6.*s.y+2.5)*smoothstep(-1.,.8,q.y+4.*s.x-1.8);
 float flow=r.z<.59?hairpin*freq:(r.z<.86?radius*freq:arch);
 float tip=handRidge(flow+fork+.30*warp+s.z,r.z>=.59&&r.z<.86?turn:0.);
 float base=q.y+.045*q.x*q.x-.26*q.x+.25*warp;
 return mix(handRidge(base*freq),tip,smoothstep(-6.4,-3.4,base));
}
// Distance from the neutral fingertip reference to each flexion zone.
// The thumb has one interphalangeal joint and a separate thenar crease.
float fingerFolds(vec2 p,float digit,vec3 s,float jitter){
 float thumb=1.-step(1.5,digit),little=step(4.5,digit);
 float dip=mix(9.4,7.2,little)+1.7*thumb;
 float pip=mix(26.2,20.5,little)+1.9*(1.-step(.5,abs(digit-3.)));
 float d=p.y+dip-.039*p.x*p.x+(s.x-.5)*.28*p.x+jitter;
 float m=p.y+pip-.026*p.x*p.x+(s.y-.5)*.36*p.x+jitter;
 float mainFold=handFold(d,.37)+.52*handFold(d+1.1+.13*p.x,.22)*handSpan(p.x-1.,5.3);
 float middle=handFold(m,.45)+.65*handFold(m-1.55+.085*p.x,.33)
             +.37*handFold(m+.99-.16*p.x,.21)*handSpan(p.x+2.,6.);
 return (mainFold+(1.-thumb)*middle)*handSpan(p.x,7.1+thumb);
}
float palmFolds(float u,float v,float arc,vec3 a,vec3 b,float jitter){
 // Trace the existing flexion valleys in the scan. The radial crease is
 // already deep in the normal map. Only add soft side folds along its edge.
 float curve=max(0.,u+15.);
 curve*=curve;
 float high=v-45.-.038*curve+1.6*(a.x-.5)+.52*sin(u*.32+a.y*5.)+jitter;
 float low=v-39.-.028*curve+1.8*(b.z-.5)+.67*sin(.21*u+b.x*4.)+jitter;
 float thenar=arc+jitter+.39*sin(.23*v+6.*a.z);
 float lines=.88*handFold(high,.46)*handSpan(u+13.,19.)
            +.93*handFold(low,.47)*handSpan(u+8.,22.)
            +.42*handFold(thenar,.45)*handSpan(v-28.,21.);
 float branches=.51*handFold(thenar-1.3+.10*(v-22.),.24)*handSpan(v-22.,13.)
               +.46*handFold(high+.33*u+4.,.26)*handSpan(u+10.,12.)
               +.52*handFold(low-.35*u+1.,.22)*handSpan(u+1.,12.)
               +.34*handFold(u+10.+6.*b.x-.30*v+.003*v*v+jitter,.29)*handSpan(v-26.,18.)
               +.33*handFold(thenar+.31*(v-30.),.21)*handSpan(v-24.,12.)
               +.37*handFold(high-1.9-.19*u,.19)*handSpan(u+14.,11.);
 return lines+branches;
}
`

const relief=`
if(abs(wristPoint.w)>.99){
 float sideKey=step(0.,wristPoint.w)*17.;
 vec3 a=handNoise(1.+sideKey),b=handNoise(2.+sideKey);
 float u=wristPoint.z,v=wristPoint.y;
 float digit=floor(padPoint.w+.5);
 vec3 r=handNoise(digit+sideKey+3.),s=handNoise(digit+sideKey+9.);
 float thumb=1.-step(1.5,digit);
 float intoFinger=smoothstep(46.,63.,v+max(0.,-u)*.21+thumb*5.);
 // Interpolated digit indices in the web are palm skin, never another print.
 intoFinger*=1.-smoothstep(.02,.4,abs(padPoint.w-digit));
 float front=mix(1.-smoothstep(-5.,2.,wristPoint.x),1.-smoothstep(-4.6,.6,padPoint.z),intoFinger);
 float skin=front*smoothstep(-2.,7.,v);
 vec2 st=vec2(u,v-.38*wristPoint.x)+31.*a.xy;
 float footprint=length(fwidth(st));
 float closeUp=1.-smoothstep(.06,.24,footprint);
 float mottling=skinField(st*.31);
 float warp=skinField(st*1.13);
 float fine=skinField(st*3.81)*closeUp;
 float pores=skinField(st*7.5)*(1.-smoothstep(.095,.195,footprint));
 float speck=skinField(st*13.1)*(1.-smoothstep(.065,.143,footprint));
 float jitter=.52*mottling+.19*warp+.077*fine;
 float arc=u-.56-.0145*(v-22.)*(v-22.)+.79*(b.y-.5);
 float folds=palmFolds(u,v,arc,a,b,jitter);
 // Separate fields follow the thenar pad, palm heel and metacarpal pads.
 // They dissipate at flexion creases rather than running over the joint.
 float bow=v+.013*u*u+.94*sin(.15*u+4.*a.y)+.4*sin(.22*v+.092*u);
 float fan=.79*u-.53*v+.016*(v-24.)*(v-24.)+.58*sin(.22*u+b.y);
 float heel=.52*u+.76*v+.009*u*u+.62*sin(.21*v);
 float freq=3.13+.45*a.x;
 float palm=mix(handRidge(heel*freq+warp),handRidge(bow*freq+warp),smoothstep(12.,34.,v));
 palm=mix(palm,handRidge(fan*freq+warp),smoothstep(-4.,6.,arc));
 vec2 pad=padPoint.xy;
 float creases=fingerFolds(pad,digit,s,jitter);
 float tip=smoothstep(-11.,-5.,pad.y);
 float shaft=.96*pad.y+.043*pad.x*pad.x+.5*sin(.32*pad.y+4.*s.x+.44*pad.x)+jitter;
 float ridges=mix(.35*handRidge(shaft*freq),fingerPrint(pad,r,s,warp),tip);
 // Sparse pressure lines branch and fade between pads. They interrupt
 // the ridge relief, unlike the deeper creases that follow the joints.
 vec2 across=vec2(.8*st.x-.6*st.y,.6*st.x+.8*st.y);
 float thread=skinField(across*vec2(.19,1.22)+.14*warp);
 float secondary=smoothstep(.21,.43,abs(thread))*(.5+mottling)*closeUp;
 float pressure=mix(folds,creases,intoFinger);
 float groove=skin*min(1.45,pressure*(1.+.31*printWear+.29*skinWear)
   +secondary*(.48+.32*printWear+.44*skinWear)*(1.-.81*tip*intoFinger));
 float facing=smoothstep(.14,.61,abs(dot(normal,normalize(vViewPosition))));
 float crest=mix(.61*palm,ridges,intoFinger)*(.93+.45*mottling+.44*warp+.65*fine+.81*pores);
 crest*=skin*facing*(1.-.8*min(1.,groove))*(1.+.17*printWear);
 float grain=skin*(.39*fine+.68*pores+.78*speck)*(1.+.34*printWear);
 // The back of the knuckles has crosswise folds, not fingerprint ridges.
 // Use the rest pose so a closed fist doesn't drag these over the nail.
 float backArea=(1.-front)*smoothstep(-3.,8.,v)*(1.-smoothstep(-9.,-3.,pad.y)*intoFinger);
 float knuckle=v-52.+.008*u*u+jitter;
 float fingerJoint=pad.y+.049*pad.x*pad.x+jitter;
 float flexLines=handFold(knuckle,.65)+.61*handFold(knuckle+2.3,.47)
   +intoFinger*(handFold(fingerJoint+14.,.56)+.67*handFold(fingerJoint+16.,.41)
     +.79*handFold(fingerJoint+28.,.72));
 float weathered=backArea*skinWear*(1.-smoothstep(.3,1.57,footprint));
 float creasesBack=weathered*(flexLines+.67*secondary);
 float height=.010*crest+.011*grain-.060*groove-.078*creasesBack+.021*weathered*warp;
 // Preserve the scan's knuckle detail but suppress the sharp tangent-space
 // highlights on the curved sides of the distal pads.
 float cushion=smoothstep(-1.5,4.,-padPoint.z)*intoFinger;
 normal=normalize(mix(normal,normalize(vNormal),.86*cushion));
 vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
 vec3 rx=cross(dy,normal),ry=cross(normal,dx);
 float det=dot(dx,rx);
 vec3 gradient=sign(det)*(dFdx(height)*rx+dFdy(height)*ry);
 normal=normalize(normal-gradient/max(abs(det)+length(gradient)*2.8,.000001));
 diffuseColor.rgb*=1.+.056*crest+.168*grain-.22*groove;
 diffuseColor.rgb*=1.+skin*(mottling+.54*warp)*vec3(.097,.186,.22);
 diffuseColor.rgb*=1.-.21*creasesBack-weathered*vec3(.096,.17,.21)*smoothstep(.14,.41,mottling);
 float flush=mix(.42*handSpan(arc-10.,15.)+.35*handSpan(v-49.,12.),tip,intoFinger);
 diffuseColor.rgb*=1.+skin*(vec3(.094,.075,.085)+flush*vec3(.086,-.059,-.068));
 roughnessFactor=clamp(max(roughnessFactor,.64*max(skin,cushion))+.019*crest+.05*grain+.06*groove+.07*weathered,.05,1.);
}
`
