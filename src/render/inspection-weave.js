import {sheet} from './surface.js'

// The daily and close-up rigs have different UVs. Register the fabric
// islands on the neutral panels, so a bent elbow cannot pick up a hand,
// a painted arm or a piece of wall from the side of the atlas.
const reference={mom:'mom-turn',dad:'dad-turn'}
const texture=`
uniform sampler2D householdCloth;
vec3 clothSampleAt(vec2 mark){
  vec3 c=texture2D(householdCloth,vec2(mark.x,627.-mark.y)/627.).rgb;
  // Keep folds and the local colouring, leaving the strongest baked
  // shadows to the live lighting pass.
  return 1.12*c+vec3(.008,.005,.004);
}
float stitchBand(float d,float halfWidth){
  float aa=max(.31,.58*fwidth(d));
  return 1.-smoothstep(halfWidth-aa,halfWidth+aa,abs(d));
}
`

// The apron ties at the waist. The light linen wraps past the hip seam
// and finishes with a folded edge, not a blend into the plum shirt.
const apron=`
  float tie=109.-.058*abs(q.x)+1.6*sin(.05*q.x);
  float fall=tie-q.y;
  float side=q.z+32.+.033*fall+1.6*sin(.074*q.y);
  float around=atan(q.x,q.z);
  float strip=clamp(fall,0.,161.);
  float span=44.+13.*min(1.,strip/80.5);
  float panelX=113.+span*clamp(around*.51,-1.,1.);
  float chestX=clamp(q.x*.353,-47.,47.);
  vec3 frontCloth=clothSampleAt(vec2(113.+chestX,clamp(224.+fall*.415,127.,224.)));
  vec3 backCloth=clothSampleAt(vec2(512.-chestX,clamp(229.+fall*(fall>0.?.59:.397),129.,322.)));
  vec3 fabricFace=mix(backCloth,frontCloth,smoothstep(-51.,38.,q.z));
  vec3 linen=clothSampleAt(vec2(panelX,228.+strip*.988));
  float border=min(fall,side);
  float seam=stitchBand(border,1.25);
  float turn=stitchBand(side-4.,1.15);
  float hem=stitchBand(q.y+52.,1.23);
  float loop=stitchBand(fall-16.,1.25);
  float threadLine=stitchBand(side-6.5,.55)*smoothstep(-.52,.23,cos(q.y*1.5));
  float w=max(1.,fwidth(border)*.62);
  float cover=smoothstep(-w,w,border);
  linen*=1.-.31*loop+.15*turn-.31*hem+.19*threadLine;
  fabricFace=mix(fabricFace,linen,cover);
  fabricFace*=1.-.4*seam+.11*stitchBand(border-2.1,.81);
  reliefEdge=cover*(turn-.64*loop-.6*hem)-.81*seam;
`

const cardigan=`
  float level=clamp(296.-.425*(q.y+47.),128.,298.);
  float span=clamp(q.x*.385,-49.,49.);
  vec3 faceA=clothSampleAt(vec2(113.+span,level));
  vec3 faceB=clothSampleAt(vec2(512.-span,level));
  vec3 fabricFace=mix(faceB,faceA,smoothstep(-48.,29.,q.z));
  fabricFace=mix(fabricFace,diffuseColor.rgb,.16);
`

function sleeve(apron,lower){
  const centre=lower?(apron?'188.':'192.'):(apron?'174.+13.*bend':'178.+13.*bend')
  // The fitting pass unwraps both sections into one pattern: zero at
  // the elbow, +213 at the shoulder and -180 at the wrist.
  return `
    float bend=clamp(${lower?'-q.y/180.':'1.-q.y/213.'},0.,1.);
    float mark=${lower?'231.+bend*73.':'150.+bend*83.'};
    float centre=${centre};
    float shift=7.*sin(atan(q.x,q.z)+.37+.22*sin(.024*q.y));
    vec3 fabricFace=clothSampleAt(vec2(centre+shift,mark));
    float line=${lower?'q.y+149.-.071*q.x':'q.y-160.+.41*q.z-.15*q.x'};
    float quilt=stitchBand(line,1.8),edgeLine=stitchBand(line+3.2,.98);
    float chain=stitchBand(line-3.,.56)*smoothstep(-.68,.22,cos(atan(q.x,q.z)*62.));
    float ripple=sin(.149*line+.065*q.x+1.23*sin(q.z*.072));
    float bunched=exp(-pow(abs(q.y)/47.,2.));
    reliefEdge=(.62*bunched+.14)*ripple+.48*edgeLine-.83*quilt;
    fabricFace*=(1.-.27*quilt+.085*edgeLine+.17*chain+.23*bunched*ripple);
    fabricFace=mix(fabricFace,dye,${apron?'.14':'.08'});
  `
}

