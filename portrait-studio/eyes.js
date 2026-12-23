import {Vector4} from '/three/three.module.js'

// The iris is measured on the cornea in millimetres. The limbus shades
// the outside of the iris, and the lids cast a separate, softer shadow.
export function eyeSurface(material){
 const optical=new Vector4()
 const sheen={value:1}
 material.uniforms.opticalShape={value:optical}
 material.uniforms.catchlight=sheen
 const aspect=material.uniforms.eyeAspect={value:1}
 material.vertexShader='varying float socketLight;\n'+material.vertexShader.replace('coord=optical;',`
   coord=optical;
   vec3 view=normalize(-(modelViewMatrix*vec4(position,1.)).xyz);
   socketLight=smoothstep(.19,.83,dot(view,normalize(normalMatrix[2])));
 `)
 material.fragmentShader=`
 varying vec2 coord;
 varying float socketLight;
 uniform vec2 aim;
 uniform float lid,catchlight,eyeAspect;
 uniform vec3 iris;
 uniform vec4 opticalShape;
 void main(){
   vec2 p=(coord*vec2(eyeAspect,1.)-aim*vec2(.56,.48)+vec2(0.,.9))/opticalShape.x;
   float r=length(p),a=atan(p.y,p.x);
   float feather=max(.12,.65*fwidth(r));
   float irisRadius=5.94;
   float pupilRadius=2.2*opticalShape.y;
   float pupil=smoothstep(pupilRadius-feather,pupilRadius+feather,r);
   float outside=smoothstep(irisRadius-feather,irisRadius+feather,r);
   float fibers=.92+.135*sin(a*71.+r*.56)+.11*sin(a*39.-r*.76)+.08*cos(a*131.);
   float lower=clamp(.54-.10*p.y,0.,1.);
   vec3 pigment=iris*fibers*(.31+1.61*lower);
   pigment*=.77+.23*smoothstep(1.9,3.45,r);
   pigment=mix(pigment,vec3(.008,.006,.005),smoothstep(4.46,5.5,r));
   vec3 lens=mix(vec3(.0019,.0014,.0012),pigment,pupil);
   float edge=smoothstep(5.3,14.6,abs(coord.x));
   vec3 white=mix(vec3(.246,.214,.197),vec3(.175,.079,.065),edge);
   white*=(.36+.64*socketLight)*opticalShape.z*vec3(1.+.38*opticalShape.w,1.-.19*opticalShape.w,1.-.16*opticalShape.w);
   float height=coord.y+.018*coord.x*coord.x+lid*7.;
   float shadow=(1.-.76*smoothstep(-3.2,3.7,height))*(1.-.57*edge);
   shadow*=.53+.47*smoothstep(-6.1,-3.35,coord.y);
   vec3 eye=mix(lens,white,outside)*shadow;
   // A curved catchlight above the pupil with a diffuse sky reflection.
   vec2 d=p-vec2(1.54,1.38);
   float highlight=1.-smoothstep(.09,.48+feather*.34,length(d*vec2(1.1,.86)));
   float sky=exp(-.72*pow(abs(p.y-1.54+.066*p.x*p.x),2.))*(1.-smoothstep(2.,6.,r));
   eye+=catchlight*(.35+.65*socketLight)*(vec3(.56,.55,.53)*highlight+vec3(.026,.035,.047)*sky);
   eye+=catchlight*vec3(.052,.066,.085)*exp(-2.8*length(p+vec2(2.45,.23)));
   gl_FragColor=vec4(eye,1.);
   #include <colorspace_fragment>
 }`
 return (v,color)=>{
   material.uniforms.iris.value.setHex(color).multiplyScalar(2**(v.iris*1.75))
   sheen.value=1+.95*v.glint
   aspect.value=1+.155*v.eyeSpan
   optical.set(1+v.irisSize*.2,1+v.pupil*.43,1+v.white*.6,v.redEye)
 }
}
