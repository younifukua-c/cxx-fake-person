import * as T from '/three/three.module.js'
import {leafHistory,leafField,seasonalColor} from './leaf-fall.js'
import {bindLeafShadow} from './leaf-master.js'
import {shareNeedleChannels} from './pine-sprays.js'
import {crushable,plantBending} from './plant-bending.js'
import {windField,rainfall,rainStrength,rainResponse} from './estate-rain.js'
import {fieldBlooms} from './estate-wildflowers.js'
import {updatePlants} from './plant-stands.js'
import {dampGarden} from './estate-soil.js'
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

// Only cut the camera-facing parts of branches, in view space. Keep real
// shadows, distant foliage, orchard fruit and the trunk collision intact.
function openCanopy(shader,kind){
  const fruitTree=kind==='pipLeaf'||kind==='orchard'
  const bearing=kind==='orchard'
  if(bearing){
    shader.vertexShader='attribute float fruitWood; varying float onSpur;\n'+shader.vertexShader
    shader.fragmentShader='varying float onSpur;\n'+shader.fragmentShader
  }
  shader.vertexShader='uniform vec4 walker; varying vec3 branchOffset;\n'+shader.vertexShader.replace(
    '#include <project_vertex>',`
      #include <project_vertex>
      branchOffset=mvPosition.xyz-(viewMatrix*vec4(walker.xyz,1.)).xyz;
      ${bearing?'onSpur=fruitWood;':''}
    `)
  shader.fragmentShader='uniform vec4 walker; varying vec3 branchOffset;\n'+shader.fragmentShader.replace(
    '#include <clipping_planes_fragment>',`
      #include <clipping_planes_fragment>
      bool faceLine=abs(branchOffset.x)<38. && branchOffset.y>walker.w*.58;
      if(walker.w>0. && branchOffset.z>${kind==='outerStem'?'(faceLine?4.:110.)':'4.'}){
        vec2 d=branchOffset.xy;
        d.y=max(0.,abs(d.y)-walker.w);
        float r=length(d);
        ${fruitTree?`
          // The next row can be well in front of the subject while its
          // leader projects onto the trunk being inspected. Keep the
          // bearing tree itself intact and part only the nearer branches.
          float row=smoothstep(370.,650.,branchOffset.z);
          // At arm's reach the fruit stays visible. Retain the short
          // wooden spur as well, or the apple floats over a bare sleeve.
          r=max(0.,r-row*94.);
          ${bearing?`
            float face=smoothstep(walker.w*.74,walker.w*.94,branchOffset.y)
                       *(1.-smoothstep(25.,48.,abs(branchOffset.x)));
            r+=onSpur*98.*(1.-face)*(1.-smoothstep(115.,225.,branchOffset.z));
          `:''}
        `:''}
        if(r<98.){
          float threshold=fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711,.00584))));
          if(smoothstep(46.,98.,r)<threshold)discard;
        }
      }
    `)
}

