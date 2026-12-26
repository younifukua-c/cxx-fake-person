import {sedges} from './estate-sedge.js'
import {forestTrail,trackSurface} from './estate-trail.js'
import {meadowPoint,meadow} from './estate-soil.js'
import {valleyOffset} from '../core/valley-space.js'
import {pineStand} from './estate-grove.js'
import * as T from '/three/three.module.js'
import {group,depth,v} from './estate-craft.js'
import {footbridge} from './estate-bridge.js'
import {noise} from './garden-craft.js'
import {loadSet,surface} from './estate-surfaces.js'

const {sin,cos,PI}=Math
const away=x=>T.MathUtils.smoothstep(Math.abs(x-2690),260,780)
const bend=x=>859+29*sin((x-2000)/270)+9*cos(x*.012)-away(x)*(94+77*cos((x-1890)*.006))
const width=x=>89+8*sin(x*.021)+4*cos(x*.034)+away(x)*(11+21*sin(x*.009))
const bed=(x,y)=>{
  const reach=T.MathUtils.smoothstep(x,1680,1940)
  const d=width(x)*Math.sqrt(reach)-Math.abs(y-bend(x))
  if(x<1680)return -3
  const bank=-3+T.MathUtils.smoothstep(d,-68,-5)*7-T.MathUtils.smoothstep(d,-5,26)*37
  // Leave a deep pocket between the two arms of the landing. Its edge
  // falls under the solid planks, never beneath the standing position.
  const pocket=(1-T.MathUtils.smoothstep(Math.abs(x-2508),35,65))*
    T.MathUtils.smoothstep(y,914,938)*(1-T.MathUtils.smoothstep(y,981,995))
  const run=(1-T.MathUtils.smoothstep(Math.abs(x-2852),58,105))*
    T.MathUtils.smoothstep(y,871,905)*(1-T.MathUtils.smoothstep(y,936,949))
  return T.MathUtils.lerp(bank,-44,pocket)-run*13
}

// Keep a continuous bank profile, including shared normals at the seam.
function splitShingle(floor){
  const gravel=new T.BufferGeometry(),soil=[],stones=[]
  const p=floor.attributes.position,idx=floor.index.array
  for(let i=0;i<idx.length;i+=3){
    const a=idx[i],b=idx[i+1],c=idx[i+2]
    const x=(p.getX(a)+p.getX(b)+p.getX(c))/3
    const y=(p.getZ(a)+p.getZ(b)+p.getZ(c))*depth/3
    const shore=width(x)+6+3*sin(x*.023)+2*cos(x*.073)
    const target=x>1700&&x<4960&&Math.abs(y-bend(x))<shore?stones:soil
    target.push(a,b,c)
  }
  for(const [key,attr] of Object.entries(floor.attributes))gravel.setAttribute(key,attr)
  const blend=new Float32Array(p.count)
  for(const i of soil)blend[i]=1
  gravel.setAttribute('silt',new T.BufferAttribute(blend,1))
  gravel.setIndex(stones)
  floor.setIndex(soil)
  return gravel
}

// Shared border vertices sample the same soil as the bank on both sides.
function blendShore(stones,bank){
  stones.onBeforeCompile=shader=>{
    shader.uniforms.bankMap={value:bank.map}
    shader.uniforms.bankColor={value:bank.color}
    shader.uniforms.bankNormal={value:bank.normalMap}
    shader.vertexShader='attribute float silt; varying float bankMix;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      bankMix=silt;
    `)
    shader.fragmentShader=`
      uniform sampler2D bankMap,bankNormal;
      uniform vec3 bankColor;
      varying float bankMix;
    `+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec3 dirt=texture2D(bankMap,vMapUv).rgb;
      float edge=smoothstep(.03,.94,bankMix+(dirt.r-diffuseColor.r)*1.65*bankMix*(1.-bankMix));
      diffuseColor.rgb=mix(diffuseColor.rgb,dirt*bankColor,edge);
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec3 grain=texture2D(bankNormal,vNormalMapUv).xyz*2.-1.;
      grain.xy*=1.1;
      normal=normalize(mix(normal,normalize(tbn*grain),edge));
    `)
  }
}

