import * as T from '/three/three.module.js'
import {skinTint,surfaces} from './dermis.js'

export async function handAssets(){
 const loader=new T.TextureLoader()
 const [mesh,map,normalMap,roughnessMap]=await Promise.all([
   fetch('/cache/wrist.json').then(r=>{if(!r.ok)throw Error('未加载高清手模');return r.json()}),
   ...['Basecolor','Normal','SRMF'].map(id=>loader.loadAsync('/cache/Body_'+id+'.png'))
 ])
 if(mesh.index.length!==31260||mesh.xyz.length!==5631*3)throw Error('手部拓扑与绑定不符')
 for(const image of [map,normalMap,roughnessMap])image.anisotropy=8
 map.colorSpace=T.SRGBColorSpace
 return {mesh,map,normalMap,roughnessMap}
}

// Wrist-local centres of the first and last phalanges on the neutral hand.
// The fifth (little) finger is the outermost ray. All meshes retain the
// original shared palm and nail beds, including at UV seams.
const rays=[
 ['thumb',-16,-31,24,-25,-65,36],
 ['index',6,-62,25,-10,-105,23],
 ['middle',11,-61,9,-8,-111,6],
 ['ring',11,-57,-9,-10,-104,-15],
 ['pinkie',5,-53,-23,-12,-86,-29]
]
const ramp=T.MathUtils.smoothstep
// One wrist-space deformation for the fitting pose and the clothed actor.
export function shapeFingers(v,x,y,z,weights,i){
  const palm=1-ramp(y,-27,24)
  let a=x*(1+.16*v.palmDepth*palm),b=y+v.palmLength*.14*Math.max(-53,y)*palm,c=z*(1+.17*v.palmWidth*palm)
  let bend=0
  for(const [j,[key,x0,y0,z0,x1,y1,z1]] of rays.entries()){
    const w=weights[i*5+j]
    if(w<.001)continue
    const len=y0-y1,dy=y0-y,t=T.MathUtils.clamp(dy/len,0,1.28)
    const length=v[key]*.18*w
    const spread=j?(2.5-j)*v.spread*.135:-.25*v.spread
    const girth=.12*v.fingerWidth*w*ramp(t,0,.43)
    const tip=ramp(t,.76,1.13)*w
    const side=z-z0-(z1-z0)*Math.min(t,1)
    a+=(x-x0-(x1-x0)*t*t)*girth+(x1-x0)*length*t*t
    b-=Math.max(0,dy)*length+v.nails*tip*2.4
    c+=side*(girth+v.nailWidth*.14*tip)+(z1-z0)*length*t+spread*w*t*len
    const arc=w*t*t*len*.22
    a-=arc*v.curlHand;b+=arc*v.curlHand*.46
    bend+=arc
  }
  return [a,b,c,bend]
}

export function handControls(hand,{mesh,map,normalMap,roughnessMap}){
 const sign=Math.sign(hand.position.x)
 const joints=hand.children.filter(o=>o.isGroup&&o.position.y===-42)
 if(joints.length!==5)throw Error('手指关节数与基础模型不符')
 for(const old of hand.children)old.visible=false
 const geo=new T.BufferGeometry(),pos=new T.Float32BufferAttribute(mesh.xyz,3)
 geo.setAttribute('position',pos)
 geo.setAttribute('uv',new T.Float32BufferAttribute(mesh.uv,2))
 function winding(list){
   const out=list.slice()
   if(sign<0)for(let i=0;i<out.length;i+=3)[out[i],out[i+2]]=[out[i+2],out[i]]
   return out
 }
 geo.setIndex(winding(mesh.index))
 const mat=new T.MeshStandardMaterial({map,normalMap,roughnessMap})
 const detail={value:0},flex={value:0}
 mat.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,{handAge:detail,flex})
   shader.vertexShader='uniform float flex; attribute float tendon;\n'+shader.vertexShader
     .replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed.x+=flex*tendon;')
   shader.fragmentShader='uniform float handAge;\n'+shader.fragmentShader
     .replace('#include <map_fragment>',`
        #include <map_fragment>
        vec3 grain=diffuseColor.rgb-textureLod(map,vMapUv,2.6).rgb;
        diffuseColor.rgb=max(vec3(.001),diffuseColor.rgb+grain*handAge*.78);
     `)
 }
 const flexWeights=new Float32Array(pos.count)
 const skin=new T.Mesh(geo,mat)
 skin.castShadow=skin.receiveShadow=true
 skin.userData.part='hand'
 hand.add(skin)
 geo.setAttribute('tendon',new T.BufferAttribute(flexWeights,1))
 // The game alone controls extra digits. Use the same scanned little
 // finger surface only if the encounter requests it.
 const extra=new T.BufferGeometry()
 extra.setIndex(winding(mesh.extra))
 const sixth=new T.Mesh(extra,mat)
 sixth.userData.part='hand'
 sixth.visible=false
 sixth.position.set(0,5,-12)
 hand.add(sixth)
 function set(v,parts){
   hand.scale.setScalar(1+.14*v.hands)
   mat.color.setRGB(...skinTint[parts.pigment]).multiplyScalar(2**(.9*v.handTone+.75*v.tone-.11*v.wear))
   const strength=surfaces[parts.texture][0]*(1+.7*v.handAge)*(1+.53*v.normal)
   mat.normalScale.set(strength,-strength)
   mat.roughness=1+.41*v.rough
   detail.value=v.handAge
   for(let i=0;i<pos.count;i++){
     const x=mesh.xyz[i*3],y=mesh.xyz[i*3+1],z=mesh.xyz[i*3+2]
     const [a,b,c,bend]=shapeFingers(v,x,y,z,mesh.weights,i)
     pos.setXYZ(i,a*sign,b,c)
     flexWeights[i]=bend*sign
   }
   geo.attributes.tendon.needsUpdate=true
   pos.needsUpdate=true
   geo.computeVertexNormals();geo.computeBoundingSphere()
   for(const [name,attr] of Object.entries(geo.attributes))extra.setAttribute(name,attr)
   extra.computeBoundingSphere()
 }
 function pose(){
   sixth.visible=joints[4].visible
   flex.value=sign*joints[1].rotation.z+.236
   for(const finger of joints)finger.visible=false
 }
 return {set,pose}
}
