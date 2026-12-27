import * as T from '/three/three.module.js'

// Fixed light sources for the transparent inventory viewport. Reflection
// vectors pass through two broad light cards, a warm shelf and a cool rim.
const vertexShader=`
varying vec3 vPart,vNormalEye,vBasis;
void main(){
  vPart=position;
  vNormalEye=normalMatrix*normal;
  vBasis=vec3(modelViewMatrix[0].z,modelViewMatrix[1].z,modelViewMatrix[2].z);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`

const casing=`
uniform vec3 dye;
uniform float polish,rough,grain;
varying vec3 vPart,vNormalEye;
#ifdef HIDE
uniform sampler2D pores,leather;
uniform float ready;
#endif
float hash(vec2 p){
  vec3 a=fract(p.xyx*vec3(.1031,.11369,.13787));
  a+=dot(a,a.yzx+19.19);
  return fract((a.x+a.y)*a.z);
}
void main(){
  vec3 n=normalize(vNormalEye);
  vec2 p=vPart.xy+vPart.z*vec2(.47,.73);
  vec3 tint=dye;
  float pixel=length(fwidth(p));
  float micro=hash(floor(p*5.))-.5;
  float hairline=hash(vec2(floor(p.x*.052+p.y*.7),floor(p.y*7.)))-.5;
  float patina=.48*sin(p.x*.27+p.y*.41)+.52*sin(p.x*.74-p.y*.21);
  float g=grain*min(1.,.27/max(pixel,.001));
  tint*=1.+g*(.38*micro+.32*hairline)+patina*.022;
  n=normalize(n+vec3(micro*.028,hairline*.034,0.)*g);
  #ifdef HIDE
    vec3 stock=vPart;
    #ifdef WRAP
      stock=vec3(vPart.x,vPart.z,-vPart.y);
      float seat=1.-smoothstep(33.,45.,length(stock.xy+vec2(8.,-.1)));
      float grip=smoothstep(36.,45.,stock.x);
      if(stock.z<0.)tint*=1.-.7*seat-.57*grip;
    #endif
    vec2 uv=(stock.xy+stock.z*vec2(.94,.08))*.014;
    vec3 detail=texture2D(pores,uv).rgb*2.-1.;
    float hide=dot(texture2D(leather,uv).rgb,vec3(.50,.35,.15));
    vec3 dx=dFdx(vPart),dy=dFdy(vPart);
    vec2 ta=dFdx(uv),tb=dFdy(uv);
    vec2 slope=vec2(dot(detail.xy,ta),dot(detail.xy,tb));
    n=normalize(n+vec3(slope/(max(vec2(.00001),vec2(length(dx),length(dy)))*.014),0.)*1.37*ready);
    tint*=mix(1.,.07+hide*2.95,ready);
    tint*=.60+.40*smoothstep(0.,5.,30.65-abs(stock.y));
  #endif
  vec3 r=reflect(vec3(0.,0.,-1.),n);
  float h=clamp(.5+.5*n.y,0.,1.);
  float key=max(0.,dot(n,normalize(vec3(-.61,.89,.68))));
  float fill=max(0.,dot(n,normalize(vec3(.72,.15,.48))));
  vec3 diffuse=mix(vec3(.16,.113,.082),vec3(.43,.49,.55),h)
    +key*vec3(1.13,.94,.72)+fill*vec3(.29,.36,.43);
  float breadth=.045+rough*.32;
  float ridge=exp(-pow(abs(r.y-.42-r.x*.12)/breadth,2.));
  float window=exp(-pow(abs(r.x+.48+.08*r.y)/(breadth*.72),2.))*smoothstep(-.57,.32,r.y);
  float shelf=exp(-pow(abs(r.y+.58)/(.05+breadth*.52),2.));
  float rim=pow(1.-max(0.,n.z),3.);
  float band=.5+.5*cos(vPart.x*.055+vPart.y*.021-r.x*3.);
  vec3 env=vec3(.09,.105,.14)*(.55+band*.86)+vec3(.51,.45,.36)*smoothstep(.02,.52,r.y)
    +vec3(1.82,1.52,1.14)*ridge*(.32+.68*band)
    +vec3(2.9,3.26,3.6)*window+vec3(.90,.48,.21)*shelf;
  float highlight=pow(max(dot(r,normalize(vec3(-.65,.84,.25))),0.),32./rough);
  env+=vec3(3.,2.5,2.)*highlight;
  vec3 surface=tint*diffuse*(1.-polish*.50);
  surface+=env*(mix(vec3(.033),tint,polish)+rim*.24)*(1.-rough*.56);
  surface+=rim*vec3(.082,.059,.038);
  gl_FragColor=vec4(surface,1.);
  #include <colorspace_fragment>
}`

