import * as T from '/three/three.module.js'
import {rainColumns,surface} from './rain-columns.js'
import {rainReceivers} from './rain-receivers.js'
import {mobileRain} from './rain-contact.js'
import {rainHeight,rainStrikes} from './rain-strikes.js'
import {depth,vertical} from './estate-craft.js'
export {rainResponse} from './rain-strikes.js'

// Legacy saves carry a flag. Reserve the upper range for squalls.
export const rainStrength=rain=>rain===true?.4:Number.isFinite(rain)?T.MathUtils.clamp(rain,0,1):0
export function rainProfile(amount){
  const wet=rainStrength(amount),storm=T.MathUtils.smoothstep(wet,.72,1)
  return {storm,density:(.13+.61*wet+.26*storm)*T.MathUtils.smoothstep(wet,0,.1),
    width:.17+.16*wet+.35*storm,length:3+6*wet+13*storm,alpha:.08+.16*wet+.14*storm}
}

// Broad gusts advect in the chosen direction over the walking plane.
// A shower alone exerts no horizontal pressure.
export const windField=`
  uniform float windTime;
  uniform float wet;
  uniform vec2 windVector;
  vec2 rainHeading(){
    return windVector/max(.0001,length(windVector));
  }
  float gustAt(vec2 p){
    float force=length(windVector);
    if(force<.0001)return 0.;
    vec2 axis=windVector/force;
    float along=dot(p,axis),across=dot(p,vec2(-axis.y,axis.x));
    float crest=sin(.0051*along-1.37*windTime+.48*sin(.0026*across-.27*windTime));
    float swell=sin(.0022*along-.61*windTime+.0017*across);
    return force*(.68+.37*smoothstep(-.65,.86,crest)+.21*swell);
  }
`

function field(root,name,columns,uniforms,vertex,fragment,color='.61,.75,.82'){
  const geo=new T.InstancedBufferGeometry()
  const quad=new T.PlaneGeometry(2,2)
  geo.setAttribute('position',quad.attributes.position)
  geo.setIndex(quad.index)
  geo.setAttribute('rainSeed',columns.rays)
  geo.setAttribute('targetHit',columns.landings)
  geo.instanceCount=columns.rays.count
  const mat=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:windField+`
      attribute vec4 rainSeed;
      attribute vec2 targetHit;
      uniform vec4 shower;
      uniform float cutaway;
      varying vec2 q;
      varying float opacity;
      void main(){
        float top=targetHit.x;
        float kind=targetHit.y;
        float phase=fract(windTime*rainSeed.w+rainSeed.z+top/${rainHeight}.);
        vec2 anchor=rainSeed.xy;
        q=position.xy;
        opacity=0.;
        gl_Position=vec4(2.,2.,2.,1.);
        if(cutaway>.5&&kind==${surface.house}.)return;
        ${vertex}
        gl_Position=projectionMatrix*modelViewMatrix*vec4(pt,1.);
      }`,
    fragmentShader:`varying vec2 q;varying float opacity;
      void main(){
        ${fragment}
        gl_FragColor=vec4(${color},opacity*alpha);
        #include <colorspace_fragment>
      }`})
  mat.forceSinglePass=true
  const mesh=new T.Mesh(geo,mat)
  mesh.name=name
  mesh.frustumCulled=false
  root.add(mesh)
  return mesh
}