function riverStones(a,parent){
  const random=noise(912),cobble=new T.SphereGeometry(1,7,4)
  const tints=[0x72695c,0x606869,0x887667,0x685d54,0x4e5256,0xa49683]
  for(let i=0;i<670;i++){
    const x=1820+random()*2930
    const y=bend(x)+(i%2?1:-1)*(width(x)+15-random()**2*84)
    if((x>2390&&x<2920&&y>846)||Math.abs(x-3100)<110)continue
    const r=2.6+8.7*random()**2
    a.piece(parent,cobble,'stone',tints[i%6],x,bed(x,y)-r*.1,y/depth,r,r*(.29+.3*random()),r*.71,.3*random(),random()*PI)
  }
}

// The two sets of waves cross. Their shared slope breaks up the lamp
// reflections while the reflected horizon responds to the view direction.
function sheen(material){
  material.userData.wake=new T.Vector4(0,0,0,0)
  material.onBeforeCompile=shader=>{
    shader.uniforms.wake={value:material.userData.wake}
    shader.vertexShader='attribute vec2 channel; varying vec2 section, streamXZ;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      streamXZ=position.xz;
      section=channel;
    `)
    shader.fragmentShader='uniform vec4 wake; varying vec2 section, streamXZ;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 q=vNormalMapUv;
      vec2 current=texture2D(normalMap,q*.41).xy-.5;
      vec2 drift=texture2D(normalMap,q.yx*vec2(.73,.84)).xy-.5;
      vec2 slope=texture2D(normalMap,q+current*.08).xy-.5+drift*.38+current*.62;
      vec2 waterPoint=streamXZ+vec2(153.,182.)*slope;
      vec2 lamp=(waterPoint-vec2(2448.,${989/depth-123}))/vec2(30.,103.);
      vec2 west=(waterPoint-vec2(3014.,${855/depth-185}))/vec2(26.,112.);
      vec2 east=(waterPoint-vec2(3186.,${855/depth+205}))/vec2(26.,112.);
      float gold=exp(-dot(lamp,lamp))+exp(-dot(west,west))+exp(-dot(east,east));
      float bridge=smoothstep(64.,133.,abs(waterPoint.x-3100.));
      float deep=smoothstep(0.,.94,section.x);
      float canopy=.18*sin(waterPoint.x*.051)+.15*sin(waterPoint.x*.026)+.11*cos(waterPoint.x*.124);
      float sky=bridge*smoothstep(-.78,.26,section.y+canopy+.57*slope.y);
      float crest=slope.y+.28*slope.x;
      float shimmer=smoothstep(.075,.26,crest);
      float glare=smoothstep(.155,.38,crest+.04*current.x);
      float fresnel=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
      vec3 tint=mix(vec3(.054,.092,.063),vec3(.010,.046,.044),deep);
      vec3 shade=tint*(.67+.45*sky)+vec3(.061,.11,.14)*sky*(.21+fresnel);
      outgoingLight=shade+.23*outgoingLight;
      outgoingLight+=sky*(shimmer*vec3(.095,.14,.18)+glare*vec3(.36,.47,.51));
      outgoingLight+=vec3(1.,.50,.105)*gold*(.2+1.3*shimmer+3.4*glare);
      // The bow displaces a thin V of reflected sky. Its two lobes trail
      // back along the swim direction and fade out over one body length.
      vec2 delta=streamXZ-wake.xy;
      float along=24.-dot(delta,wake.zw);
      float beam=abs(dot(delta,vec2(-wake.w,wake.z)))+2.6*crest;
      float bow=smoothstep(0.,14.,along)*(1.-smoothstep(22.,72.,along));
      float lip=beam-sqrt(max(0.,along))*2.8;
      float wakeLight=bow*exp(-.27*lip*lip)*(.22+.78*shimmer);
      // Glints travel up the flanks. The darker trough immediately behind
      // each broken crest helps the eye read motion between rain streaks.
      float trough=bow*exp(-.089*(lip+3.)*(lip+3.));
      outgoingLight=outgoingLight*(1.-.31*trough)+vec3(.54,.72,.76)*wakeLight;
      diffuseColor.a=clamp(.13+.34*deep+.10*sky+.42*shimmer+.18*gold+.24*wakeLight,.1,.89);
      #include <opaque_fragment>
    `)
  }
}