function windMaterial(mat,kind,uniforms,stock=mat.userData.deciduous){
  const original=mat.onBeforeCompile,key=mat.customProgramCacheKey()
  const tree=kind==='bark'||kind==='paperBark'||kind==='fir'
  const orchardWood=mat.userData.windKind==='orchard'
  mat.customProgramCacheKey=()=>key+'-wind-'+kind+(stock??'')+(orchardWood?'-bearing':'')
  mat.onBeforeCompile=function(shader,renderer){
    original.call(this,shader,renderer)
    Object.assign(shader.uniforms,uniforms)
    if(!stock&&(kind==='fir'||kind==='outerFir')&&!mat.isMeshDepthMaterial){
      shareNeedleChannels(mat,shader)
      // Needle sprays are double sided. Transmitted sky in backlit needles
      // keeps detail in the lower canopy without lighting a second scene.
      shader.fragmentShader='uniform float daylight;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        float through=.27+.51*(1.-abs(normal.z));
        outgoingLight+=daylight*through*(diffuseColor.rgb*.61+vec3(.014,.026,.023));
        #include <opaque_fragment>
      `)
    }
    const press=crushable.has(kind)||kind==='flower'
    if(stock&&!mat.isMeshDepthMaterial)seasonalColor(shader)
    const blades=stock?leafField+(stock==='orchard'?'':'attribute vec4 leafBase; attribute vec3 leafCenter;'):''
    const roots=kind==='flower'?'attribute vec2 stemRoot;':''
    const header=windField+rainResponse+fieldUniforms+blades+roots+(tree?'attribute float windBase;':'')+(press?prints:'')
    shader.vertexShader=header+'\n'+shader.vertexShader.replace('#include <project_vertex>',`
      mat4 basis=modelMatrix;
      #ifdef USE_INSTANCING
        basis*=instanceMatrix;
      #endif
      vec3 world=(basis*vec4(transformed,1.)).xyz;
      vec2 land=world.xz-yardOffset;
      ${plantBending(kind,stock)}
      // Inverse of rotation times non-uniform scale. Keep the displaced
      // coordinates in the stock world, shadow and depth calculations.
      mat3 axesWorld=mat3(basis);
      vec3 sq=vec3(dot(axesWorld[0],axesWorld[0]),dot(axesWorld[1],axesWorld[1]),dot(axesWorld[2],axesWorld[2]));
      transformed+=(transpose(axesWorld)*offset)/max(vec3(.000001),sq);
      #include <project_vertex>
    `)
    if(!mat.isMeshDepthMaterial&&(orchardWood||['outerFir','outerStem','pipLeaf'].includes(kind)))openCanopy(shader,kind)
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
      bindLeafShadow(shadow,mat)
      windMaterial(shadow,kinds.get(mat),uniforms,mat.userData.deciduous)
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
  const walker=new T.Vector4(0,0,0,0)
  const foliage=leafHistory(),wind=new T.Vector2()
  const uniforms={...foliage.uniforms,windVector:{value:wind},walker:{value:walker},windTime:{value:0},wet:{value:0},daylight:{value:1},yardOffset:{value:new T.Vector2(x,z)},
    treadBounds:{value:bounds},
    yardLevel:{value:y},tread:{value:pressure.tracks},axes:{value:pressure.axes},
    leafWater:{value:0},leafPressure:{value:0},leafDetail:{value:0}}
  const drops=rainfall(yard,uniforms,sample,a)
  const feet=new T.Vector3(),up=new T.Vector3(0,1,0)
  const people=[]
  let count=0,cameraX,cameraY,cut,plants,canopy,axis
  function person(pos,height){
    const actor=people[count++]??={}
    actor.pos=pos
    actor.height=height
  }
  function cover(tip,direction=up){
    canopy=tip
    axis=direction
  }
  const finish=footResponse(yard,pressure)
  a.surfaces.meadow=growVerge(yard,sample)
  const blooms=fieldBlooms(yard)
  const soil={value:0}
  dampGarden(a,soil)
  plantShadows(a,uniforms)
  facadeWeather(a,uniforms)
  function step(t,cx,cy,raining,inside,darkness,life,airflow,scale=1){
    wind.set(airflow?.dx??0,airflow?.dz??0).multiplyScalar(airflow?.wind??0)
    foliage.advance(t,airflow,wind)
    uniforms.windTime.value=t
    uniforms.wet.value=rainStrength(raining)
    uniforms.leafWater.value=life?.leafWater??0
    uniforms.leafPressure.value=life?.leafPressure??0
    uniforms.leafDetail.value=T.MathUtils.smoothstep(scale,1.85,3.25)
    soil.value=airflow?.soil??life?.soilWater??uniforms.wet.value
    uniforms.daylight.value=1-T.MathUtils.smoothstep(darkness,.41,.97)
    blooms(life,cx,cy,scale)
    updatePlants(yard,life,t)
    count=0;canopy=null
    cameraX=cx;cameraY=cy;cut=inside;plants=life
    pressure.tick(t)
  }
  function sole(boot,u,v,lift,yaw,width,length){
    pressure.press(boot,u-x,v-z,lift,yaw,width,length,soil.value)
  }
  function apply(){
    // The plant meshes, actor feet and umbrella crown now have this
    // frame's transforms, including the climb and folding animations.
    drops(cameraX,cameraY,cut,plants)
    if(uniforms.wet.value>.01){
      if(walker.w>0){
        const h=walker.w/.35
        drops.person(feet.set(walker.x,walker.y-h*.5,walker.z),h)
      }
      for(let i=0;i<count;i++)drops.person(people[i].pos,people[i].height)
      drops.umbrella(canopy,axis)
      drops.finish()
    }
    bounds.set(1e6,1e6,-1e6,-1e6)
    for(const v of pressure.tracks){
      if(v.z<=0)continue
      bounds.x=Math.min(bounds.x,v.x-43);bounds.z=Math.max(bounds.z,v.x+43)
      bounds.y=Math.min(bounds.y,v.y-43);bounds.w=Math.max(bounds.w,v.y+43)
    }
    finish(uniforms.windTime.value)
  }
  return {step,wind,walker,sole,wet:uniforms.wet,soil,person,cover,finish:apply}
}
