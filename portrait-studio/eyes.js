import {Vector2,Vector4} from '/three/three.module.js'

// The iris is measured on the cornea in millimetres. The limbus shades
// the outside of the iris, and the lids cast a separate, softer shadow.
export function eyeSurface(material){
 const optical=new Vector4()
 const sheen={value:1}
 material.uniforms.opticalShape={value:optical}
 const rings=new Vector2()
 material.uniforms.irisRings={value:rings}
 material.uniforms.catchlight=sheen
 material.uniforms.portraitGlance={value:0}
 material.uniforms.windowSide={value:1}
 const aspect=material.uniforms.eyeAspect={value:1}
 material.vertexShader='varying float socketLight,side;\n'+material.vertexShader.replace('coord=optical;',`
   coord=optical;
   side=sign(position.x);
   vec3 view=normalize(-(modelViewMatrix*vec4(position,1.)).xyz);
   socketLight=smoothstep(.19,.83,dot(view,normalize(normalMatrix[2])));
 `)
 material.fragmentShader=`
 varying vec2 coord;
 varying float socketLight,side;
 uniform vec2 aim;
 uniform vec2 irisRings;
 uniform float lid,catchlight,eyeAspect,portraitGlance,windowSide;
 uniform vec3 iris;
 uniform vec4 opticalShape;
 void main(){
   vec2 p=(coord*vec2(eyeAspect,1.)-aim*vec2(.56,.48)+vec2(-portraitGlance,.9))/opticalShape.x;
   float r=length(p),a=atan(p.y,p.x);
   float feather=max(.15,.65*fwidth(r));
   float irisRadius=5.94;
   float pupilRadius=2.2*opticalShape.y;
   float pupil=smoothstep(pupilRadius-feather,pupilRadius+feather,r);
   float fade=feather+.31+.24*max(0.,-irisRings.x);
   float outside=smoothstep(irisRadius-fade,irisRadius+fade,r);
   float ray=a+.012*sin(r*2.+a*21.)+.021*cos(a*27.);
   float fibers=.95+.14*sin(ray*71.+r*.56)+.11*sin(ray*39.-r*.76)+.085*cos(a*131.);
   fibers+=.13*cos(13.*a+.8*sin(ray*19.))+.09*cos(9.*r+sin(a*38.));
   float lower=clamp(.54-.10*p.y,0.,1.);
   vec3 pigment=iris*fibers*(.31+1.61*lower);
   pigment*=.77+.23*smoothstep(1.9,3.45,r);
   pigment=mix(pigment,vec3(.008,.006,.005),smoothstep(4.6,5.76,r));
   float inner=1.-smoothstep(2.45,4.93,r+.23*sin(a*29.)+.13*cos(a*47.+r));
   float rim=smoothstep(4.05,5.32,r);
   pigment*=1.+irisRings.y*(inner*vec3(.77,.09,-.34)+vec3(.27,-.21,.02));
   pigment=mix(pigment,iris*.59,clamp(-irisRings.x,0.,1.)*rim);
   pigment*=1.-.8*max(irisRings.x,0.)*rim;
   vec3 lens=mix(vec3(.0019,.0014,.0012),pigment,pupil);
   float edge=smoothstep(3.4,14.,abs(coord.x));
   vec3 white=mix(vec3(.323,.295,.287),vec3(.244,.092,.082),edge);
   white*=(.36+.64*socketLight)*opticalShape.z*vec3(1.+.38*opticalShape.w,1.-.19*opticalShape.w,1.-.16*opticalShape.w);
   float height=coord.y+.018*coord.x*coord.x+lid*7.;
   float shadow=(1.-.76*smoothstep(-2.8,4.3,height))*(1.-.55*edge);
   shadow*=.53+.47*smoothstep(-6.1,-3.35,coord.y);
   float capillary=sin(coord.y*5.3+.8*sin(coord.x*1.9)+.7*sin(coord.x*.76+coord.y*4.));
   white*=1.-edge*vec3(.012,.10,.09)*smoothstep(.79,.98,capillary);
   float scleraLight=.83+.16*cos(.24*coord.x)+.05*sin(1.3*coord.y+cos(coord.x));
   // The medial corner is partially shielded by the nose. Fade to the
   // tear duct gradually instead of leaving a bright white wedge.
   float innerRim=smoothstep(6.,13.,-coord.x*side);
   white=mix(white,vec3(.25,.096,.081),innerRim*.65);
   float keyLight=.90+.10*side*windowSide;
   vec3 eye=mix(lens,white*scleraLight,outside)*shadow*keyLight;
   // A curved catchlight above the pupil with a diffuse sky reflection.
   vec2 d=p-vec2(windowSide*1.67-.14*portraitGlance,1.11);
   float highlight=1.-smoothstep(.13,.57+feather*.34,length(d*vec2(1.06,.83)));
   float pane=1.-smoothstep(.11,.34+feather*.35,length((d-vec2(.81*windowSide,.11))*vec2(1.35,.88)));
   float sky=exp(-.72*pow(abs(p.y-1.54+.066*p.x*p.x),2.))*(1.-smoothstep(2.,6.,r));
   eye+=catchlight*keyLight*(.35+.65*socketLight)*(vec3(.64,.63,.61)*(highlight+.64*pane)+vec3(.022,.027,.036)*sky);
   eye+=catchlight*vec3(.052,.066,.085)*exp(-2.8*length(p+vec2(2.45,.23)));
   float film=exp(-.22*pow(abs(height+3.65),2.))*outside;
   eye+=catchlight*film*vec3(.033,.029,.027)*(.5+.5*cos(.68*coord.x+.3*coord.y));
   gl_FragColor=vec4(eye,1.);
   #include <colorspace_fragment>
 }`
 return (v,color)=>{
   rings.set(v.limbus,v.irisGold)
   material.uniforms.iris.value.setHex(color).multiplyScalar(2**(v.iris*1.75))
   sheen.value=1+.95*v.glint
   aspect.value=1+.155*v.eyeSpan+.103*Math.max(0,v.eyeSpan)**2
   // A wider globe needs a proportionate cornea. Leave the iris and
   // pupil controls free to refine the baseline of each eye shape.
   const cornea=1+.13*Math.max(0,v.eyeSpan)*Math.max(0,v.eyeOpen)
   optical.set(cornea*(1+v.irisSize*.2),1+v.pupil*.43,1+v.white*.6,v.redEye)
 }
}
