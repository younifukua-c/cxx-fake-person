import * as T from '/three/three.module.js'
import {depth} from './estate-craft.js'
import {noise} from './garden-craft.js'
import {lawnSites} from '../core/plant-sites.js'
import {preparePlants} from '../core/plant-index.js'
import {attachLawn} from './plant-stands.js'

// Sample the same raised track mesh as the wet road shader. Work in the
// yard frame, before the isometric projection and without a gameplay seed.
export function trackSampler(geometry){
  const {position:p,wear}=geometry.attributes
  const {width,height,widthSegments:n,heightSegments:m}=geometry.parameters
  const x0=p.getX(0),z0=p.getZ(0)
  return (x,z)=>{
    const u=(x-x0)*n/width,v=(z-z0)*m/height
    if(u<0||u>n||v<0||v>m)return {path:0,pool:0,y:-3}
    const i=Math.round(v)*(n+1)+Math.round(u),path=wear.getX(i)
    return {path,pool:path*T.MathUtils.smoothstep(wear.getY(i),.32,.78),y:Math.max(-3,p.getY(i))}
  }
}

export const impressions=10

// A new step must have a swing phase. A planted foot maintains pressure
// without spawning more spray. Reuse slots only after the boot releases.
export function solePressure(sample){
  const events=new WeakMap()
  const tracks=Array.from({length:impressions},()=>new T.Vector4(0,0,0,0))
  const axes=tracks.map(()=>new T.Vector4())
  const slots=tracks.map(()=>({last:-Infinity,land:-Infinity}))
  let now=0
  function tick(t){
    now=t
    for(let i=0;i<tracks.length;i++){
      const slot=slots[i],age=t-slot.last
      if(age<0)slot.last=slot.land=-Infinity
      tracks[i].z=slot.force*(1-T.MathUtils.smoothstep(age,.045,1.33))||0
    }
  }
  function press(boot,x,z,lift,yaw,width,length,wet){
    let info=events.get(boot)
    if(!info){
      info={slot:-1,air:false}
      events.set(boot,info)
    }
    if(lift>Math.max(5,length*.18)){
      info.air=true
      info.slot=-1
      return
    }
    if(info.slot<0&&lift>Math.max(2.2,length*.078))return
    let i=info.slot
    if(i<0||slots[i].owner!==boot||now-slots[i].last>.2||
      Math.hypot(tracks[i].x-x,tracks[i].y-z)>length*.61){
      i=0
      for(let k=1;k<slots.length;k++)if(slots[k].last<slots[i].last)i=k
      info.slot=i
      const ground=sample(x,z)
      Object.assign(slots[i],{owner:boot,land:now,x,z,y:ground.y,
        spray:wet&&info.air?Math.max(0,ground.pool*.86+ground.path*.14)*Math.sqrt(wet):0})
      info.air=false
    }
    const slot=slots[i]
    slot.last=now
    slot.force=1-T.MathUtils.smoothstep(lift,1,length*.21)
    tracks[i].set(x,z,slot.force,yaw)
    axes[i].set(Math.cos(yaw),Math.sin(yaw),1/(width*.84),1/(length*.68))
  }
  return {tracks,axes,tick,press,slots}
}

