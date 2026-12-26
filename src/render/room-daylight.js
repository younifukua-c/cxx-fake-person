import * as T from '/three/three.module.js'

const gold=new T.Color(0xffb863),clear=new T.Color(0xfff2ce),rain=new T.Color(0xb6d8f4)
const moon=new T.Color(0xa1caff),skyDay=new T.Color(0xd7eaff)
const direction=new T.Vector3(),normal=new T.Vector3()

// The glass, sash, window bounce and airborne dust share one opening.
// Sunlight sees through the pane. The mullions and shutters still cast shadows.
export function windowLight(a,mesh,source){
  mesh.castShadow=false
  mesh.computeBoundingBox()
  const span=mesh.boundingBox.getSize(new T.Vector3())
  const light=source(mesh,0x9acfff,62000,410)
  const centre=light.position.clone()
  light.position.add(new T.Vector3(0,12,29))
  const bloom=a.glow(mesh,centre.x,centre.y,centre.z+7,span.y*1.65,0xffedc4,.1)
  const halo=[0xff9366,0xffd28a,0x80e6bc,0x80baff].map((tint,i)=>
    a.glow(mesh,centre.x,centre.y+span.y*.25,centre.z+9,span.y*(1.7-i*.17),tint,0))
  const mist=new T.Mesh(new T.PlaneGeometry(1,1),new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
    uniforms:{across:{value:0},into:{value:0},tint:{value:new T.Color()},strength:{value:0}},
    vertexShader:`
      uniform float across,into;
      varying vec2 st;
      void main(){
        st=uv;
        vec3 q=position;
        q.x+=(1.-uv.y)*across;
        q.z+=(1.-uv.y)*into;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.);
      }`,
    fragmentShader:`
      varying vec2 st;
      uniform vec3 tint;
      uniform float strength;
      void main(){
        float edge=smoothstep(0.,.14,min(st.x,1.-st.x));
        float slat=smoothstep(.0,.16,abs(fract(st.x*4.+.5)-.5));
        float fade=pow(st.y,1.83)*smoothstep(0.,.15,1.-st.y);
        gl_FragColor=vec4(tint,edge*fade*strength*(.55+.45*slat));
        #include <colorspace_fragment>
      }`
  }))
  const reach=centre.y+span.y*.48-4
  mist.position.set(centre.x,reach/2+4,centre.z+6)
  mist.scale.set(span.x,reach,1)
  mist.frustumCulled=false
  mist.visible=false
  mesh.add(mist)
  const uniforms=mist.material.uniforms
  light.userData.daylight=sun=>{
    // Work in the window's tangent frame so a side window wakes up at
    // a different hour from the one above the kitchen sink.
    normal.set(0,0,1).transformDirection(mesh.matrixWorld)
    direction.set(sun.x,sun.y,sun.z)
    const facing=Math.max(0,-normal.dot(direction))
    const curtain=mesh.parent.userData.curtain??1
    const beam=sun.direct*facing*curtain
    halo.forEach((sprite,i)=>{
      if(!sprite)return
      const amount=sun.afterglow*facing*curtain
      sprite.visible=amount>.02
      if(!sprite.visible)return
      sprite.position.x=centre.x+span.x*sun.x*(.25-i*.018)
      sprite.material.opacity=.175*amount
    })
    const transmission=.17+.83*curtain
    const overcast=sun.level*(1-.35*sun.haze)*transmission
    light.intensity=7500*transmission+47000*overcast+29000*beam
    light.color.copy(rain).lerp(clear,beam).lerp(gold,beam*sun.amber)
    if(bloom){
      bloom.material.color.copy(light.color)
      bloom.material.opacity=overcast*.14+beam*.21
    }
    mist.visible=beam>.065
    if(!mist.visible)return
    const run=Math.min(290,reach/Math.max(.1,sun.y))
    uniforms.across.value=(normal.x*sun.z-normal.z*sun.x)*run/span.x
    uniforms.into.value=facing*run
    uniforms.tint.value.copy(clear).lerp(gold,sun.amber)
    uniforms.strength.value=beam*.16
  }
  return light
}

export function refreshShadow(key,x,z,scale,t,shadowTime,shadowInterval){
  // Stable zoom bands keep the shadows from crawling.
  const radius=scale>=2.25?1050:scale>=1.4?1450:2010
  const lens=key.shadow.camera
  const resized=lens.right!==radius
  if(resized){
    Object.assign(lens,{left:-radius,right:radius,bottom:-radius,top:radius})
    lens.updateProjectionMatrix()
  }
  key.shadow.autoUpdate=false
  key.shadow.needsUpdate=resized||!key.shadow.map||t-shadowTime>=shadowInterval||t<shadowTime||
    Math.abs(x-key.target.position.x)>180||Math.abs(z-key.target.position.z)>240
  return key.shadow.needsUpdate
}

// Keep the existing shadow camera centred and stabilized on its new axes.
export function moveSun(key,sky,amber,offset,horizontal,upright,sun,glass){
  if(!sun)return
  const {level,direct,haze}=sun
  offset.set(sun.x,Math.max(.22,sun.y),sun.z).normalize()
  if(!level)offset.set(-.38,.87,-.45).normalize()
  offset.multiplyScalar(2700)
  horizontal.crossVectors(key.shadow.camera.up,offset).normalize()
  upright.crossVectors(offset,horizontal).normalize()
  key.color.copy(clear).lerp(gold,sun.amber).lerp(rain,haze).lerp(moon,1-level)
  key.intensity=1.06*(1-level)+.38*level+direct*2.15
  sky.color.copy(moon).lerp(skyDay,level).lerp(rain,haze)
  sky.intensity=.77+level*(.76+.31*haze)
  amber.intensity=.32+.24*level
  glass.emissive.copy(moon).multiplyScalar(.055+level*(.57-.27*haze))
}