// The bed actually drops below the water. Ripple highlights move relative
// to exposed stones while silt, the shallows and the banks remain fixed.
function stream(a,parent){
  const floor=new T.PlaneGeometry(3420,2840/depth,205,232).rotateX(-PI/2)
  floor.translate(3360,0,850/depth)
  const {position,uv}=floor.attributes,colors=[]
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),z=position.getZ(i),y=z*depth
    const h=bed(x,y)
    const gravel=sin(x*.071+z*.03)*cos(z*.082)*1.6
    const landing=Math.abs(x-2508)<84&&y>922&&y<1017
    position.setY(i,x<1720?-4:landing?Math.min(h+gravel,1.7):h+gravel)
    meadowPoint(valleyOffset+x,z,uv,i,colors)
  }
  floor.computeVertexNormals()
  const gravel=splitShingle(floor)
  floor.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const bank=new T.Mesh(floor,meadow())
  const shingle=new T.Mesh(gravel,surface('pebbles',{normal:1.18,tint:0x9ba69c,rough:.61}))
  blendShore(shingle.material,bank.material)
  shingle.name='River gravel'
  shingle.receiveShadow=true
  bank.receiveShadow=true
  parent.add(bank,shingle)
  riverStones(a,parent)
  const water=new T.PlaneGeometry(1,1,257,27).rotateX(-PI/2)
  const p=water.attributes.position
  const swell=new Float32Array(p.count)
  const channel=new T.BufferAttribute(new Float32Array(p.count*2),2)
  water.setAttribute('channel',channel)
  for(let i=0;i<p.count;i++){
    const u=water.attributes.uv.getX(i),s=1-2*water.attributes.uv.getY(i)
    const x=1680+u*3280
    const y=bend(x)+s*(width(x)+7)*Math.sqrt(Math.min(1,u*18))
    p.setXYZ(i,x,-1,y/depth)
    channel.setXY(i,(-1-bed(x,y))/36,s)
    water.attributes.uv.setXY(i,x/412,y/38)
    swell[i]=.07*x+.043*y
  }
  const liquid=new T.MeshStandardMaterial({color:0x315950,roughness:.33,metalness:.07,
    transparent:true,opacity:.53,depthWrite:false,normalMap:a.surfaces.earth.normalMap.clone(),
    normalScale:new T.Vector2(.18,.23)})
  liquid.normalMap.needsUpdate=true
  a.surfaces.stream=liquid
  sheen(liquid)
  water.computeVertexNormals()
  water.computeBoundingSphere()
  const river=new T.Mesh(water,liquid)
  river.receiveShadow=true
  river.name='River'
  parent.add(river)
  let last=-1
  return t=>{
    if(t-last<.043&&t>=last)return
    last=t
    liquid.normalMap.offset.set(-t*.084,t*.027)
    for(let i=0;i<p.count;i++)p.setY(i,-1+.74*sin(swell[i]-t*1.88)+.51*cos(p.getZ(i)*.21+t*2.15))
    p.needsUpdate=true
    water.computeVertexNormals()
  }
}