export function cameraFinishes(refresh){
  function coat(color,polish,rough,grain=1){
    return new T.ShaderMaterial({vertexShader,fragmentShader:casing,uniforms:{
      dye:{value:new T.Color(color)},polish:{value:polish},rough:{value:rough},grain:{value:grain}
    }})
  }
  const hide=coat(0x453125,.01,.85,.25)
  hide.defines={HIDE:1}
  const loader=new T.TextureLoader()
  let count=0
  function layer(kind){
    const texture=loader.load('/art/garden/brown_leather-'+kind+'.webp',()=>{
      if(++count===2){hide.uniforms.ready.value=1;refresh()}
    })
    texture.wrapS=texture.wrapT=T.RepeatWrapping
    texture.anisotropy=4
    return {value:texture}
  }
  Object.assign(hide.uniforms,{pores:layer('normal'),leather:layer('base'),ready:{value:0}})
  const wrap=new T.ShaderMaterial({vertexShader,fragmentShader:casing,uniforms:hide.uniforms,defines:{HIDE:1,WRAP:1}})
  return {
    hide,wrap,nickel:coat(0xc1af94,.76,.38,.55),steel:coat(0xb7bcbf,.83,.27,.52),
    brass:coat(0xe6ae67,.8,.26),bronze:coat(0x90623a,.69,.43),
    blue:coat(0x303640,.67,.42),black:coat(0x171a1e,.56,.38),
    rubber:coat(0x0e1014,0,.97,.28),red:coat(0xab2216,.17,.24,.15),
    lacquer:coat(0x212626,.14,.29,.38)
  }
}

// A double-coated optical surface. The curvature comes from the mesh;
// the front and rear reflections drift in opposite directions as it turns.
export function coatedGlass(radius,flat=false){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,vertexShader,
    uniforms:{extent:{value:radius},pane:{value:flat?1:0}},
    fragmentShader:`
    uniform float extent,pane;
    varying vec3 vPart,vNormalEye,vBasis;
    float lobe(vec2 d,vec2 k){vec2 q=d/k;return exp(-dot(q,q));}
    void main(){
      vec2 uv=vPart.xy/extent;
      vec3 n=normalize(vNormalEye);
      vec3 ray=reflect(vec3(0.,0.,-1.),n);
      vec2 view=vBasis.xy;
      vec2 q=uv+vec2(view.x,-view.y)*.87;
      q=mat2(.87,.49,-.49,.87)*q;
      float d=length(uv);
      float edge=smoothstep(.48,1.,d);
      float coating=1.-smoothstep(.025,.33,abs(length(uv+view*.4)-.74));
      float frost=pow(1.-clamp(n.z,0.,1.),2.);
      vec3 glass=mix(vec3(.009,.033,.062),vec3(.034,.21,.23),coating);
      glass=mix(glass,vec3(.028,.015,.065),edge*.88);
      vec2 ghost=uv-view*.71;
      float warm=lobe(ghost-vec2(.26,-.67),vec2(.48,.105));
      float glow=lobe(q-vec2(-.17,.55),vec2(.51,.24));
      vec2 card=q+vec2(.14,.02);
      card.y+=.33*card.x*card.x;
      float reflection=glow*(.18+.82*smoothstep(.44,.52,card.y))*(1.-.75*lobe(card-vec2(.06,.6),vec2(.025,.32)));
      float arc=lobe(vec2(length(uv+view*.36)-.87,uv.x-.22),vec2(.019,.39));
      float bounce=lobe(ghost-vec2(.3,-.31),vec2(.056,.047));
      float key=lobe(ray.xy-vec2(-.27,.36),vec2(.19,.085));
      float glint=lobe(q-vec2(-.29,.42),vec2(.078,.083));
      vec3 light=vec3(.25,.6,.83)*(.15*glow+1.08*reflection)
        +vec3(1.,.52,.19)*warm*.28+vec3(.68,.91,1.)*glint
        +(vec3(.03,.22,.25)*arc+vec3(.43,.18,.61)*bounce)*(1.-pane)
        +vec3(.63,.88,.98)*key*(1.-pane)*.52;
      float alpha=clamp(.17+edge*.48+coating*.13+length(light)*.62+frost,.0,.94);
      gl_FragColor=vec4(glass+light+frost*.29,alpha);
      #include <colorspace_fragment>
    }`
  })
}
