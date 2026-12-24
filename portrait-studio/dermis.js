// Linear-light pigment multipliers are shared by the head and hands.
// The base scan stays in place, a separate pass adds surface relief.
export const skinTint={
 base:[1,1,1],ivory:[1.76,2.18,2.32],rose:[1.6,1.75,2.05],sand:[1.38,1.64,1.33],
 honey:[1.14,1.14,.78],tan:[.78,.72,.56],umberSkin:[.41,.38,.33],ebony:[.18,.17,.175]
}
const finishes={
 natural:[0,1,1,1,0],dew:[-.106,1.41,.78,1,-.14],
 field:[.09,.84,.45,1.49,.38],silk:[.011,.86,1.48,.46,.08]
}
// Apply the same grade in linear space before the different material
// responses. A separate hand tone is always relative to this complexion.
export function skinGrade(parts,v){
 const [rough,light,soft,age,cast]=finishes[parts.skin]
 const stress=.75*v.years+.55*v.wear-.38*v.female
 const exposure=2**(.84*v.tone-.15*stress),warm=v.warm+cast
 const [r,g,b]=skinTint[parts.pigment]
 const rgb=[r*exposure*(1+.25*warm),g*exposure,b*exposure*(1-.31*warm)]
 return {rough,light,soft,age,stress,rgb}
}
// normal strength, smoothing, raised blemishes, depressed scars, spots
export const surfaces={
 original:[1,0,0,0,0],porcelain:[.14,.82,0,0,0],velvet:[.52,.46,0,0,0],
 grain:[1.68,0,0,.24,0],acne:[1.13,0,1,.14,0],crater:[1.21,0,0,1,0],
 speckle:[.92,.14,0,0,1],pock:[1.23,0,.21,.66,.56]
}
export const relief=`
  // Sub-texel relief, locked to the scan UVs. Resolve elongated pores
  // with an analytic gradient, then fade them as the pixel footprint
  // approaches the feature size. Do not sharpen the scan at a distance.
  vec2 poreUV=vMapUv*8192.;
  vec2 traceWidth=fwidth(poreUV);
  float resolved=1.-smoothstep(1.1,4.7,max(traceWidth.x,traceWidth.y));
  float exposed=mask*(1.-max(lip,hair))*(1.-shade)*specAccess;
  float grainStrength=resolved*exposed*(1.-tint.w)*clamp(.7+detail.y,0.,1.7);
  vec2 tileCoord=poreUV*mat2(.41,-.19,.19,.41);
  vec2 tileIndex=floor(tileCoord);
  vec3 randCell=fract(vec3(tileIndex.xyx)*vec3(.1031,.1030,.0973));
  randCell+=dot(randCell,randCell.yzx+33.33);
  vec3 offsetCell=fract((randCell.xxy+randCell.yzz)*randCell.zyx);
  vec2 qPore=(fract(tileCoord)-.25-.5*offsetCell.xy)*vec2(6.1,5.1);
  float opening=exp(-dot(qPore,qPore))*grainStrength*(.32+.68*offsetCell.z);
  float lidCover=1.-smoothstep(3.,14.,abs(orbitH-82.));
  opening*=1.-.9*lidCover;
  vec3 poreSlope=normalMatrix*vec3(-qPore*.23*opening,0.);
  normal=normalize(normal+poreSlope-dot(poreSlope,normal)*normal);
  diffuseColor.rgb*=1.-.092*opening;
  roughnessFactor=clamp(roughnessFactor+.054*opening,.26,.96);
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
