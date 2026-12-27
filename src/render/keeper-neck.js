import {DoubleSide,MathUtils,MeshStandardMaterial,Vector3} from '/three/three.module.js'

const {smoothstep}=MathUtils

// The turnaround carries part of the upper chest in the V between the
// collar leaves. Recess that panel towards the actual throat. Only the
// innermost vertices move, leaving the indigo stand and tips in place.
function openCollar({geometry}){
  const {position,normal}=geometry.attributes
  const weight=i=>smoothstep(position.getY(i),329,393)*smoothstep(position.getZ(i),4,28)*
    (1-smoothstep(Math.abs(position.getX(i)),28,49))
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
    // The scan meets the neck at 389 in front and above 404 under the
    // ears. A flat cap at 396 used to cut across both sides of the jaw.
    if(y>395){
      const front=smoothstep(z,-14,15)
      const u=x*(1-.21*front)
      position.setXYZ(i,u,y+27*front,z+front*(42-.019*u*u-z))
    }else if(weight(i)){
      const curve=37+.27*(393-y)-.007*x*x
      const inset=weight(i)
      const dip=5.3*(1-smoothstep(Math.abs(x),2,37))*smoothstep(y,362,393)
      position.setXYZ(i,x,y-dip,z-inset*Math.max(0,z-curve))
    }
  }
  geometry.computeVertexNormals()
  const n=new Vector3(),rim=new Vector3()
  for(let i=0;i<position.count;i++){
    if(!weight(i))continue
    rim.set(position.getX(i),3,position.getZ(i)).normalize()
    n.fromBufferAttribute(normal,i).lerp(rim,.79*weight(i)).normalize()
    normal.setXYZ(i,n.x,n.y,n.z)
  }
}

// The underside of the chin shades the front of the throat. Anchor the
// falloff to the head joint so the contact opens as the wearer looks up.
const occlusion=`
  vec3 neckDelta=keeperChin-keeperPoint;
  float tucked=smoothstep(-3.,27.,neckDelta.z);
  float jawOverhang=(1.-smoothstep(12.,65.,abs(keeperPoint.x-keeperChin.x*.62)))*tucked;
  float underJaw=(1.-smoothstep(2.,65.,neckDelta.y))*(.32+.68*jawOverhang);
  float neckLight=mix(1.,.078,underJaw);
`
const chest=`
  float opening=smoothstep(259.,320.,keeperPoint.y)*smoothstep(9.,38.,keeperPoint.z)*
    (1.-smoothstep(32.,48.,abs(keeperPoint.x)));
  float tendon=smoothstep(365.,390.,keeperPoint.y)*smoothstep(3.,17.,keeperPoint.z)*
    (1.-smoothstep(31.,43.,abs(keeperPoint.x)));
  float bare=max(tendon,opening*smoothstep(.036,.19,diffuseColor.r-diffuseColor.b)*
    smoothstep(.004,.039,diffuseColor.g-diffuseColor.b));
  vec3 throatPigment=vec3(.38,.146,.084);
  vec3 throat=mix(diffuseColor.rgb*vec3(.70,.75,.86),throatPigment,max(tendon,.43+.39*underJaw));
  diffuseColor.rgb=mix(diffuseColor.rgb,throat*neckLight,bare);
`

function shade(node,head,shirt){
  const material=node.material
  const cut=material.onBeforeCompile,key=material.customProgramCacheKey()
  const chin=new Vector3()
  node.onBeforeRender=()=>chin.set(0,-23,74).applyQuaternion(head.quaternion).add(head.position)
  material.customProgramCacheKey=()=>key+(shirt?'-keeper-chest':'-keeper-neck')
  material.onBeforeCompile=function(shader,renderer){
    cut.call(this,shader,renderer)
    shader.uniforms.keeperChin={value:chin}
    shader.vertexShader='varying vec3 keeperPoint;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nkeeperPoint=position;')
    shader.fragmentShader='varying vec3 keeperPoint;uniform vec3 keeperChin;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>','#include <color_fragment>\n'+occlusion+
      (shirt?chest:'diffuseColor.rgb*=neckLight;'))
  }
}

export function keeperNeck(spine,head){
  const body=spine.getObjectByName('body')
  if(!body?.geometry.attributes.tailoring||!body.material.map)return
  const throat=spine.children.find(o=>o.isMesh&&!o.material.map)
  if(!throat)return
  openCollar(body)
  // Never patch the sleeves, collar or trousers that use the same atlas.
  const shared=body.material
  body.material=shared.clone()
  body.material.onBeforeCompile=shared.onBeforeCompile
  body.material.customProgramCacheKey=shared.customProgramCacheKey
  throat.name='keeper-neck'
  throat.material=new MeshStandardMaterial({color:0xa66750,roughness:.71,side:DoubleSide})
  shade(body,head,true)
  shade(throat,head,false)
}
