import * as T from '/three/three.module.js'
import {sixDigitMesh} from './sixth.js'
import {handsetGrip} from './phone-grip.js'
import {palmSurface} from './palm-surface.js'
import {fingerPads} from './finger-pads.js'
import {skinGrade,surfaces} from './dermis.js'

// Share only the neutral scan and maps. Finger shape, handedness, contact
// deformation and skin uniforms stay private to each fitted instance.
let neutral
export function cachedHandAssets(){
 neutral??=handAssets().catch(error=>{neutral=null;throw error})
 return neutral
}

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
export const rays=[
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

export function handControls({hand,sign,fingers:joints},{mesh,map,normalMap,roughnessMap}){
 if(joints.length!==5)throw Error('手指关节数与基础模型不符')
 for(const old of hand.children)old.visible=false
 // Keep the five-finger asset untouched. A cached actor can appear again
 // with a different trait set after a restart, including mid-observation.
 const regular=makeHand(hand,sign,mesh,map,normalMap,roughnessMap)
 let current=regular,six,values,parts
 hand.userData.holdPhone=(device,amount,touch)=>current.hold(device,amount,touch)
 function set(v,p){
   values=v;parts=p
   current.set(v,p)
 }
 function pose(){
   if(joints[4].visible&&!six)six=makeHand(hand,sign,sixDigitMesh(mesh),map,normalMap,roughnessMap)
   const next=joints[4].visible?six:regular
   if(next!==current){
     current.skin.visible=false
     current=next
     current.skin.visible=true
     current.set(values,parts)
   }
   current.flex.value=sign*joints[1].rotation.z+.236
   current.fabricGrip.value=hand.userData.fabricGrip||0
   for(const finger of joints)finger.visible=false
 }
 return {set,pose}
}

function makeHand(hand,sign,mesh,map,normalMap,roughnessMap){
 const geo=new T.BufferGeometry(),pos=new T.Float32BufferAttribute(mesh.xyz,3)
 geo.setAttribute('position',pos)
 geo.setAttribute('uv',new T.Float32BufferAttribute(mesh.uv,2))
 function winding(list){
   const out=list.slice()
   if(sign<0)for(let i=0;i<out.length;i+=3)[out[i],out[i+2]]=[out[i+2],out[i]]
   return out
 }
 geo.setIndex(winding(mesh.index))
 // The scan splits vertices along UV islands. A bent wrist still has
 // one continuous surface across every one of those seams.
 const welds=new Map(),dorsum=new Float32Array(pos.count)
 for(let i=0;i<pos.count;i++){
   const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
   const key=x+','+y+','+z
   if(!welds.has(key))welds.set(key,[])
   welds.get(key).push(i)
   dorsum[i]=ramp(x,-12,3)*(1-ramp(-y,51,77))
 }
 geo.setAttribute('dorsum',new T.BufferAttribute(dorsum,1))
 geo.setAttribute('thumb',new T.BufferAttribute(Float32Array.from(dorsum,(_,i)=>mesh.weights[i*5]||0),1))
 const seams=[...welds.values()].filter(g=>g.length>1)
 const n=new T.Vector3(),sample=new T.Vector3()
 function surface(grip=0){
   geo.computeVertexNormals()
   const normal=geo.attributes.normal
   for(const group of seams){
     n.set(0,0,0)
     for(const i of group)n.add(sample.fromBufferAttribute(normal,i))
     n.normalize()
     for(const i of group)normal.setXYZ(i,n.x,n.y,n.z)
   }
   pads.update(grip)
 }
 const mat=new T.MeshStandardMaterial({map,normalMap,roughnessMap})
 const detail={value:0},flex={value:0},fabricGrip={value:0}
 mat.onBeforeCompile=shader=>{
   Object.assign(shader.uniforms,{handAge:detail,flex,fabricGrip})
   shader.vertexShader='uniform float flex, fabricGrip; attribute float tendon, dorsum; varying float backMask;\n'+shader.vertexShader
     .replace('#include <begin_vertex>',`
       #include <begin_vertex>
       float grasp=smoothstep(56.,106.,-position.y)*fabricGrip;
       transformed.y+=grasp*18.;
       transformed.x+=mix(flex,-1.42,grasp)*tendon;
       backMask=dorsum;
     `)
   shader.fragmentShader='uniform float handAge; varying float backMask;\n'+shader.fragmentShader
     .replace('#include <map_fragment>',`
        #include <map_fragment>
        vec3 grain=diffuseColor.rgb-diffuse*textureLod(map,vMapUv,2.6).rgb;
        vec3 base=diffuse*textureLod(map,vMapUv,3.6).rgb;
        vec2 uvSkin=floor(vMapUv*8192.);
        float pore=fract(61.83*sin(dot(uvSkin,vec2(3.27,5.73))))-.5;
        float nearSkin=1.-smoothstep(.8,3.,length(fwidth(vMapUv)*8192.));
        vec3 dorsal=base*(1.+.09*pore*nearSkin)+grain*.66;
        diffuseColor.rgb=max(vec3(.001),mix(diffuseColor.rgb+grain*handAge*.78,dorsal,backMask));
     `)
     .replace('#include <normal_fragment_maps>',`
        vec3 handSurface=normal;
        #include <normal_fragment_maps>
        normal=normalize(mix(normal,handSurface,backMask));
     `)
     .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,.71,backMask);
     `)
 }
 // The graft has its own axis in the neutral scan. Sharing the little
 // finger's axis would project its edge onto the entire additional pad.
 const axes=mesh.base?[...rays,['sixth',4,-51,-37,-11,-80,-42]]:rays
 const print=palmSurface(geo,mat,mesh.xyz,axes,sign)
 const flexWeights=new Float32Array(pos.count)
 geo.setAttribute('tendon',new T.BufferAttribute(flexWeights,1))
 const pads=fingerPads(geo)
 const skin=new T.Mesh(pads.geometry,mat)
 skin.userData.palmFlex=flex
 // Three's raycaster and the close-up lens must address the same point
 // that the vertex shader displays, including while taking off a coat.
 skin.getVertexPosition=(i,target)=>{
   const {position,tendon}=skin.geometry.attributes
   target.fromBufferAttribute(position,i)
   const grasp=ramp(-target.y,56,106)*fabricGrip.value
   target.y+=grasp*18
   target.x+=T.MathUtils.lerp(flex.value,-1.42,grasp)*tendon.getX(i)
   return target
 }
 skin.castShadow=skin.receiveShadow=true
 skin.userData.part='hand'
 hand.add(skin)
 const wrist=new T.Quaternion()
 let grip,last=0,hook,touching=false
 function hold(device,amount,touch){
   flex.value*=1-amount
   skin.userData.gripping=device.visible&&amount>.98
   if(!last&&!amount)return
   if(!touching&&!touch?.reach&&amount===last&&hook===hand.userData.crookedThumb&&wrist.equals(hand.quaternion))return
   touching=!!touch?.reach
   if(!grip||hook!==hand.userData.crookedThumb){
     hook=hand.userData.crookedThumb
     grip=handsetGrip(pos,mesh,device,sign,hook)
   }
   wrist.copy(hand.quaternion)
   if(hand.scale.z<0){wrist.x*=-1;wrist.y*=-1}
   grip(amount,wrist,touch)
   surface(amount)
   last=amount
 }
 function set(v,parts){
   print.update(v.palmSeed,v.handAge)
   grip=null;last=0
   const size=1+.14*v.hands
   hand.scale.set(size,size,hand.scale.z<0?-size:size)
   skin.userData.gripping=false
   mat.color.setRGB(...skinGrade(parts,v).rgb).multiplyScalar(2**(.9*v.handTone))
   const strength=surfaces[parts.texture][0]*(1+.7*v.handAge)*(1+.53*v.normal)
   mat.normalScale.set(strength,-strength)
   mat.roughness=1+.41*v.rough
   detail.value=v.handAge
   const {xyz}=mesh.source||mesh
   for(let i=0;i<(mesh.base??pos.count);i++){
     const x=xyz[i*3],y=xyz[i*3+1],z=xyz[i*3+2]
     const [a,b,c,bend]=shapeFingers(v,x,y,z,mesh.weights,i)
     const wrist=.145*(v.wristWidth??0)*Math.exp(-(y*y)/(33*33))
     pos.setXYZ(i,(a+wrist*x)*sign,b,c+wrist*z)
     flexWeights[i]=bend*sign
   }
   mesh.extend?.(pos,sign,flexWeights)
   geo.attributes.tendon.needsUpdate=true
   pos.needsUpdate=true
   surface()
 }
 return {set,hold,skin,flex,fabricGrip}
}
