import * as T from '/three/three.module.js'
import {windField,rainfall} from './estate-rain.js'
import {facadeWeather} from './estate-wet-facade.js'
import {trackSampler,solePressure,impressions,footResponse,growVerge} from './estate-tread.js'

const fieldUniforms=`
  uniform vec2 yardOffset;
  uniform float yardLevel;
`
const prints=`
  uniform vec4 treadBounds;
  uniform vec4 tread[${impressions}];
  uniform vec4 axes[${impressions}];
  vec3 pushAside(vec2 root,float height){
    if(height<.1||any(lessThan(root,treadBounds.xy))||any(greaterThan(root,treadBounds.zw)))return vec3(0.);
    float pressure=0.;
    vec2 direction=vec2(0.);
    for(int i=0;i<${impressions};i++){
      vec2 delta=root-tread[i].xy;
      if(tread[i].z<=0.||dot(delta,delta)>1800.)continue;
      vec4 f=axes[i];
      vec2 local=vec2(dot(delta,vec2(f.x,-f.y)),dot(delta,f.yx))*f.zw;
      float force=(1.-smoothstep(.24,1.45,dot(local,local)))*tread[i].z;
      if(force>pressure){
        pressure=force;
        direction=f.yx*.51+delta*.031;
      }
    }
    return vec3(direction.x,-.87,direction.y)*height*pressure;
  }
`

const crushable=new Set(['meadow','oat','grass'])

function deformation(kind){
  if(crushable.has(kind)||kind==='sedge'||kind==='shrub'||kind==='bentGrass'){
    const bend=kind==='shrub'?.082:.31
    return `
      float h=max(0.,world.y-basis[3].y);
      float flex=h*smoothstep(0.,13.,h);
      float wave=.22*sin(phase+windTime*4.4);
      vec3 offset=vec3(gust+wave,-.17*abs(gust),.19*gust+wave*.7)*flex*${bend};
      ${crushable.has(kind)?'offset+=pushAside(land,h);':''}
    `
  }
  if(kind==='leaf'||kind==='creeper')return `
    float h=length(world.xyz-basis[3].xyz);
    vec3 offset=vec3(.48,-.19,.16)*(gust+.33*sin(phase+windTime*4.3))*h*.18;
  `
  const outer=kind.startsWith('outer')
  const leaf=['fir','outerFir','pipLeaf','autumn'].includes(kind)
  const root=outer?'basis[3].y':kind==='orchard'||kind==='pipLeaf'||kind==='pome'?'yardLevel':'windBase+yardLevel'
  // Shared trunk/branch displacement at every fork. The much faster local
  // flutter starts at zero at the root of each spray.
  return `
    float h=max(0.,world.y-(${root}));
    float travel=h*smoothstep(18.,535.,h)*.041;
    vec3 offset=vec3(gust,-.043*gust*gust,.24*gust+.16*sin(windTime*1.75+land.y*.009))*travel;
    ${leaf?`
      float tip=${outer?'smoothstep(90.,410.,h)':'smoothstep(.01,1.,length(position.xyz))'};
      float shiver=sin(windTime*3.97+phase)+.5*sin(windTime*6.2+land.y*.072);
      offset+=vec3(1.9*gust+.96*shiver,1.55*shiver,.67*gust)*tip*smoothstep(14.,102.,h);
    `:''}
  `
}

