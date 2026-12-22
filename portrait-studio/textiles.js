// Garment coordinates are captured before body sliders deform the fabric.
// All stitching, panels and knitted motifs therefore move with the garment.
const pattern=`
uniform float cut;
uniform vec3 dye;
varying vec3 dressPoint;
float stripe(float x,float w){
 float aa=max(.23,.55*fwidth(x));
 return 1.-smoothstep(w-aa,w+aa,abs(x));
}
float repeatBand(float x,float n,float halfWidth){
 return stripe(mod(x+n*.5,n)-n*.5,halfWidth);
}
float arclength(vec3 p){
 return atan(p.x,p.z)*length(p.xz);
}
float weave(vec2 uv){
 float t=dot(uv,vec2(2.85,2.33));
 float g=fract(sin(dot(floor(uv*2.),vec2(27.5,3.7)))*13291.8);
 return mix(1.,.85+.31*g+.065*sin(t)*cos(uv.y*6.),1.-smoothstep(.25,2.,fwidth(t)*.28));
}
// Compression creases radiate from the waist and elbow. The derivatives
// give the same ridges to the specular response as to the diffuse cloth.
float drape(vec3 p){
 float a=arclength(p),u=abs(a),y=p.y;
 float wave=y+.20*u+4.1*sin(.038*a+.027*y)+1.8*sin(.07*a-.036*y);
 float v=.58*sin(.119*wave+.032*a)+.24*sin(.29*wave-.049*a)+.18*sin(.42*wave);
 #if ZONE==1 || (ZONE==3 && FRONT==1)
   float waist=1.-smoothstep(0.,150.,abs(y-72.));
   float underarm=smoothstep(85.,168.,u)*(1.-smoothstep(15.,145.,abs(y-233.)));
   v*=.15+.8*waist+.63*underarm;
 #elif ZONE==2 || ZONE==3
   v*=.32+.71*smoothstep(78.,157.,abs(y));
 #else
   v*=.07;
 #endif
 return v;
}
vec3 decorate(vec3 p,vec3 source){
 float x=p.x,y=p.y,z=p.z,u=abs(x);
 float f=smoothstep(12.,44.,z);
 float lum=dot(source,vec3(.25,.64,.11));
 vec2 uv=vec2(arclength(p),y);
 float thread=weave(uv);
 float grain=clamp((lum+.04)/(textureLod(map,vMapUv,3.5).g+.05),.48,1.65);
 #if ZONE==1
   grain=1.+.085*sin(uv.x*.32+.04*y)*cos(.072*y+.11*uv.x)+.084*sin(.21*y+.035*x);
 #endif
 float fold=.87+.13*sin(.092*y+.012*x+1.5*sin(.022*x))+.04*cos(.16*y+.024*z);
 float wrinkle=drape(p);
 vec3 c=dye*thread*mix(1.,grain,.54)*fold*(1.+.2*wrinkle);
 vec3 gold=vec3(.65,.395,.16),silver=vec3(.55,.6,.62),ink=vec3(.012,.017,.021);
 #if ZONE==3
   c=dye*thread*mix(.93,1.2,grain)*(.89+.21*wrinkle);
   if(cut==1.){
     vec2 b=mod(uv,55.)-27.5;
     c*=1.-.53*stripe(b.x,10.);c*=1.-.53*stripe(b.y,10.);
     c=mix(c,vec3(.63,.48,.31),.62*max(stripe(abs(b.x)-15.,.91),stripe(abs(b.y)-15.,.91)));
   }else if(cut==2.){
     c*=.98+.13*sin(uv.y*3.1)*thread;
   }else c*=1.-.23*repeatBand(uv.x,8.,.76);
   #if FRONT==1
     c*=1.-.54*f*stripe(u-9.,1.23);
   #endif
   return c;
 #elif ZONE==4
   c=dye*thread*clamp(.44+sqrt(lum)*2.4,.52,1.73);
   if(cut==1.)c*=.93+.11*cos(uv.x*2.4+uv.y*3.8)+.17*stripe(y+267.,61.)*f;
   if(cut==2.)c*=.96+.07*cos(uv.y*2.)*cos(1.8*uv.x);
   if(cut==3.){
     float knee=abs(y+277.+.18*u);
     c=mix(c,c*.39,stripe(knee,62.)*smoothstep(-19.,28.,z));
     c+=.095*stripe(knee-59.,1.)*f;
   }
   return c;
 #elif ZONE==5
   c=dye*thread*clamp(.32+sqrt(lum)*2.75,.37,2.1);
   c*=1.-.42*smoothstep(90.,120.,z);
   c+=dye*.5*stripe(y+75.,1.15);
   return c;
 #endif
 float stitch=repeatBand(y,4.,1.36);
 float tape=0.;
 float zip=x;
 #if ZONE==1
   float back=1.-smoothstep(-60.,-28.,z);
   float hem=y+55.;
 #elif ZONE==2
   float hem=y+180.;
 #else
   float hem=0.;
 #endif
 if(cut==1.){
   float line=y+2.8*sin(uv.x*.037);
   c*=1.-.57*repeatBand(line,46.,1.6)-.18*repeatBand(line,46.,4.3);
   c*=.97-.16*cos(line*6.283/46.);
   #if ZONE==1
     c=mix(c,ink,.72*smoothstep(263.,267.,y));
     float welt=u-83.-.32*(y-64.);
     c=mix(c,ink,f*stripe(y-66.,51.)*stripe(welt,4.));
     c+=f*stripe(y-66.,48.)*stripe(welt,.67)*vec3(.15);
   #endif
 }else if(cut==2.){
   #if ZONE==1
     c=mix(c,ink,max(smoothstep(285.,287.,y),1.-smoothstep(0.,3.,y))*.88);
     tape=y-244.+.16*u;
     float pocket=stripe(u-66.,30.)*stripe(y-161.,43.);
     c*=1.-.17*pocket*f;
     float flap=max(abs(u-66.)-30.,abs(y-161.)-43.);
     c*=1.-.42*stripe(flap,1.45)*f;
     c+=vec3(.16,.073,.044)*stripe(flap+3.,.66)*f*max(stitch,repeatBand(x,4.,1.3));
     c=mix(c,ink,f*stripe(u-66.,32.)*stripe(y-196.,4.));
     c=mix(c,silver,f*stripe(u-88.,2.2)*stripe(y-189.,7.6));
     float tag=stripe(x+67.,21.)*stripe(y-167.,11.7)*f;
     c=mix(c,ink,tag*.87);
     float peaks=min(abs(abs(x+72.)*.88+y-172.),abs(abs(x+60.)*.81+y-170.));
     c=mix(c,silver,tag*stripe(peaks,1.5)*stripe(y-167.,6.));
   #elif ZONE==2
     tape=y+97.;
   #else
     tape=100.;
   #endif
   c=mix(c,ink,stripe(tape,14.));
   c=mix(c,silver,stripe(tape,10.));
   c=mix(c,vec3(.87,.9,.7),stripe(tape,1.3));
 }else if(cut==3.){
   c*=.94+.11*cos(uv.x*1.84+3.1*y*sign(sin(.41*uv.x)));
   #if ZONE==1
     c*=1.-.6*stripe(x-42.,1.9)*f;
     c*=1.-.77*stripe(u-90.+.25*(y-52.),4.)*stripe(y-52.,46.)*f;
     float row=mod(y-66.+35.,70.)-35.;
     float btn=length(vec2(u-41.,row));
     float mask=stripe(y-136.,101.)*f;
     c=mix(c,ink,stripe(btn,10.)*mask);
     c=mix(c,gold*clamp(1.+row*.1,.3,1.35),stripe(btn,7.6)*mask);
     c*=1.-mask*.45*stripe(btn-5.3,.79);
   #endif
 }else if(cut==4.){
   float col=uv.x*.31;
   c*=.98+.11*cos(6.28*col+.77*sin(2.35*y));
   #if ZONE==1
     float band=y-253.+.0016*x*x;
   #else
     float band=y+102.;
   #endif
   float chevron=abs(mod(uv.x+21.,42.)-21.);
   float diamond=abs(band)+chevron*1.13;
   float motif=max(stripe(diamond-22.,4.3),stripe(diamond,6.));
   motif=max(motif,max(stripe(abs(band)-36.,2.9),stripe(abs(band)-45.,1.8)));
   c=mix(c,vec3(.044,.072,.088)*thread,motif);
   c=mix(c,vec3(.39,.096,.05)*thread,stripe(abs(band)-31.,2.)*repeatBand(uv.x,10.,2.6));
 }else if(cut==5.){
   c*=.85+grain*.2;
   #if ZONE==1
     zip=x-.26*max(y-51.,0.);
     c*=1.-.51*stripe(abs(x)-85.-.15*(y-173.),1.6);
     float slot=y-199.-.29*x;
     c=mix(c,ink,stripe(slot,6.)*f*stripe(x+59.,34.));
     c+=.47*silver*stripe(slot,1.33)*stripe(x+59.,31.)*f;
   #else
     c*=1.-.37*repeatBand(y,12.,1.4)*stripe(y+42.,35.);
   #endif
 }else if(cut==6.){
   c*=.8+.38*grain+.1*sin(dot(uv,vec2(2.1,2.9)));
   #if ZONE==1
     float line=max(stripe(u-44.,1.1)*f,stripe(y-249.+.14*u,1.6));
     float box=max(u-95.,max(32.-u,abs(y-179.+.26*abs(u-64.))-40.));
     c=mix(c,c*.44,f*stripe(box,2.2));
     line=max(line,f*stripe(box+2.,.92));
     line=max(line,f*stripe(y-201.-.24*abs(u-64.),2.1)*stripe(u-64.,33.));
     c=mix(c,gold,.77*line*stitch);
     c=mix(c,gold,f*stripe(length(vec2(u-64.,y-210.)),4.));
     c=mix(c,gold,f*stripe(length(vec2(x,mod(y+11.,60.)-30.)),4.3));
   #endif
 }else{
   float d=min(abs(mod(uv.x+y+25.,50.)-25.),abs(mod(uv.x-y+25.,50.)-25.));
   c*=1.-.45*stripe(d,1.45)-.19*stripe(d,3.);
   #if ZONE==1
     c=mix(c,vec3(.079,.041,.023),f*stripe(u-84.-.48*(y-66.),5.2)*stripe(y-66.,40.));
   #endif
 }
 #if ZONE==1
   if(cut!=3.&&cut!=4.&&cut!=6.){
     c=mix(c,ink,f*stripe(zip,6.6));
     c=mix(c,cut==5.?gold:silver,f*stripe(zip,2.24)*(.5+.46*stitch));
     c*=1.-.31*stripe(abs(zip)-9.,.82)*f*stitch;
     c=mix(c,ink,f*stripe(zip-3.,4.85)*stripe(y-267.,12.));
     c=mix(c,silver,f*stripe(zip-3.,2.7)*stripe(y-268.,8.5));
   }
 #endif
 #if ZONE==1 || ZONE==2
   if(cut==4.||cut==7.||cut==5.)c*=1.-stripe(hem,24.)*(.32+.13*sin(uv.x*2.25));
   c*=1.-.45*stripe(hem-10.,1.45);
 #endif
 return c;
}
`

