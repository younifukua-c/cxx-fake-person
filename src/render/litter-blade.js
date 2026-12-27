import * as T from '/three/three.module.js'
import {orchardLitterShape} from './orchard-leaves.js'
import {woodlandU,leafSurface} from './leaf-surface.js'
import {yardSoil} from './estate-soil.js'

function woodlandShape(kind){
  const slot=kind==='maple'?2:kind==='oak'?1:0
  const aspect=kind==='birch'?.59:kind==='maple'?.94:.72
  const pos=[],uv=[],tri=[]
  for(let row=0;row<7;row++){
    const t=row/6,arch=Math.sin(t*Math.PI),axis=woodlandU(slot,t,0)
    for(const u of [-1,-.34,0,.34,1]){
      const i=pos.length/3
      const curl=.083*u*u*(1+.5*u)*arch
      pos.push(.5*u*aspect+.03*arch,curl+.045*t*t+.033*u*t,t)
      uv.push(axis+Math.abs(u)*(woodlandU(slot,t,Math.sign(u))-axis),.042+.94*t)
      if(row&&u>-1)tri.push(i-6,i-1,i-5,i-5,i-1,i)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(tri)
  g.computeVertexNormals()
  return g
}

// Each blade retains a scanned lamina and midrib. Pigment fades into
// the sample of the actual ground beneath it, including across a pile.
export function litterBlade(a,kind,edge,rain,detail){
  const fruit=orchardLitterShape(kind)
  const geometry=(fruit??woodlandShape(kind)).translate(0,0,-.5)
  const mat=leafSurface(a,fruit?'orchard':'woodland')
  if(edge)mat.alphaMap=edge
  const {x,z,width,length}=yardSoil,soil=a.surfaces.litter
  const base=mat.onBeforeCompile
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{leafWater:rain,leafDetail:detail})
    base(shader)
    Object.assign(shader.uniforms,{
      earth:{value:soil.map},soilColor:{value:soil.color},tiling:{value:soil.map.repeat},
      yardArea:{value:new T.Vector4(x,z,width,length)}
    })
    shader.vertexShader='varying vec2 earthUV; uniform vec4 yardArea; uniform vec2 tiling;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec2 here=(instanceMatrix*vec4(position,1.)).xz;
        earthUV=(vec2(.5)+(here-yardArea.xy)*vec2(1.,-1.)/yardArea.zw)*tiling;
      `)
    shader.fragmentShader='varying vec2 earthUV; uniform sampler2D earth; uniform vec3 soilColor;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        float age=vColor.g;
        float ochre=mix(vColor.r,1.,smoothstep(.04,.72,age));
        float pigment=dot(diffuseColor.rgb,vec3(.19,.74,.07));
        vec3 dry=pigment*mix(vec3(1.9,1.22,.29),vec3(.94,.39,.12),clamp(age+vColor.b*.26,0.,1.));
        vec3 tissue=mix(diffuseColor.rgb,dry,ochre);
        vec3 earthColor=texture2D(earth,earthUV).rgb*soilColor;
        diffuseColor.rgb=mix(tissue,earthColor,smoothstep(.015,1.,age));
      `)
  }
  mat.customProgramCacheKey=()=>'leaf on humus'
  return {geometry,mat}
}
