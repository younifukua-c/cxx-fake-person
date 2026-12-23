import * as T from '/three/three.module.js'

// The reference mesh runs from the scalp to the clavicles. Give the
// larynx a short, tapered ridge on the front surface, above the shirt.
export function throatRelief(x,y,z,amount=0,height=0,width=0,female=0){
  if(y<-117||y>-42||z<=8)return 0
  const natural=T.MathUtils.lerp(4.8,.65,female)
  const depth=natural+amount*(amount<0?natural:11-natural)
  const h=y+74-height*11
  const lateral=x/((10+3.5*width)*(1+.23*Math.tanh(h/7)))
  const vertical=h/(h>0?9:13)
  return depth*Math.exp(-lateral*lateral-vertical*vertical)
    *T.MathUtils.smoothstep(z,8,38)*(1-T.MathUtils.smoothstep(y,-54,-42))
}

// Keep the foot of the neck in the spine's space. Capture the bind pose
// before the first animation, then sample the final pose after gestures.
export function bindNeck(surface){
  const head=surface.parent,neck=head.parent
  head.updateMatrix()
  neck.updateMatrix()
  const bind=new T.Matrix4().multiplyMatrices(neck.matrix,head.matrix)
  const toSpine=new T.Matrix4()
  const normal=new T.Matrix3()
  function update(){
    toSpine.multiplyMatrices(neck.matrix,head.matrix).invert().multiply(bind)
    normal.getNormalMatrix(toSpine)
  }
  function skin(shader){
    shader.uniforms.collarBind={value:toSpine}
    shader.uniforms.collarNormal={value:normal}
    shader.vertexShader=`
      uniform mat4 collarBind;
      uniform mat3 collarNormal;
      float collarWeight(vec3 p){
        float jaw=smoothstep(58.,83.,p.z)*smoothstep(-72.,-40.,p.y);
        return (1.-smoothstep(-94.,-32.,p.y))*(1.-jaw);
      }
    `+shader.vertexShader
      .replace('#include <defaultnormal_vertex>',`
        objectNormal=normalize(mix(objectNormal,collarNormal*objectNormal,collarWeight(position)));
        #include <defaultnormal_vertex>`)
      .replace('#include <skinning_vertex>',`
        #include <skinning_vertex>
        transformed=mix(transformed,(collarBind*vec4(transformed,1.)).xyz,collarWeight(position));`)
  }
  const compile=surface.material.onBeforeCompile
  surface.material.onBeforeCompile=shader=>{compile(shader);skin(shader)}
  surface.onBeforeRender=surface.onBeforeShadow=update
  surface.customDepthMaterial=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
  surface.customDepthMaterial.onBeforeCompile=skin
}
