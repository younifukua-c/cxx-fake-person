// Fine relief shared by the two fitted heads. Operate in the unposed
// mesh's units, including at UV seams. Derivatives fade unresolved detail
// before the camera pulls back. No screen noise, texture upscaling or clock.
const skinField=`
  uniform float skinWear;
  float ageFold(float distanceToFold,float width,float footprint){
    float radius=width+.42*footprint;
    float q=distanceToFold/radius;
    return exp(-q*q)*width/radius;
  }
  // Keep furrows curved around the brow and the outer corner of each
  // eye. Their positions stay fixed, including through a blink or smile.
  float faceFolds(vec2 face,float noiseOffset,float pixelSize){
    float temple=abs(face.x)-48.;
    float corner=face.y-80.+noiseOffset;
    float fan=smoothstep(-1.,6.,temple)*(1.-smoothstep(8.,20.,temple))*
      (ageFold(corner+.55*temple,.76,pixelSize)+.76*ageFold(corner+.15*temple,.68,pixelSize)
       +.5*ageFold(corner-.28*temple,.57,pixelSize));
    float furrow=face.y-122.+.004*face.x*face.x+.8*sin(face.x*.15)+noiseOffset;
    float brow=(1.-smoothstep(12.,43.,abs(face.x)))*(ageFold(furrow,1.04,pixelSize)
      +.67*ageFold(furrow-8.+.041*face.x,.8,pixelSize));
    float smile=ageFold(abs(face.x)-36.+face.y*.38+noiseOffset,1.81,pixelSize)
      *(1.-smoothstep(5.,25.,abs(face.y-15.)));
    return fan+.78*brow+smile;
  }
  vec3 skinHash(vec2 v){
    vec3 s=fract(v.xyx*vec3(.1031,.1030,.0973));
    s+=dot(s,s.yzx+33.33);
    return fract((s.xxy+s.yzz)*s.zyx);
  }
  vec3 skinNoise(vec2 p){
    vec2 s=floor(p),q=fract(p);
    q=q*q*(3.-2.*q);
    return mix(mix(skinHash(s),skinHash(s+vec2(1.,0.)),q.x),
      mix(skinHash(s+vec2(0.,1.)),skinHash(s+1.),q.x),q.y)-.5;
  }
`

// Two scales of pigmentation sit underneath the surface. Derive a
// tangent-space gradient of the fine folds so the highlight travels over
// them, including on the contours of the lips and the side of the nose.
const detail=`{
  vec3 skinCoord=FACE_POINT;
  vec2 domain=vec2(skinCoord.x*(1.+.0026*(80.-skinCoord.z)),skinCoord.y+.13*skinCoord.z);
  float pixelSize=length(fwidth(domain));
  float nearSkin=1.-smoothstep(.5,2.8,pixelSize);
  float showSkin=nearSkin*(1.-HAIR_MASK)*smoothstep(5.,57.,skinCoord.z);
  vec2 region=vec2(abs(skinCoord.x),skinCoord.y);
  float vermilion=(1.-smoothstep(.55,1.,length((region-vec2(0.,5.))/vec2(28.,8.))));
  float eyeFold=exp(-dot((region-vec2(34.,81.))/vec2(19.,9.),(region-vec2(34.,81.))/vec2(19.,9.)));
  vec3 islands=skinNoise(.23*domain);
  vec3 warm=skinNoise(domain*.81+islands.xy*.65);
  vec3 dots=skinNoise(2.67*domain+warm.xy);
  float fine=1.-smoothstep(.12,.67,pixelSize);
  float micro=1.-smoothstep(.044,.255,pixelSize);
  float tissue=showSkin*(1.-.84*eyeFold);
  diffuseColor.rgb*=1.+tissue*(vec3(.064,.023,.011)*islands.r
    +vec3(.025,-.028,-.049)*warm.r+vec3(.05,.072,.091)*warm.g*fine+.13*dots.z*micro);
  float striae=sin(4.7*domain.x+2.9*warm.x+.24*domain.y);
  float grain=.074*warm.g*fine+.039*dots.r*micro+.032*vermilion*striae*fine;
  float noiseOffset=.64*islands.y+.18*warm.r;
  float folds=skinWear*faceFolds(skinCoord.xy,noiseOffset,pixelSize)*(.91+.55*islands.z);
  float freckles=smoothstep(.18,.43,islands.r+.14*warm.g)*(1.-vermilion);
  diffuseColor.rgb*=1.-tissue*(folds*vec3(.18,.23,.25)
    +skinWear*(vec3(.08,.16,.21)*freckles-.113*islands.g));
  grain+=.062*skinWear*warm.g*fine-.36*folds;
  vec3 dxFace=dFdx(-vViewPosition),dyFace=dFdy(-vViewPosition);
  vec3 axFace=cross(dyFace,normal),ayFace=cross(normal,dxFace);
  float jacobian=dot(dxFace,axFace);
  vec3 change=axFace*dFdx(grain)+ayFace*dFdy(grain);
  change*=sign(jacobian)/max(.0000001,abs(jacobian)*length(normalMatrix[0]));
  normal=normalize(normal-tissue*change/(1.+length(change)));
  roughnessFactor=clamp(roughnessFactor+tissue*(.087*islands.z+.115*warm.b*fine+.063*dots.y*micro+.064*skinWear),.27,.96);
}`

export function skinRelief(shader,point,hair='hair',phong=false){
  shader.uniforms.skinWear??={value:0}
  const light=phong?'#include <lights_phong_fragment>':'#include <lights_physical_fragment>'
  const body=detail.replace('FACE_POINT',point).replace('HAIR_MASK',hair)
  const matrix=shader.fragmentShader.includes('uniform mat3 normalMatrix;')?'':'uniform mat3 normalMatrix;\n'
  const relief=phong?body.replace(/  roughnessFactor=.*;/,''):body
  shader.fragmentShader=matrix+skinField+shader.fragmentShader.replace(light,relief+'\n'+light)
}
