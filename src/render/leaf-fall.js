// Each blade has a permanent abscission threshold. Keep just eight seconds
// of weather, shared by every tree, to recover age and drift at detachment.
// The game clock supplies the cumulative loss, not the number of drawn frames.
const slots=17
const spacing=.5
export function leafHistory(){
  const data=new Float32Array(slots*4)
  const uniforms={
    leafHistory:{value:data},leafLoss:{value:0},leafYellow:{value:0},leafCycle:{value:0}
  }
  let last,clock,edge
  function advance(time,weather,wind){
    const {loss=0,yellow=0,cycle=0,clock:now=0}=weather??{}
    const dt=time-last
    // A load, time skip or spring growth must never replay yesterday's fall.
    if(last==null||dt<0||dt>1||now<clock||now-clock>32||cycle!==uniforms.leafCycle.value||
       loss<uniforms.leafLoss.value){
      data.fill(0)
      for(let k=0;k<slots;k++)data[k*4]=loss
      edge=time
    }else{
      if(time-edge>=spacing){
        data.copyWithin(0,4)
        edge=time
      }
      // Distances are relative to now to avoid float drift in long games.
      for(let i=0;i<data.length;i+=4){
        data[i+1]+=dt
        data[i+2]+=wind.x*dt
        data[i+3]+=wind.y*dt
      }
      const tip=data.length-4
      data[tip]=loss
      data[tip+1]=data[tip+2]=data[tip+3]=0
    }
    last=time
    clock=now
    uniforms.leafLoss.value=loss
    uniforms.leafCycle.value=cycle
    uniforms.leafYellow.value=yellow
  }
  return {advance,uniforms}
}

// These are also installed on the custom depth material. Collapse only
// a blade whose own flight is over. Its shadow must leave the crown too.
export const leafField=`
  uniform vec4 leafHistory[${slots}];
  uniform float leafLoss,leafCycle,leafYellow;
  varying vec2 autumnTone;
  float rankOf(vec3 anchor){
    vec3 q=fract(floor(anchor*4.+.5)*vec3(.1031,.11369,.13787)+leafCycle);
    q+=dot(q,q.yzx+19.19);
    return .000001+.999998*fract((q.x+q.y)*q.z);
  }
  vec3 releaseAt(float rank){
    // Four comparisons locate the two samples bracketing this blade.
    int lo=0;
    for(int j=8;j>0;j/=2){
      if(leafHistory[lo+j].x<rank)lo+=j;
    }
    vec4 a=leafHistory[lo],b=leafHistory[lo+1];
    return mix(a.yzw,b.yzw,clamp((rank-a.x)/max(1.e-8,b.x-a.x),0.,1.));
  }
  vec2 spinLeaf(vec2 point,float angle){
    float c=cos(angle),s=sin(angle);
    return mat2(c,s,-s,c)*point;
  }
  vec3 shedBlade(vec3 pivot,vec3 delta,vec3 flex,float ground,float rank){
    if(rank<=leafHistory[0].x)return pivot;
    vec3 flight=releaseAt(rank);
    float height=max(0.,pivot.y-ground);
    float age=flight.x;
    float speed=119.+74.*fract(97.74*rank);
    float duration=min(6.1,height/speed+.19);
    if(age>duration+1.32)return pivot;
    float s=min(age,duration);
    float down=clamp((s-.19*(1.-exp(-5.26*s)))/max(.001,duration-.19),0.,1.);
    float airborne=1.-smoothstep(.88,1.,down);
    float phase=rank*37.9;
    float sweep=s*(3.5+fract(rank*13.7)*2.7);
    // The stalk lets go first. Carry the initial branch motion into
    // the first flutter, then settle onto the soil and blend into litter.
    vec3 q=delta+flex*(1.-smoothstep(0.,.43,s));
    q.yz=spinLeaf(q.yz,.81*sin(sweep)+s*(rank-.5)*5.);
    q.xz=spinLeaf(q.xz,s*(2.4+cos(phase))+.43*sin(sweep));
    q.y*=.055+.945*airborne;
    q*=1.-smoothstep(duration+.73,duration+1.32,age);
    vec3 site=pivot;
    site.y-=down*height;
    site.xz+=flight.yz*(78.+42.*rank)*smoothstep(0.,.37,s)*s/max(age,.0001);
    site.xz+=spinLeaf(vec2(16.*sin(sweep),9.*(1.-cos(sweep))),phase)*smoothstep(0.,.35,s);
    return site+q;
  }
`

export function seasonalColor(shader){
  shader.fragmentShader='varying vec2 autumnTone;\n'+shader.fragmentShader.replace(
    '#include <color_fragment>',`
    #include <color_fragment>
    // Preserve the photographed veins and blemishes as chlorophyll fades.
    float pigment=dot(diffuseColor.rgb,vec3(.3,.61,.09));
    vec3 ochre=mix(vec3(2.39,1.32,.18),vec3(1.81,.54,.096),autumnTone.y);
    diffuseColor.rgb=mix(diffuseColor.rgb,pigment*ochre,autumnTone.x);
  `)
}
