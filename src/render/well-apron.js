import * as T from '/three/three.module.js'
import {locate} from './estate-craft.js'
import {surface} from './estate-surfaces.js'
import {paving as layout,wellFoot} from '../core/well-site.js'

// Crown the paving at the curb. The outer courses run under the yard,
// with more standing room on the crank side than behind the well.
export function wellApron(yard){
  const {inner,outer}=layout
  const geometry=new T.RingGeometry(inner,outer,80,16).rotateX(-Math.PI/2)
  const {position,uv}=geometry.attributes
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),z=position.getZ(i)
    const t=(Math.hypot(x,z)-inner)/(outer-inner)
    const east=x+layout.east*t,front=z+layout.front*t
    const y=.74-.53*t-4.6*T.MathUtils.smoothstep(t,.79,1)
    position.setXYZ(i,east,y,front)
    uv.setXY(i,east/260+.34,.61-front/260)
  }
  geometry.computeVertexNormals()
  const finish=surface('road',{normal:.94,rough:.94,tint:0xcac2b1})
  const paving=locate(new T.Mesh(geometry,finish),...wellFoot)
  paving.name='Well apron'
  paving.receiveShadow=true
  yard.add(paving)
  return finish
}

export function dampPaving(finish,wet){
  finish.onBeforeCompile=shader=>{
    shader.uniforms.apronWater=wet
    shader.fragmentShader='uniform float apronWater;\n'+shader.fragmentShader
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        float damp = clamp(apronWater,0.,1.);
        diffuseColor.rgb *= 1. - .28 * damp;
        roughnessFactor = mix(roughnessFactor,roughnessFactor*.56,damp);`)
  }
}