export function rainfall(yard,uniforms,sample,a){
  // Keep a vertical contact tangent. A gust bends the free section of the
  // stream, never dragging the final splash off the receiver or the hem.
  const columns=rainColumns(sample,0),dynamic=mobileRain(columns,yard.position)
  const cache=a&&rainReceivers(a,yard,0),empty=[]
  const strikes=rainStrikes(columns)
  uniforms.windVector??={value:new T.Vector2()}
  uniforms.recentRain={value:strikes.texture}
  uniforms.rainLoad={value:strikes.pressure}
  uniforms.recentShower=strikes.recent
  const cutaway={value:0},shower={value:new T.Vector4()}
  const shared={...uniforms,cutaway,shower}
  const streak=field(yard,'Slanting rain',columns,shared,`
    float speed=rainSeed.w;
    float lengthY=shower.y*(.69+1.12*(speed-.71));
    float h=(1.-phase)*${rainHeight}.+(1.-q.y)*.5*lengthY;
    float gust=gustAt(anchor);
    // At the strike the tangent is the same as the geometry ray. Higher
    // up the gust pushes the tail further across the scene.
    float sweep=h*smoothstep(0.,260.,h)/speed;
    vec2 land=anchor-rainHeading()*(sweep*.17*gust);
    float py=land.y*${depth}-(h+top)*${vertical};
    bool interior=cutaway>.5&&land.x> -1090.&&land.x<594.&&py<515.&&py> -551.;
    float w=shower.x*(.23+.25*fract(rainSeed.z*23.7)+.07*speed);
    vec3 pt=vec3(land.x+q.x*w,h+top,land.y);
    opacity=interior?0.:shower.z*(.9+.45*(speed-.71))*smoothstep(0.,.05,phase);
  `,`
    float tail=smoothstep(-1.,.69,q.y)*(1.-smoothstep(.67,1.,q.y));
    float alpha=(1.-smoothstep(.03,.97,abs(q.x)))*tail;
  `)
  const rings=field(yard,'Rain impacts',columns,shared,`
    if(kind!=${surface.pool}.)return;
    float age=phase/rainSeed.w/(.21+rainSeed.w*.12);
    if(age>=1.)return;
    float size=1.4+age*(3.+rainSeed.w*3.+4.*wet);
    vec3 pt=vec3(anchor.x+q.x*size,top+.92,anchor.y-q.y*size);
    opacity=(.06+.38*wet)*(1.-age);
  `,`
    float d=length(q);
    float ring=1.-smoothstep(.025,.17,abs(d-.8));
    float alpha=ring*(.69+.29*sin(q.x*7.+q.y*3.));
  `)
  const splash=roof=>field(yard,roof?'Seam spray':'Grit spray',columns,shared,`
    if(${roof?'kind<3.':'kind!=2.'})return;
    bool soft=kind==${surface.leaf}.||kind==${surface.coat}.;
    float age=phase/rainSeed.w/(soft?.074:${roof?'.13':'.095'});
    if(age>=1.)return;
    float reach=age*rainSeed.w*(3.4+wet*4.8);
    float h=age*(1.-age)*((soft?8.:${roof?'22.':'11.'})+wet*13.);
    float angle=rainSeed.z*329.;
    float radius=(.41+wet*.63)*(1.-.58*age)*(soft?.66:1.);
    vec3 pt=vec3(anchor.x+cos(angle)*reach+q.x*radius,top+1.+h+q.y*radius*1.31,
      anchor.y+sin(angle)*reach);
    pt.xz+=windVector*(age*reach*.65);
    opacity=(1.-age)*(.14+.44*wet);
  `,`
    float alpha=1.-smoothstep(.12,1.,dot(q,q));
  `,roof?'.72,.82,.86':'.26,.15,.067')
  const fields=[streak,rings,splash(false),splash(true)]
  let previous=-1
  function update(x,y,inside,life){
    cutaway.value=inside?1:0
    const amount=uniforms.wet.value
    dynamic.reset()
    if(amount>.01){
      const version=cache?.refresh(life,uniforms.leafLoss?.value)
      columns.update(x,y/depth,cache?.layers??empty,version)
    }
    if(amount<=.01)strikes.update(uniforms.windTime.value,0)
    if(previous===amount)return
    previous=amount
    const {storm,density,width,length,alpha}=rainProfile(amount)
    shower.value.set(width,length,alpha,storm)
    for(const mesh of fields){
      const geo=mesh.geometry
      geo.instanceCount=amount>.01?Math.round(geo.attributes.rainSeed.count*density):0
      mesh.visible=geo.instanceCount>0
    }
  }
  return Object.assign(update,dynamic,{finish(){
    dynamic.finish()
    strikes.update(uniforms.windTime.value,streak.geometry.instanceCount,uniforms.wet.value)
  }})
}
