import * as T from '/three/three.module.js'
import {noise} from './garden-craft.js'
import {depth,vertical} from './estate-craft.js'

// Distances are unprojected. The same pressure front passes through the
// needles, then the verge, with a shorter ripple riding on the main gust.
export const windField=`
  uniform float windTime;
  uniform float wet;
  float gustAt(vec2 p){
    float a=dot(p,vec2(.0061,.0019))-windTime*1.89;
    float b=dot(p,vec2(.0032,-.0035))-windTime*.87;
    return (.64+.36*wet)*(.46+.41*sin(a+.67*sin(b))+.28*sin(b));
  }
`

function streams(sample){
  const rand=noise(2101),streaks=[],impacts=[]
  for(let i=0;i<14700;i++){
    const x=rand()*4690-1640,z=rand()*4130-890,phase=rand(),rate=.71+rand()*.58
    // Fixed landing positions. Camera movement can only wrap a full tile,
    // never drag a streak across the ground.
    streaks.push(x,z,phase,rate)
    if(x<50||x>1510||z*depth<225||z*depth>797||x<565&&z*depth<458)continue
    const {path,pool}=sample(x,z)
    if(path>.44&&pool>.17)impacts.push(x,z,phase,rate)
  }
  return {streaks,impacts}
}

function field(root,name,points,uniforms,vertex,fragment){
  const geo=new T.InstancedBufferGeometry()
  const quad=new T.PlaneGeometry(2,2)
  geo.setAttribute('position',quad.attributes.position)
  geo.setIndex(quad.index)
  geo.setAttribute('rainSeed',new T.InstancedBufferAttribute(new Float32Array(points),4))
  geo.instanceCount=points.length/4
  const mat=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:windField+`
      attribute vec4 rainSeed;
      uniform vec2 focus;
      uniform float cutaway;
      varying vec2 q;
      varying float opacity;
      void main(){
        float phase=fract(windTime*rainSeed.w+rainSeed.z);
        vec2 anchor=rainSeed.xy;
        q=position.xy;
        ${vertex}
        gl_Position=projectionMatrix*modelViewMatrix*vec4(pt,1.);
      }`,
    fragmentShader:`varying vec2 q;varying float opacity;
      void main(){
        ${fragment}
        gl_FragColor=vec4(.61,.75,.82,opacity*alpha);
        #include <colorspace_fragment>
      }`})
  mat.forceSinglePass=true
  const mesh=new T.Mesh(geo,mat)
  mesh.name=name
  mesh.frustumCulled=false
  root.add(mesh)
  return mesh
}

export function rainfall(yard,uniforms,sample){
  const {streaks,impacts}=streams(sample)
  const focus={value:new T.Vector2()},cutaway={value:0}
  const shared={...uniforms,focus,cutaway}
  const streak=field(yard,'Slanting rain',streaks,shared,`
    vec2 span=vec2(4690.,4130.);
    anchor+=span*round((focus-anchor)/span);
    float h=(1.-phase)*830.;
    float speed=rainSeed.w;
    float lengthY=12.+(speed-.71)*39.;
    float height=h+(1.-q.y)*.5*lengthY;
    float gust=gustAt(anchor);
    float drift=(.057+.135*gust+.019*sin(rainSeed.z*47.))/speed;
    vec2 floorPos=anchor-h*vec2(drift,.032*gust);
    float py=floorPos.y*${depth}-h*${vertical};
    float yy=anchor.y*${depth};
    bool interior=cutaway>.5&&floorPos.x> -1090.&&floorPos.x<594.&&py<515.&&py> -551.;
    bool roof=anchor.x> -985.&&anchor.x<542.&&yy<475.-.16*(anchor.x+860.)&&yy> -275.;
    bool barn=anchor.x>1090.&&anchor.x<1550.&&yy>0.&&yy<462.;
    float w=.62+.51*(speed-.7);
    vec3 pt=vec3(anchor.x-height*drift+q.x*w,height,anchor.y-height*.032*gust);
    opacity=(interior||roof||barn)?0.:wet*(.24+.32*(speed-.71))*smoothstep(0.,.05,phase);
  `,`
    float alpha=(1.-abs(q.x))*(.5+q.y*.5);
  `)
  const rings=field(yard,'Rain impacts',impacts,shared,`
    float life=phase/rainSeed.w;
    float age=min(1.,life/(.21+rainSeed.w*.12));
    float size=2.+age*(7.+rainSeed.w*4.);
    vec3 pt=vec3(anchor.x+q.x*size,.67,anchor.y-q.y*size);
    opacity=wet*(1.-age)*.55;
  `,`
    float d=length(q);
    float ring=1.-smoothstep(.025,.17,abs(d-.8));
    float alpha=ring*(.69+.29*sin(q.x*7.+q.y*3.));
  `)
  return (x,y,inside)=>{
    focus.value.set(x,y/depth+720)
    cutaway.value=inside?1:0
    streak.visible=rings.visible=uniforms.wet.value>.01
  }
}
