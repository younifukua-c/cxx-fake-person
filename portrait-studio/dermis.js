// Linear-light pigment multipliers are shared by the head and hands.
// The base scan stays in place, a separate pass adds surface relief.
export const skinTint={
 base:[1,1,1],ivory:[1.76,2.18,2.32],rose:[1.6,1.75,2.05],sand:[1.38,1.64,1.33],
 honey:[1.14,1.14,.78],tan:[.78,.72,.56],umberSkin:[.41,.38,.33],ebony:[.18,.17,.175]
}
// normal strength, smoothing, raised blemishes, depressed scars, spots
export const surfaces={
 original:[1,0,0,0,0],porcelain:[.14,.82,0,0,0],velvet:[.52,.46,0,0,0],
 grain:[1.68,0,0,.24,0],acne:[1.13,0,1,.14,0],crater:[1.21,0,0,1,0],
 speckle:[.92,.14,0,0,1],pock:[1.23,0,.21,.66,.56]
}
export const relief=`
  // A cheek/temple mask prevents deposits on lips, eyelids and hair.
  float zone=mask*(1.-smoothstep(126.,151.,h))*smoothstep(-19.,22.,h)
    *smoothstep(5.,19.,abs(h-81.))*(1.-lip)*max(.41,smoothstep(10.,36.,u));
  vec2 gridUv=vec2(vHead.x+.22*vHead.z,h);
  vec2 cellCoord=gridUv/5.7;
  vec2 idCell=floor(cellCoord);
  vec3 kernels=fract(sin(vec3(dot(idCell,vec2(19.27,72.62)),dot(idCell,vec2(82.4,16.9)),
    dot(idCell,vec2(46.7,76.2))))*15731.17);
  vec2 dp=(fract(cellCoord)-.28-.44*kernels.xy)*4.7;
  float rr=dot(dp,dp);
  float rad=1.2+1.9*kernels.y;
  float bump=exp(-rr*rad)*zone;
  float acne=lesions.x*step(.68,kernels.z);
  float pit=lesions.y*step(kernels.z,.46);
  float gradient=(.94*acne-1.26*pit)*bump;
  vec3 tangentOffset=normalMatrix*vec3(dp*gradient,0.);
  normal=normalize(normal+tangentOffset-normal*dot(normal,tangentOffset));
  float inflamed=zone*exp(-.75*rr)*acne;
  float dotMask=zone*(1.-smoothstep(.06,.18+.44*kernels.y,rr))*lesions.z*step(.31,kernels.z);
  diffuseColor.rgb*=vec3(1.)+inflamed*vec3(.38,-.48,-.42)
    -dotMask*vec3(.42,.65,.71)-pit*bump*vec3(.34,.41,.45);
  diffuseColor.rgb+=vec3(.14,.082,.055)*acne*bump*bump*bump;
  roughnessFactor=clamp(roughnessFactor-.09*acne*bump+.11*bump*pit,.22,.96);
`
