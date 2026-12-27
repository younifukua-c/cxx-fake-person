import * as T from '/three/three.module.js'
import {topology} from './sculpt.js'

// Preserve the control cage used by the phone, grip and cup solvers.
// The added rows and columns go between those vertices, including the
// matching rows of the closed-fist morph. Ends have clamped tangents.
function refine(source,columns){
  const rows=source.attributes.position.count/columns
  const width=2*columns,height=2*rows-1
  const index=[]
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const a=y*width+x,b=y*width+(x+1)%width
    if(y)index.push(a-width,b-width,a,b-width,b,a)
    if(x&&x<width-1){
      if(!y)index.push(0,b,a)
      if(y===height-1)index.push(y*width,a,b)
    }
  }
  const dense=topology(new Float32Array(width*height*3),index)
  const stride=width*3
  function fill(attr,geo){
    const p=attr.array,q=geo.attributes.position.array
    const halfway=(a,b,c,d)=>(9*(b+c)-a-d)/16
    for(let i=0;i<rows;i++){
      const start=i*columns*3
      for(let j=0;j<columns;j++){
        const k=2*i*stride+6*j
        const a=start+3*((j+columns-1)%columns),b=start+3*j
        const c=start+3*((j+1)%columns),d=start+3*((j+2)%columns)
        for(let n=0;n<3;n++){
          q[k+n]=p[b+n]
          q[k+3+n]=halfway(p[a+n],p[b+n],p[c+n],p[d+n])
        }
      }
    }
    for(let i=1;i<height;i+=2){
      const a=Math.max(0,i-3)*stride,d=Math.min(height-1,i+3)*stride
      for(let j=0;j<stride;j++){
        const k=i*stride+j
        q[k]=halfway(q[a+j],q[k-stride],q[k+stride],q[d+j])
      }
    }
    geo.attributes.position.needsUpdate=true
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
  }
  for(const attr of source.morphAttributes.position??[]){
    const bent=dense.clone()
    fill(attr,bent)
    ;(dense.morphAttributes.position??=[]).push(bent.attributes.position)
    ;(dense.morphAttributes.normal??=[]).push(bent.attributes.normal)
  }
  let version=-1
  return ()=>{
    const p=source.attributes.position
    if(version!==p.version){
      fill(p,dense)
      version=p.version
    }
    return dense
  }
}

// Use one skin tone at the wrist. Retain the keeper's original forearm
// swatch towards the rolled cuff, including the existing rain response.
const tone=new T.Color(0xbc7c5b)
const folds={
  forearm:`
    float sleeve=smoothstep(-179.,-72.,q.y);
    diffuseColor.rgb=mix(eyeTone,diffuseColor.rgb,.72*sleeve);
    diffuseColor.rgb*=1.-.17*smoothstep(-34.,2.,q.y);
    crease=exp(-abs(q.y+170.+.2*q.z)*.8)*.54;`,
  palm:`
    float ridge=cos((q.z+.07*q.y)*.449);
    float tendon=smoothstep(3.,14.,abs(q.x))*smoothstep(4.,37.,-q.y);
    diffuseColor.rgb*=1.+.052*ridge*tendon;
    crease=exp(-abs(q.y+37.+.013*q.z*q.z)*.73)*.45;
    diffuseColor.rgb*=mix(vec3(1.),vec3(.93,.79,.73),smoothstep(32.,54.,-q.y));`,
  finger:`
    float t=-q.y+q.z*.14+.35*sin(.7*q.z);
    crease=exp(-.99*abs(t-14.))+exp(-.83*abs(t-26.))+.56*exp(-1.3*abs(t-29.));
    diffuseColor.rgb*=mix(vec3(.68,.61,.57),vec3(1.),smoothstep(-7.,13.,t));
    diffuseColor.rgb*=mix(vec3(1.),vec3(1.03,.86,.81),smoothstep(29.,43.,t));`
}

function surface(kind,source){
  const old=source?.isMeshStandardMaterial&&source.map ? source : null
  const mat=old?old.clone():new T.MeshStandardMaterial({color:tone,roughness:.64,side:T.DoubleSide})
  const key='first-person-skin-'+kind+(old?old.customProgramCacheKey():'')
  mat.customProgramCacheKey=()=>key
  mat.onBeforeCompile=(shader,renderer)=>{
    old?.onBeforeCompile.call(mat,shader,renderer)
    shader.uniforms.eyeTone={value:tone}
    shader.vertexShader='varying vec3 eyeSkin;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\neyeSkin=position;')
    shader.fragmentShader='varying vec3 eyeSkin; uniform vec3 eyeTone;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        {
          vec3 q=eyeSkin;
          float crease=0.;
          ${folds[kind]}
          float fine=1.-smoothstep(.2,1.8,length(fwidth(q)));
          float pigment=sin(.108*q.y+.33*q.z)*cos(.19*q.z+.11*q.x);
          vec3 cell=fract(floor(q*1.9)*vec3(.1031,.1030,.0973));
          cell+=dot(cell,cell.yzx+33.33);
          float pore=fract((cell.x+cell.y)*cell.z)-.5;
          diffuseColor.rgb*=1.+vec3(.022,.034,.039)*pigment+.096*pore*fine;
          diffuseColor.rgb*=1.-vec3(.14,.23,.27)*crease;
        }`)
  }
  return mat
}

// Swap only during the wearer's own pass. The mirror and portrait still
// use their original geometry, material and animation buffers.
export function eyeHands(limbs){
  const parts=[],forearms=new Map()
  const palm=surface('palm'),finger=surface('finger')
  const nail=new T.MeshStandardMaterial({color:0xd79e86,roughness:.41})
  function add(mesh,material,columns){
    if(!mesh?.isMesh)return
    const geometry=mesh.geometry
    const detail=columns&&refine(geometry,columns)
    parts.push({mesh,geometry,material,detail})
  }
  for(const {elbow,hand,fingers,thumb} of limbs){
    const forearm=elbow.children.find(m=>m.isMesh)
    if(forearm){
      const src=forearm.material
      if(!forearms.has(src))forearms.set(src,surface('forearm',src))
      add(forearm,forearms.get(src))
    }
    add(hand.children.find(m=>m.isMesh),palm,32)
    add(thumb?.children[0],finger,12)
    for(const joint of fingers){
      add(joint.children[0],finger,10)
      add(joint.children[1],nail)
    }
  }
  let applied=false
  return {
    show(){
      if(applied)return
      for(const part of parts){
        const {mesh,material,detail}=part
        part.original=mesh.material
        mesh.material=material
        if(detail)mesh.geometry=detail()
      }
      applied=true
    },
    restore(){
      if(!applied)return
      for(const part of parts){
        part.mesh.material=part.original
        part.mesh.geometry=part.geometry
      }
      applied=false
    },
    get applied(){return applied}
  }
}
