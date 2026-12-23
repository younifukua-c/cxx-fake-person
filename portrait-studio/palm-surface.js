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
 const identity={value:[0,0]},compile=mat.onBeforeCompile,key=mat.customProgramCacheKey()
 mat.customProgramCacheKey=()=>key+'-palm'
 mat.onBeforeCompile=shader=>{
   compile.call(mat,shader)
   shader.uniforms.palmId=identity
   shader.vertexShader='attribute vec4 palmRest,padRest; varying vec4 wristPoint,padPoint;\n'+shader.vertexShader
    .replace('#include <begin_vertex>','#include <begin_vertex>\nwristPoint=palmRest;padPoint=padRest;')
   shader.fragmentShader=functions+shader.fragmentShader.replace('#include <lights_physical_fragment>',relief+'\n#include <lights_physical_fragment>')
 }
 return {tip,center,update(seed){
   identity.value[0]=(seed&65535)/65536
   identity.value[1]=(seed>>>16)/65536
 }}
}

const functions=`
varying vec4 wristPoint,padPoint;
uniform vec2 palmId;
vec3 handNoise(float n){
 vec3 h=fract(vec3(palmId,palmId.x+palmId.y)*vec3(73.17,193.31,59.81)+n*vec3(.127,.831,.317));
 h+=dot(h,h.yzx+19.19);
 return fract((h.xxy+h.yzz)*h.zyx);
}
float handFold(float d,float w){
 float aa=max(.01,fwidth(d)*.5);
 return (1.-smoothstep(0.,w+aa,abs(d)))*w/(w+aa);
}
float handRidge(float cycles){
 // Fade sub-pixel relief instead of producing interference at normal distance.
 float fade=1.-smoothstep(.19,.48,fwidth(cycles));
 float wave=cos(6.2831853*cycles);
 return fade*(wave+.18*wave*wave-.09);
}
`

const relief=`
if(abs(wristPoint.w)>.99){
 float sideKey=step(0.,wristPoint.w)*17.;
 vec3 a=handNoise(1.+sideKey),b=handNoise(2.+sideKey);
 float u=wristPoint.z, v=wristPoint.y;
 float digit=floor(padPoint.w+.5);
 vec3 r=handNoise(digit+sideKey+3.),s=handNoise(digit+sideKey+9.);
 float intoFinger=smoothstep(43.,62.,v+max(0.,-u)*.22);
 float front=mix(1.-smoothstep(-5.,2.,wristPoint.x),1.-smoothstep(-4.8,.3,padPoint.z),intoFinger);
 float skin=front*smoothstep(-2.,7.,v);
 float jitter=.115*sin(.96*u+.44*v)+.045*sin(2.1*u-.73*v)+.24*sin(.41*u+.33*v+9.*b.x);
 float lineA=v-44.-4.*a.x+.19*u+.005*u*u+1.05*sin(u*.14+a.y*4.)+jitter;
 float lineB=v-31.-6.*b.z-.22*u+.006*u*u+1.5*sin(.13*u+b.x*3.)+jitter;
 float arc=u-4.-4.*b.y-.021*(v-25.-3.*a.z)*(v-25.-3.*a.z)+jitter;
 float folds=handFold(lineA,.55)*(1.-smoothstep(3.,17.,u))*smoothstep(-30.,-18.,u)
            +handFold(lineB,.47)*smoothstep(-30.,-13.,u)*(1.-smoothstep(10.,22.,u))
            +handFold(arc,.56)*smoothstep(3.,14.,v)*(1.-smoothstep(39.,48.,v))
            +.53*handFold(arc-1.32+.12*(v-22.),.24)*(1.-smoothstep(12.,22.,abs(v-24.)))
            +.41*handFold(lineA+.33*u+4.,.25)*(1.-smoothstep(3.,14.,abs(u+10.)))
            +.47*handFold(lineB-.42*u+2.,.31)*(1.-smoothstep(3.,12.,abs(u+4.)))
            +.34*handFold(u+12.+4.*b.x-.29*v+.003*v*v+jitter,.32)*(1.-smoothstep(4.,17.,abs(v-30.)));
 float field=v+.012*u*u+1.3*sin(.13*u+a.y*4.)+.53*sin(.22*v+.092*u);
 float fan=length(vec2(u-27.-a.z*4.,(v-24.)*.81));
 float palm=mix(handRidge(field*(2.22+.36*a.x)),handRidge(fan*(2.41+.28*b.y)),smoothstep(-6.,3.,arc));
 float joint=padPoint.y+14.+.042*padPoint.x*padPoint.x+jitter;
 float creases=handFold(joint,.46)+.52*handFold(joint+1.53,.25)+handFold(joint+15.+1.4*s.x,.51);
 vec2 q=padPoint.xy+(r.xy-.5)*vec2(3.,4.);
 q.x+=(s.x-.5)*.58*q.y+.56*sin(.41*q.y+s.z*5.);
 q.y+=.24*sin(.58*q.x+r.z*4.)+.047*q.x*q.x;
 float loop=length(vec2(q.x,q.y*.75)+vec2(.13*sin(q.y),.19*cos(q.x)));
 float arch=q.y-.10*q.x*q.x;
 float bow=length(vec2(q.x+.15*q.y,max(q.y,-.18*q.y)*.86));
 float flow=mix(mix(loop,bow,smoothstep(.2,.58,r.z)),arch,smoothstep(.78,.96,r.z));
 // A few split ridges and minute irregularities break up the nested rings.
 float branch=smoothstep(-.46,.46,q.x+.27*q.y-7.*s.y+3.)*smoothstep(-3.,.9,q.y+7.*s.x-4.);
 float phase=flow*(2.24+.37*s.y)+s.z+branch+.043*sin(q.y*2.6+q.x)+.025*sin(4.2*q.x-3.7*q.y);
 float ridges=handRidge(phase);
 float tip=smoothstep(-13.,-7.,padPoint.y);
 ridges=mix(handRidge(joint*2.48+.17*sin(u)),ridges,tip);
 float groove=skin*min(1.2,mix(folds,creases,intoFinger));
 float micro=sin(14.8*u+3.7*v)*sin(17.3*v-4.6*u)*(1.-smoothstep(.065,.17,fwidth(v)+fwidth(u)));
 float facing=smoothstep(.13,.55,abs(dot(normal,normalize(vViewPosition))));
 float crest=skin*facing*(mix(palm,ridges,intoFinger)*(.88+.15*micro)+.18*micro);
 float height=.009*crest-.072*groove;
 vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
 vec3 rx=cross(dy,normal),ry=cross(normal,dx);
 float det=dot(dx,rx);
 vec3 gradient=sign(det)*(dFdx(height)*rx+dFdy(height)*ry);
 normal=normalize(normal-gradient/max(abs(det)+length(gradient)*1.9,.000001));
 diffuseColor.rgb*=1.+.039*crest-.24*groove;
 roughnessFactor=clamp(max(roughnessFactor,.56*skin)+.031*crest+.06*groove,.05,1.);
}
`