function windMaterial(mat,kind,uniforms){
  const original=mat.onBeforeCompile,key=mat.customProgramCacheKey()
  const tree=kind==='bark'||kind==='paperBark'||kind==='fir'||kind==='autumn'
  mat.customProgramCacheKey=()=>key+'-wind-'+kind
  mat.onBeforeCompile=function(shader,renderer){
    original.call(this,shader,renderer)
    Object.assign(shader.uniforms,uniforms)
    if((kind==='fir'||kind==='outerFir')&&!mat.isMeshDepthMaterial){
      // Needle sprays are double sided. Transmitted sky in backlit needles
      // keeps detail in the lower canopy without lighting a second scene.
      shader.fragmentShader='uniform float daylight;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        float through=.27+.51*(1.-abs(normal.z));
        outgoingLight+=daylight*through*(diffuseColor.rgb*.61+vec3(.014,.026,.023));
        #include <opaque_fragment>
      `)
    }
    const press=crushable.has(kind)
    const header=windField+fieldUniforms+(tree?'attribute float windBase;':'')+(press?prints:'')
    shader.vertexShader=header+'\n'+shader.vertexShader.replace('#include <project_vertex>',`
      mat4 basis=modelMatrix;
      #ifdef USE_INSTANCING
        basis*=instanceMatrix;
      #endif
      vec3 world=(basis*vec4(transformed,1.)).xyz;
      vec2 land=world.xz-yardOffset;
      float phase=dot(land,vec2(.047,.013));
      float gust=gustAt(land);
      ${deformation(kind)}
      // Inverse of rotation times non-uniform scale. Keep the displaced
      // coordinates in the stock world, shadow and depth calculations.
      mat3 axesWorld=mat3(basis);
      vec3 sq=vec3(dot(axesWorld[0],axesWorld[0]),dot(axesWorld[1],axesWorld[1]),dot(axesWorld[2],axesWorld[2]));
      transformed+=(transpose(axesWorld)*offset)/max(vec3(.000001),sq);
      #include <project_vertex>
    `)
  }
}

function plantShadows(a,uniforms){
  const kinds=new Map(),depths=new Map()
  const s=a.surfaces
  for(const id of ['fir','autumn','paperBark','pipLeaf','pome','leaf','creeper','grass','shrub','sedge','bentGrass','meadow','oat']){
    if(s[id])kinds.set(s[id],id)
  }
  const movingBark=s.bark.clone()
  kinds.set(movingBark,'bark')
  kinds.set(s.bark,'orchard')
  a.scene.traverse(mesh=>{
    if(!mesh.isMesh)return
    if(mesh.material===s.bark&&mesh.geometry.hasAttribute('windBase'))mesh.material=movingBark
    const mat=mesh.material
    if(mat.userData?.windKind)kinds.set(mat,mat.userData.windKind)
    if(!mesh.castShadow||!kinds.has(mat))return
    if(!depths.has(mat)){
      const shadow=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,
        alphaTest:mat.alphaTest,map:mat.alphaTest?mat.map:null,side:mat.side})
      windMaterial(shadow,kinds.get(mat),uniforms)
      depths.set(mat,shadow)
    }
    mesh.customDepthMaterial=depths.get(mat)
  })
  for(const [mat,id] of kinds)windMaterial(mat,id,uniforms)
}

export function gardenWeather(a,yard){
  const {x,y,z}=yard.position
  const sample=trackSampler(yard.getObjectByName('Courtyard tracks').geometry)
  const pressure=solePressure(sample)
  const bounds=new T.Vector4()
  const uniforms={windTime:{value:0},wet:{value:1},daylight:{value:1},yardOffset:{value:new T.Vector2(x,z)},
    treadBounds:{value:bounds},
    yardLevel:{value:y},tread:{value:pressure.tracks},axes:{value:pressure.axes}}
  const drops=rainfall(yard,uniforms,sample)
  const finish=footResponse(yard,pressure)
  a.surfaces.meadow=growVerge(yard,sample)
  plantShadows(a,uniforms)
  facadeWeather(a,uniforms)
  function step(t,cx,cy,raining,inside,darkness){
    uniforms.windTime.value=t
    uniforms.wet.value=raining?1:0
    uniforms.daylight.value=1-T.MathUtils.smoothstep(darkness,.41,.97)
    drops(cx,cy,inside)
    pressure.tick(t)
  }
  function sole(boot,u,v,lift,yaw,width,length){
    pressure.press(boot,u-x,v-z,lift,yaw,width,length,uniforms.wet.value)
  }
  function apply(){
    bounds.set(1e6,1e6,-1e6,-1e6)
    for(const v of pressure.tracks){
      if(v.z<=0)continue
      bounds.x=Math.min(bounds.x,v.x-43);bounds.z=Math.max(bounds.z,v.x+43)
      bounds.y=Math.min(bounds.y,v.y-43);bounds.w=Math.max(bounds.w,v.y+43)
    }
    finish(uniforms.windTime.value)
  }
  return {step,sole,wet:uniforms.wet,finish:apply}
}