function trousers(apron,calf){
  // Hiking trousers span the knee on one 543-unit panel. The other cut
  // starts a second panel on the shin. Measure both from the waistband.
  return `
    float station=${calf?'317.':'0.'}-q.y;
    float thighRow=clamp(station/317.,0.,1.);
    float calfRow=clamp((station-317.)/226.,0.,1.);
    float mark=mix(${apron?'400.':'335.'},474.,thighRow)+99.*calfRow;
    float centre=${apron?'144.':'149.+4.*(thighRow+calfRow)'};
    float spread=(13.-calfRow)*sin(atan(q.x,q.z)+.34-.17*sin(.028*station));
    vec3 fabricFace=clothSampleAt(vec2(centre+spread,mark));
    float join=stitchBand(q.z+4.,1.29)*smoothstep(29.,51.,abs(q.x));
    float topstitch=stitchBand(q.z+9.,.83)*smoothstep(29.,51.,abs(q.x));
    float cuff=stitchBand(station-520.+q.x*.06,1.82);
    float knee=station-286.,ankle=station-479.;
    float creaseY=knee-.21*q.z+.14*q.x+5.*sin(.052*q.x-.039*q.z);
    float pinch=exp(-pow(abs(knee)/53.,2.))*(sin(creaseY*.23)+.47*cos(creaseY*.36));
    float gather=ankle+.24*q.z-.19*q.x+4.3*sin(.081*q.x+.045*q.z);
    pinch+=exp(-pow(abs(ankle)/42.,2.))*(.78*cos(gather*.19)+.31*sin(gather*.37));
    reliefEdge=-join-.85*cuff+.43*topstitch+.56*pinch;
    fabricFace*=1.-.28*join-.32*cuff+.081*topstitch+.18*pinch;
  `
}

function panel(node,atlas,kind,pattern){
  const source=node.material,mat=source.clone()
  const key=source.customProgramCacheKey()+'-household-'+kind
  mat.customProgramCacheKey=()=>key
  mat.onBeforeCompile=function(shader,renderer){
    source.onBeforeCompile.call(this,shader,renderer)
    shader.uniforms.householdCloth={value:atlas}
    shader.fragmentShader=texture+shader.fragmentShader
      .replace('#include <alphamap_fragment>',`
        float textileHeight=0.;
        if(textureSize(householdCloth,0).x>1){
          vec3 q=${shader.fragmentShader.includes('varying vec3 dressPoint;')?'dressPoint':'coatPoint'};
          float reliefEdge=0.;
          ${pattern}
          // Broad yarn variation only. Fine relief comes from the same
          // mip-filtered twill as the daily cut, without a seam at +/- pi.
          float grain=.042*sin(q.y*.47+.21*q.z+sin(q.x*.29))*cos(q.z*.31-.24*q.x);
          grain*=1.-smoothstep(1.3,5.,length(fwidth(q)));
          diffuseColor.rgb=fabricFace*(1.+grain);
          textileHeight=.76*reliefEdge+.37*grain+.41*log(.021+dot(fabricFace,vec3(.21,.72,.07)));
        }
        #include <alphamap_fragment>
      `)
      .replace('#include <lights_phong_fragment>',`
        {
          vec3 tx=dFdx(-vViewPosition),ty=dFdy(-vViewPosition);
          vec3 rx=cross(ty,normal),ry=cross(normal,tx);
          float area=dot(tx,rx);
          vec3 slope=sign(area)*(rx*dFdx(textileHeight)+ry*dFdy(textileHeight));
          normal=normalize(normal-slope/max(.01,abs(area)));
        }
        #include <lights_phong_fragment>
      `)
      .replace('#include <lights_fragment_begin>',`
        material.specularColor*=.62+.38*rainCloth.x;
        #include <lights_fragment_begin>
      `)
  }
  node.material=mat
}

export function householdWeave(person){
  const art=reference[person.study]
  if(!art)return
  const atlas=sheet(art),linen=person.study==='mom'
  atlas.anisotropy=4
  const dress=(node,cut,shader)=>{
    if(node?.geometry?.attributes.patternPoint&&node.material.isMeshPhongMaterial)
      panel(node,atlas,art+'-'+cut,shader)
  }
  dress(person.coat,'body',linen?apron:cardigan)
  for(const {sleeve:arm,thigh,shin} of person.limbs){
    dress(arm.top,'shoulder',sleeve(linen,false))
    dress(arm.lower,'cuff',sleeve(linen,true))
    for(const n of thigh.children)dress(n,'thigh',trousers(linen,false))
    for(const n of shin.children)dress(n,'calf',trousers(linen,true))
  }
}
