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
 #if ZONE==3
   // The back panel is continuous across the spine. Polar coordinates
   // wrap there and give the relief shader a false sharp ridge.
   return p.x+.12*p.z;
 #else
 return atan(p.x,p.z)*length(p.xz);
 #endif
}
float fieldPrint(vec3 p){
 vec3 a=p*.091;
 float spot=sin(a.x+cos(a.z*2.2))+cos(a.y*1.65+sin(a.x*1.53))+.75*sin(a.z+a.y*.82)+.32*cos(a.y*4.+a.x*3.);
 return .3+.42*smoothstep(-.64,-.55,spot)+.53*smoothstep(.56,.63,spot);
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
 #if ZONE==1 || ZONE==2
   a=p.x+.34*p.z;
 #endif
 float wave=y+.20*u+4.1*sin(.038*a+.027*y)+1.8*sin(.07*a-.036*y);
 float v=.58*sin(.119*wave+.032*a)+.24*sin(.29*wave-.049*a)+.18*sin(.42*wave);
 #if ZONE==1 || (ZONE==3 && FRONT==1)
   float waist=1.-smoothstep(0.,150.,abs(y-72.));
   float underarm=smoothstep(85.,168.,u)*(1.-smoothstep(15.,145.,abs(y-233.)));
   #if ZONE==1
     float tension=y+.37*abs(a)+9.*sin(.028*a+.018*y);
     v=v*(.08+.33*waist+.22*underarm)+.32*waist*sin(.168*tension-.041*a);
   #else
     v*=.15+.8*waist+.63*underarm;
   #endif
 #elif ZONE==2
   float crease=1.-smoothstep(0.,78.,abs(y));
   float pull=y+.5*p.z-8.*sin(.043*p.x+.019*y);
   v=.14*v+(.34+.26*smoothstep(-28.,26.,p.z))*crease*(sin(.24*pull)+.46*sin(.37*pull+.09*p.z));
 #elif ZONE==3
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
 #if ZONE==1 || ZONE==2
   grain=1.+.028*sin(uv.x*.32+.04*y)*cos(.072*y+.11*uv.x)+.024*sin(.21*y+.035*x);
 #endif
 float fold=.965+.035*sin(.092*y+.012*x+1.5*sin(.022*x))+.015*cos(.16*y+.024*z);
 float wrinkle=drape(p);
 vec3 c=dye*thread*mix(1.,grain,.54)*fold*(1.+.2*wrinkle);
 vec3 gold=vec3(.65,.395,.16),silver=vec3(.55,.6,.62),ink=vec3(.012,.017,.021);
 #if ZONE==3
   c=dye*thread*mix(.93,1.2,grain)*(.89+.21*wrinkle);
   // Wrap a whole number of repeats around a panel. A planar X projection
   // makes a thin check swell into a white loop at the outside of a bent
   // elbow. Keep the fold normals continuous by wrapping only the print.
   #if FRONT==1
     float turns=atan(p.x*.82,p.z+.001)/6.2831853;
     float span=725.;
   #else
     float turns=atan(p.x,p.z+.001)/6.2831853;
     float span=224.;
   #endif
   float period=cut==3.?8.:cut==4.?19.:0.;
   if(period>0.)uv.x=turns*period*floor(span/period+.5);
   if(cut==1.){
     // Retain the photographed checks, including irregular yarn at the
     // intersections. The wardrobe supplies the dye and fold depth.
     c=texture2D(map,vMapUv).rgb*mix(vec3(.36),dye,.75)*(.88+.16*wrinkle);
   }else if(cut==2.){
     c*=.98+.13*sin(uv.y*3.1)*thread;
   }else if(cut==3.)c*=1.-.23*repeatBand(uv.x,8.,.76);
   else if(cut==4.)c*=(1.-.52*repeatBand(uv.x,19.,4.8))*(1.-.52*repeatBand(y,19.,4.8));
   else if(cut==5.)c*=.84+.19*cos(1.35*uv.x);
   else if(cut==6.)c=mix(c,vec3(.67,.57,.39)*thread,repeatBand(y,71.,13.));
   else c*=.92+.15*cos(uv.x*3.)*cos(y*1.5)+.18*repeatBand(y+.04*uv.x,27.,.6);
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
   if(cut==4.)c*=fieldPrint(p);
   if(cut==5.)c+=.065*repeatBand(uv.x,10.,.51);
   if(cut==6.)c=mix(c,vec3(.79,.68,.52)*thread,stripe(abs(z)-7.,3.6)*smoothstep(32.,46.,u));
   if(cut==7.)c*=1.-.38*repeatBand(y+.4*u,11.,1.6)*stripe(y+261.,56.)*f;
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
     tape=y-87.;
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
     float band=y-82.;
   #endif
   float chevron=abs(mod(uv.x+21.,42.)-21.);
   float diamond=abs(band)+chevron*1.13;
   float motif=max(stripe(diamond-22.,4.3),stripe(diamond,6.));
   motif=max(motif,max(stripe(abs(band)-36.,2.9),stripe(abs(band)-45.,1.8)));
   c=mix(c,vec3(.044,.072,.088)*thread,motif);
   c=mix(c,vec3(.39,.096,.05)*thread,stripe(abs(band)-31.,2.)*repeatBand(uv.x,10.,2.6));
 }else if(cut==5.){
   // Soft leather grain and topstitching across the side gusset.
   float pebble=sin(.71*x+.6*z+.33*y)*sin(1.17*y-.29*z+.51*x);
   c*=.83+grain*.2+.058*pebble*(1.-smoothstep(.8,2.,fwidth(y)));
   #if ZONE==1
     zip=x-46.*smoothstep(39.,308.,y);
     float panel=u-88.-.00047*(y-150.)*(y-150.);
     float gusset=smoothstep(-1.,1.,panel);
     c*=1.-.16*gusset-.32*stripe(panel,1.4)-.14*stripe(panel-3.,.7)*stitch;
     c*=1.-.32*stripe(z-6.,1.)*gusset;
     c+=dye*.19*stripe(panel+2.5,.76)*stitch;
     float slot=u-68.-.26*(y-58.);
     c=mix(c,ink,stripe(slot,4.8)*f*stripe(y-58.,37.));
     c+=.38*silver*stripe(slot,1.04)*stripe(y-58.,34.)*f;
     float yoke=y-284.+.16*u;
     c*=1.-.38*stripe(yoke,1.2)-.11*smoothstep(0.,2.,yoke);
     c+=dye*.18*stripe(yoke-3.,.67)*repeatBand(x,4.,1.3);
   #else
     c*=1.-.26*stripe(z+13.,1.1)-.17*stripe(z+16.,.6)*stitch;
     float insetEdge=abs(y-149.+.42*z)-26.;
     c*=1.-.29*stripe(insetEdge,1.)-.1*stripe(insetEdge+3.,.71)-.11*(1.-smoothstep(-1.,1.,insetEdge));
     c*=1.-.32*stripe(hem-22.,1.4);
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
 }else if(cut==7.){
   float d=min(abs(mod(uv.x+y+25.,50.)-25.),abs(mod(uv.x-y+25.,50.)-25.));
   c*=1.-.45*stripe(d,1.45)-.19*stripe(d,3.);
   #if ZONE==1
     c=mix(c,vec3(.079,.041,.023),f*stripe(u-84.-.48*(y-66.),5.2)*stripe(y-66.,40.));
   #endif
 }else if(cut==8.){
   #if ZONE==2
     c=mix(c,vec3(.69,.57,.4)*fold*thread,smoothstep(17.,23.,hem));
     c=mix(c,dye,stripe(hem-43.,3.)+stripe(hem-53.,3.));
   #else
     c*=1.-.36*f*stripe(x-10.,1.);
     c=mix(c,silver,stripe(length(vec2(x,mod(y,53.)-25.)),5.)*f);
     float badge=length(vec2(x-66.,y-210.));
     c=mix(c,vec3(.77,.63,.4),f*max(stripe(badge-23.,2.),stripe(badge-17.,.8)));
     c=mix(c,silver,f*stripe(abs(x-66.)*.84-y+202.,2.)*stripe(y-211.,8.));
     c=mix(c,vec3(.68,.58,.44),stripe(hem-9.,2.6)+stripe(hem-18.,2.));
   #endif
 }else if(cut==9.){
   c*=(1.-.68*repeatBand(y,79.,17.))*(1.-.68*repeatBand(uv.x,79.,17.));
   c*=1.-.43*max(repeatBand(y+29.,79.,1.),repeatBand(uv.x+29.,79.,1.));
   #if ZONE==1
     c=mix(c,gold,stripe(length(vec2(x,mod(y,61.)-25.)),5.)*f);
     c*=1.-.68*stripe(y-204.,4.)*stripe(u-70.,30.)*f;
   #endif
 }else if(cut==10.){
   #if ZONE==1
     c*=1.-.46*stripe(x-17.,2.)*f;
     c=mix(c,ink,stripe(length(vec2(x-6.,mod(y,56.)-27.)),4.6)*f);
     c=mix(c,ink,f*stripe(u-74.,37.)*stripe(y-93.+.21*u,4.));
     c*=1.-.32*stripe(y-245.+.16*u,1.9);
   #endif
   c*=1.-.56*stripe(hem-25.,3.);
 }else if(cut==11.){
   c=mix(c,vec3(.017,.037,.077)*thread,repeatBand(y,34.,7.)*(1.-smoothstep(261.,264.,y)));
   c*=.96+.1*cos(uv.x*1.84);
 }else if(cut==12.){
   c*=fieldPrint(p);
   #if ZONE==1
     float pocket=max(abs(u-68.)-35.,abs(y-176.)-42.);
     c*=1.-.63*f*max(stripe(pocket,2.),stripe(y-198.,4.)*stripe(u-68.,35.));
   #endif
 }else if(cut==13.){
   c+=.035*repeatBand(uv.x,12.,.6);
   #if ZONE==1
     c*=1.-.62*stripe(x-10.,1.8)*f;
     c=mix(c,ink,f*stripe(length(vec2(x,mod(y,74.)-33.)),7.));
     c*=1.-.65*stripe(u-85.,30.)*stripe(y-54.+.08*u,4.)*f;
   #endif
 }else if(cut==14.){
   float level=y+.15*u;
   #if ZONE==1
     float shoulder=smoothstep(249.,252.,level);
   #else
     float shoulder=smoothstep(141.,145.,y);
   #endif
   c=mix(c,vec3(.019,.064,.087)*thread,shoulder);
   c*=1.-.4*repeatBand(level,65.,1.9);
   c=mix(c,ink,stripe(hem-20.,11.));
 }else if(cut==15.){
   #if ZONE==1
     float v=y-.47*u-156.;
   #else
     float v=y-103.;
   #endif
   c=mix(c,vec3(.76,.6,.36)*thread,stripe(v,15.));
   c=mix(c,vec3(.56,.15,.032)*thread,stripe(v+26.,6.));
   c*=1.-.4*smoothstep(31.,35.,v);
 }
 if(cut==16.){
   float cable=mod(uv.x,24.)-12.;
   float twist=cos(y*.13+floor(uv.x/24.)*1.57);
   float stitchY=y*1.76+abs(fract(uv.x*.24)-.5)*5.;
   c*=.92+.14*sin(stitchY)+.13*cos(uv.x*1.48);
   c*=1.+.19*stripe(abs(cable)-abs(twist)*6.,2.9)-.23*stripe(abs(cable)-9.,1.);
   c*=1.-stripe(hem,24.)*(.32+.13*sin(uv.x*2.25));
 }
 #if ZONE==1
   if(cut==16.||cut==17.){
     float inset=max(0.,(y-204.)*.43);
     if(cut==16.){
       vec3 flannel=vec3(.188,.058,.052)*thread*(1.-.54*repeatBand(x,24.,4.5))*(1.-.54*repeatBand(y,24.,5.));
       flannel+=vec3(.1,.076,.056)*max(repeatBand(x+7.,24.,.58),repeatBand(y+7.,24.,.58));
       c=mix(c,flannel,f*smoothstep(0.,2.,inset-u));
       c=mix(c,dye*(.72+.12*sin(1.5*(y+u))),stripe(u-inset-7.,8.)*f);
     }
     c*=1.-f*.53*stripe(u-(cut==16.?inset:0.)-12.,1.3);
     float button=length(vec2(x,mod(y-10.,46.)-23.));
     float radius=cut==16.?6.4:4.2;
     float buttons=f*(1.-smoothstep(radius-.55,radius+.5,button));
     c=mix(c,mix(vec3(.083,.04,.026),gold,.2*stripe(button-radius+1.6,.63)),buttons);
     if(cut==17.){
       float top=105.-.06*u+2.*sin(x*.047);
       float straps=stripe(u-63.+.036*(y-220.),7.3)*smoothstep(185.,215.,y);
       float bib=stripe(u,72.)*(1.-smoothstep(206.,208.,y));
       float apron=max(stripe(y-top,12.),(1.-smoothstep(top,top+2.,y))*smoothstep(-43.,32.,z));
       apron=max(apron,max(straps,bib)*f);
       vec3 linen=vec3(.52,.323,.183)*thread*fold*(.93+.12*wrinkle+.065*cos(.13*x));
       linen*=1.-.29*stripe(y-top-11.,1.2)-.25*stripe(y-top+11.,1.25)-.28*stripe(y-201.,1.1);
       float pocket=max(u-56.,abs(y+17.)-49.);
       linen*=1.-.48*stripe(pocket,1.4)-.15*stripe(pocket+4.,.62)*stitch;
       c=mix(c,linen,apron);
     }
   }
   if(cut==1.||cut==2.||cut==5.||cut==7.||cut==12.||cut==14.||cut==15.){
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
       if(cut==1.||cut==7.||cut==14.){
         float line=patternPoint.y+2.8*sin(atan(patternPoint.x,patternPoint.z)*length(patternPoint.xz)*.037);
         float puff=cut==1.?4.7*(1.-cos(line*6.283/46.)):2.2;
         ${zone===1?'if(cut==1.&&patternPoint.z>0.)puff*=smoothstep(5.,34.,abs(patternPoint.x));':''}
         transformed+=normal*puff;
       }
       ${zone===1?`
       if(cut!=6.&&cut!=9.&&cut!=12.){
         float tuck=smoothstep(321.,393.,patternPoint.y);
         transformed.xz*=1.-tuck*.37;
         transformed.y-=25.*tuck;
       }`:''}`:''}
     `)
   shader.fragmentShader='#define ZONE '+zone+'\n#define FRONT '+Number(front)+'\n'+shader.fragmentShader
     .replace('void main() {',pattern+'\nvoid main() {')
     .replace('#include <normal_fragment_maps>',`
       #include <normal_fragment_maps>
       vec3 tx=dFdx(-vViewPosition),ty=dFdy(-vViewPosition);
       vec3 rx=cross(ty,normal),ry=cross(normal,tx);
       float fdet=dot(tx,rx);
       float relief=drape(dressPoint)*${zone<=2?'1.03':'2.45'};
       vec3 bumpGrad=sign(fdet)*(dFdx(relief)*rx+dFdy(relief)*ry);
       normal=normalize(normal-bumpGrad/max(.001,abs(fdet)));
     `)
     // Dye the cloth before the shared shirt shader draws the placket,
     // lining and yoke, including for light fabric variants.
     .replace(zone===3?'#include <color_fragment>':'#include <alphamap_fragment>',zone===3?`
       #include <color_fragment>
       diffuseColor.rgb=decorate(dressPoint,diffuseColor.rgb);
     `:`
       diffuseColor.rgb=decorate(dressPoint,diffuseColor.rgb);
       #include <alphamap_fragment>
     `)
 }
}