function banks(a,p){
  const tuft=sedges(a),cluster=noise(1834)
  for(let i=0;i<156;i++){
    const side=i%2?1:-1
    const center=1770+cluster()*2800
    if(Math.abs(center-3100)<145||side>0&&center>2380&&center<2960)continue
    const verge=cluster()*74
    for(let j=0;j<11;j++){
      const x=center+cluster()*109-55
      const y=bend(x)+side*(width(x)+verge+cluster()*48)
      if(side>0&&y>980||side<0&&y<698&&x>2800)continue
      tuft(p,x,y,bed(x,y),15+cluster()**2*58,.72+cluster()*.39)
    }
  }
  for(let i=0;i<81;i++){
    const x=1730+cluster()*2730,y=1390+cluster()*152+68*cos(x*.004)
    for(let k=0;k<8;k++)tuft(p,x+cluster()*108,y+cluster()*37,-3,17+cluster()*49)
  }
  const rng=noise(173)
  const spots=[]
  // Upstream the channel narrows to a spring in the moss-covered boulders.
  for(let i=0;i<23;i++){
    const x=1710+rng()*147
    const y=bend(x)+(rng()-.5)*136
    spots.push([x,y,45+rng()*59])
  }
  pineStand(a,p,[[1722,bend(1722)+85,280],[1856,bend(1856)-58,341],[1788,bend(1788)-21,217]])
  for(let i=0;i<117;i++){
    const x=1810+rng()*2850,s=i%2?1:-1
    if(Math.abs(x-3100)<130||s===1&&x>2390&&x<2910)continue
    const y=bend(x)+s*(width(x)+rng()*50-27)
    spots.push([x,y,rng()*34+14])
  }
  loadSet('rocks',set=>{
    const r=noise(8113)
    for(const [x,y,w] of spots){
      const n=w*.8
      a.piece(p,set[Math.floor(r()*set.length)],'rocks',0xe6e6d6,x,-7,y/depth,n*1.64,n*1.26,n*1.55,0,r()*6)
    }
    a.flush()
  })
  loadSet('grass',set=>{
    const r=noise(7113)
    for(const [x,y] of spots){
      for(let i=0;i<3;i++){
        const n=r()*174+113
        a.piece(p,set[i],'grass',i?0xb4c589:0xe1b45e,x+r()*64-32,-6,y/depth,n,n,n,0,r()*6)
      }
    }
    a.flush()
  })
}

function footpath(a,p,points,w){
  const curve=new T.CatmullRomCurve3(points.map(([x,y])=>v(x,0,y/depth)))
  const steps=Math.max(32,Math.ceil(curve.getLength()/15))
  const g=new T.PlaneGeometry(1,1,16,steps).rotateX(-PI/2)
  const {position,uv}=g.attributes
  const wear=[]
  for(let j=0;j<=steps;j++){
    const at=curve.getPoint(j/steps),along=curve.getTangent(j/steps)
    for(let i=0;i<=16;i++){
      const id=j*17+i,u=i/8-1,r=(w+5*sin(j*.64)+3*cos(j*1.21))*u
      const x=at.x+along.z*r,z=at.z-along.x*r
      wear.push(u,curve.getLength()*j/steps)
      const top=-.54+.26*cos(i*1.56)+.28*sin(j*.32)
      position.setXYZ(id,x,top,z)
      uv.setXY(id,x/256,z/256)
    }
  }
  g.computeVertexNormals()
  g.setAttribute('wheel',new T.Float32BufferAttribute(wear,2))
  const path=new T.Mesh(g,a.surfaces.trail)
  path.receiveShadow=true
  path.renderOrder=-1
  p.add(path)
}
export function valley(a,yard,estate){
  const river=group(yard)
  river.name='Mill creek'
  const flow=stream(a,river)
  footbridge(a,river)
  banks(a,river)
  a.surfaces.trail=trackSurface()
  const rng=noise(32005)
  const margin=[]
  for(let i=0;i<212;i++){
    const x=1720+rng()*2720
    const y=1390+rng()*325+74*sin(x*.005)
    if(x>1910&&x<2450&&y<1390)continue
    margin.push([x,y,rng()])
  }
  loadSet('grass',set=>{
    for(const [x,y,r] of margin){
      const size=84+140*r
      a.piece(river,set[Math.floor(r*set.length)],'grass',r<.44?0xc2a469:0x98ab70,
        x,-4,y/depth,size,size,size,0,r*6.28)
    }
    a.flush()
  })
  footpath(a,estate,[[224,587],[-115,597],[-369,632],[-430,768],[-415,940]],71)
  footpath(a,estate,[...forestTrail(a,estate),[valleyOffset+1919,1082]],139)
  footpath(a,river,[[1748,1054],[1919,1082],[2274,1092],[2492,1060],[2830,1069],[3100,994]],106)
  footpath(a,river,[[1860,1068],[2010,1160],[2110,1258],[2332,1320]],72)
  footpath(a,river,[[3096,739],[3110,701],[3247,679],[3633,702]],67)
  for(let i=0;i<5;i++){
    const trees=[]
    for(let k=0;k<40;k++){
      const x=1730+i*610+rng()*629,y=1590+143*cos(x*.0036)+rng()*465
      const h=125+rng()*Math.min(303,(y-1320)*.89)
      trees.push([x,y,h])
    }
    pineStand(a,river,trees)
  }
  return flow
}