export function fabricShader(mat,zone,front,uniforms){
 const weave=mat.onBeforeCompile
 const key='closet-'+zone+'-'+front
 mat.customProgramCacheKey=()=>key
 mat.onBeforeCompile=shader=>{
   weave(shader)
   Object.assign(shader.uniforms,uniforms)
   shader.vertexShader='attribute vec3 patternPoint; varying vec3 dressPoint; uniform float cut;\n'+shader.vertexShader
     .replace('#include <begin_vertex>',`
       #include <begin_vertex>
       dressPoint=patternPoint;
       ${zone<=2?`
       if(cut==1.||cut==7.){
         float line=position.y+2.8*sin(atan(position.x,position.z)*length(position.xz)*.037);
         float puff=cut==1.?4.7*(1.-cos(line*6.283/46.)):2.2;
         transformed+=normal*puff;
       }
       ${zone===1?`
       if(cut!=6.){
         float tuck=smoothstep(321.,393.,patternPoint.y);
         transformed.xz*=1.-tuck*.37;
         transformed.y-=25.*tuck;
       }
       if(cut==3.){
         float tail=1.-smoothstep(-50.,38.,patternPoint.y);
         transformed.y-=tail*91.;
         transformed.xz*=1.+.1*tail;
       }`:''}`:''}
     `)
   shader.fragmentShader='#define ZONE '+zone+'\n#define FRONT '+Number(front)+'\n'+shader.fragmentShader
     .replace('void main() {',pattern+'\nvoid main() {')
     .replace('#include <normal_fragment_maps>',`
       #include <normal_fragment_maps>
       vec3 tx=dFdx(-vViewPosition),ty=dFdy(-vViewPosition);
       vec3 rx=cross(ty,normal),ry=cross(normal,tx);
       float fdet=dot(tx,rx);
       float relief=drape(dressPoint)*2.45;
       vec3 bumpGrad=sign(fdet)*(dFdx(relief)*rx+dFdy(relief)*ry);
       normal=normalize(normal-bumpGrad/max(.001,abs(fdet)));
     `)
     .replace('#include <alphamap_fragment>',`
       diffuseColor.rgb=decorate(dressPoint,diffuseColor.rgb);
       #include <alphamap_fragment>
     `)
 }
}