// Small, fading contact shadow in crushed grass or damp grit. No decals
// are saved and no trace can be queried as a story clue.
export function footResponse(yard,pressure){
  const patch=new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),
    new T.ShaderMaterial({transparent:true,depthWrite:false,
      vertexShader:`varying vec2 q;
        void main(){
          q=uv*2.-1.;
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
        }`,
      fragmentShader:`varying vec2 q;
        void main(){
          float mask=1.-smoothstep(.25,1.,dot(q,q));
          gl_FragColor=vec4(.014,.012,.006,mask*.38);
          #include <colorspace_fragment>
        }`}),impressions)
  patch.name='Sole pressure'
  const spray=new T.InstancedMesh(new T.SphereGeometry(1,4,3),
    new T.MeshBasicMaterial({color:0xbad6d7,transparent:true,opacity:.56,depthWrite:false}),impressions*12)
  spray.name='Foot spray'
  for(const mesh of [patch,spray]){
    mesh.frustumCulled=false;mesh.count=0
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    yard.add(mesh)
  }
  const rng=noise(3034),m=new T.Matrix4(),s=new T.Vector3()
  const seeds=Array.from({length:12},()=>[rng()*6.28,.33+.67*rng(),.4+rng()*.6])
  return t=>{
    patch.count=spray.count=0
    for(let i=0;i<impressions;i++){
      const {x,y:z,z:force,w:yaw}=pressure.tracks[i]
      if(force<.02)continue
      const slot=pressure.slots[i],axes=pressure.axes[i]
      s.set(2.3/axes.z,1,2.18/axes.w).multiplyScalar(Math.sqrt(force))
      m.makeRotationY(yaw).scale(s).setPosition(x,slot.y+.78,z)
      patch.setMatrixAt(patch.count++,m)
      const age=t-slot.land
      if(age<0||age>.32||slot.spray<.12)continue
      for(const [angle,speed,size] of seeds){
        const j=age/(.18+.14*speed)
        if(j>1)continue
        const r=10+j*(10+speed*23),a=angle+yaw
        const h=j*(1-j)*(27+speed*49)*Math.sqrt(slot.spray)
        const w=size*(1-j)*1.7*Math.sqrt(slot.spray)
        m.makeScale(w,w*(1.3+Math.abs(j-.5)),w).setPosition(slot.x+Math.cos(a)*r,slot.y+1+h,slot.z+Math.sin(a)*r)
        spray.setMatrixAt(spray.count++,m)
      }
    }
    patch.instanceMatrix.needsUpdate=spray.instanceMatrix.needsUpdate=true
  }
}

function blades(rand){
  const positions=[],rgb=[],index=[]
  for(let i=0;i<7;i++){
    const a=rand()*6.28,c=Math.cos(a),s=Math.sin(a),r=rand()*9
    const h=8+rand()*13,w=.54+rand()*.59,bend=rand()*7+1
    const base=positions.length/3
    // A folded blade has a curved spine, a brighter lip and a tapering tip.
    for(const [t,l] of [[0,-1],[0,1],[.42,-.81],[.42,.81],[.76,-.47],[.76,.47],[1,0]]){
      const d=r+bend*t*t,lip=w*l,lean=t**3*bend*.16
      positions.push(c*d-s*lip,t*h+.33*lip-lean,s*d+c*lip)
      const k=.26+.74*t+.085*l
      rgb.push(k*(.79+.28*t),k,k*(1-.35*t))
    }
    index.push(base,base+1,base+2,base+1,base+3,base+2,base+2,base+3,base+4,
      base+4,base+3,base+5,base+4,base+5,base+6)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  geo.setIndex(index)
  geo.computeVertexNormals()
  return geo
}

export function growVerge(yard,sample){
  preparePlants()
  const rand=noise(7703),geo=blades(rand),matrix=new T.Matrix4()
  const material=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.78})
  const mat=new T.Color(),scale=new T.Vector3()
  // Preserve the seed stream across cell boundaries. Build exactly the
  // required number of instances and let the camera cull each patch.
  const patches=new Map()
  lawnSites((site,size,yaw,hue,sat,lum,base)=>{
    const {x,y}=site,z=y/depth
    matrix.makeRotationY(yaw).scale(scale.set(1,size,1)).setPosition(x,base-.6,z)
    mat.setHSL(hue,sat,lum,T.SRGBColorSpace)
    const key=Math.floor(x/360)+','+Math.floor(z/360)
    if(!patches.has(key))patches.set(key,{poses:[],colours:[],ids:[]})
    const {poses,colours,ids}=patches.get(key)
    ids.push(site.id)
    matrix.toArray(poses,poses.length)
    mat.toArray(colours,colours.length)
  },sample)
  for(const {poses,colours,ids} of patches.values()){
    const grass=new T.InstancedMesh(geo,material,poses.length/16)
    grass.name='Rain meadow'
    grass.receiveShadow=true
    grass.instanceMatrix.array.set(poses)
    grass.instanceColor=new T.InstancedBufferAttribute(new Float32Array(colours),3)
    grass.computeBoundingSphere()
    grass.boundingSphere.radius+=28
    attachLawn(yard,grass,ids)
    yard.add(grass)
  }
  return material
}
