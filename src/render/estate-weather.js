import * as T from '/three/three.module.js'
import {paint,noise} from './garden-craft.js'
import {depth,vertical} from './estate-craft.js'
import {W,H} from './lens.js'
import {houseLights} from './house-lights.js'
import {windowLight} from './room-daylight.js'
import {skylightReturns} from './eye-daylight.js'
import {dampPaving} from './well-apron.js'

// Find the real pane batches (the same glass is used for bottles) and the
// two unlit task fixtures. Use their local frames, never camera coordinates.
function roomLight(a){
  const windows=[],tasks=[]
  a.scene.traverse(mesh=>{
    if(!mesh.isInstancedMesh)return
    if(mesh.material===a.surfaces.windowGlass&&mesh.geometry.type==='BoxGeometry')
      windows.push(mesh)
    if(mesh.material===a.surfaces.bulb&&mesh.count===1){
      for(let p=mesh.parent;p;p=p.parent){
        if(p.name==='Farmhouse kitchen'||p.name==='Washstand'){
          // The old save keys came from the projected light positions.
          tasks.push([mesh,p.name==='Washstand'?'lamp:1358:231:139':'lamp:781:57:131'])
          break
        }
      }
    }
  })
  function source(mesh,color,power,range){
    const light=new T.PointLight(color,power,range)
    mesh.computeBoundingBox()
    mesh.boundingBox.getCenter(light.position)
    mesh.add(light)
    return light
  }
  for(const [mesh,id] of tasks){
    const lamp=source(mesh,0xffcf90,11900,175)
    lamp.userData.id=id
    lamp.position.add(new T.Vector3(0,-10,15))
  }
  // Approximate the diffuse return from the pale prep area. This stays
  // with the island as the cook passes, never with the camera or actor.
  const island=a.scene.getObjectByName('Butcher block')
  if(island){
    const bounce=new T.PointLight(0xffd6a7,15300,244)
    bounce.position.set(-46,212-island.position.y,59)
    island.add(bounce)
  }
  return windows.map(mesh=>windowLight(a,mesh,source))
}

// Keep the light uniforms constant while moving between the house and yard.
// A fading slot stays at the old fixture until dark, never between two lamps.
export function estateLamps(a,eyes=false){
  const {scene}=a
  const windows=roomLight(a)
  if(eyes)windows.push(...skylightReturns(scene))
  const sources=[]
  scene.traverse(o=>{
    if(o.isSprite&&o.material.blending===T.AdditiveBlending&&o.material.opacity>.6)
      o.material.opacity*=.57
    if(!o.isPointLight)return
    o.layers.disable(0)
    sources.push({bulb:o,at:new T.Vector3(),rank:0,assigned:false,window:windows.includes(o)})
  })
  const slots=Array.from({length:Math.min(10,sources.length)},()=>{
    const light=new T.PointLight(0,0)
    scene.add(light)
    return {light,source:null,fade:0}
  })
  let last=-1
  function update(x,y,t,darkness,scale,sun){
    const snap=last<0||t<last||t-last>.5
    const delta=snap?1:Math.min(.45,(t-last)*6)
    last=t
    const wide=1-T.MathUtils.smoothstep(scale,.6,1.8)
    const halfWidth=W*.5/scale,halfHeight=H*.5/scale
    for(const s of sources){
      const bulb=s.bulb
      if(s.window){
        if(sun)bulb.userData.daylight(sun)
        else bulb.intensity=62000-darkness*49400
      }
      s.rank=Infinity
      let p=bulb
      // Removing the roof for a sightline hides the bulb itself. Its
      // switch and the pool on the stairs still work from either side.
      while(p&&(p.visible||p===s.cutawayRoot))p=p.parent
      if(p||s.off||!bulb.intensity)continue
      // The kitchen and table lights are parented to movable furniture.
      const at=bulb.getWorldPosition(s.at)
      const dx=at.x-x,dy=at.z*depth-at.y*vertical-y
      // Include the lit ground, not just the pixel occupied by the bulb.
      // In a wide view doorway lanterns matter more than a tiny table lamp.
      const outside=Math.hypot(Math.max(0,Math.abs(dx)-halfWidth),Math.max(0,Math.abs(dy)-halfHeight))
      const range=bulb.distance*(.18+.31*wide)
      const centre=Math.hypot(dx,dy*1.38)*(.45-.33*wide)
      s.rank=outside+centre-range-(s.assigned?31:0)+(s.window?55+100*darkness:0)
    }
    sources.sort((a,b)=>a.rank-b.rank)
    for(let i=0;i<sources.length;i++)sources[i].wanted=i<slots.length&&Number.isFinite(sources[i].rank)
    let next=0
    for(const slot of slots){
      const {light,source}=slot
      if(source&&!source.wanted){
        slot.fade=Math.max(0,slot.fade-delta)
        if(!slot.fade){
          source.assigned=false
          slot.source=null
        }
      }
      if(!slot.source){
        while(next<slots.length&&sources[next].assigned)next++
        if(next<slots.length&&sources[next].wanted){
          slot.source=sources[next++]
          slot.source.assigned=true
        }
      }
      const active=slot.source
      if(!active){light.intensity=light.userData.spill=0;continue}
      const {at,bulb,wanted}=active
      if(wanted)slot.fade=Math.min(1,slot.fade+delta)
      light.position.copy(at)
      light.color.copy(bulb.color)
      // Diffusing lantern glass softens the near field. Normalize at the
      // deck below the lamp so passing faces do not flare up while the
      // boards and the reflection retain their original illumination.
      const reach=bulb.distance
      light.distance=reach*1.1
      const power=bulb.intensity
      const spill=reach>150?1.06/(1+power/(3.6*reach*reach)):1
      const diffuse=.78*T.MathUtils.smoothstep(reach,400,525)
      light.decay=bulb.decay-diffuse
      light.userData.spill=power*spill*T.MathUtils.smoothstep(slot.fade,0,1)
      light.intensity=light.userData.spill/Math.pow(.52*reach,diffuse)
    }
  }
  return {update,prepare:houseLights(a,sources),lights:slots.map(s=>s.light)}
}

// Lamp reflections break up in the shallow depressions of the dirt track.
export function rainFinish(a,lamps,wet={value:1}){
  if(a.surfaces.apron)dampPaving(a.surfaces.apron,wet)
  const {earth,litter,road}=a.surfaces
  const lights=lamps??[]
  if(!lamps)a.scene.traverse(o=>{
    if(o.isPointLight&&o.intensity>30000)lights.push(o)
  })
  const positions=lights.map(o=>{
    const p=o.getWorldPosition(new T.Vector3())
    return new T.Vector3(p.x,p.z,Math.max(p.y+21,30))
  })
  const powers=lights.map(o=>o.intensity/145000)
  const clay=earth.map,clayNormal=earth.normalMap,fallen=litter.map
  road.onBeforeCompile=shader=>{
    shader.uniforms.rainWet=wet
    shader.uniforms.clay={value:clay}
    shader.uniforms.clayNormal={value:clayNormal}
    shader.uniforms.litterMap={value:fallen}
    shader.uniforms.litterTint={value:litter.color}
    shader.uniforms.litterRepeat={value:fallen.repeat}
    shader.uniforms.lanternPositions={value:positions}
    shader.uniforms.lanternPowers={value:powers}
    // Keep lamp falloff per vertex. Only the small-scale breakup is per pixel.
    shader.vertexShader=`
      attribute vec2 wear;
      attribute vec2 litterCoord;
      varying vec2 track;
      varying vec2 leafUV;
      uniform vec2 litterRepeat;
      varying float gleam;
      uniform float rainWet;
      uniform vec3 lanternPositions[${lights.length}];
      uniform float lanternPowers[${lights.length}];
    `+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      track=wear;
      leafUV=litterCoord*litterRepeat;
      gleam=0.;
      if(rainWet!=0.){
        vec3 pathPos=(modelMatrix*vec4(transformed,1.)).xyz;
        for(int i=0;i<${lights.length};i++){
          if(lanternPowers[i]!=0.){
            vec3 bulb=lanternPositions[i];
            vec2 q=(pathPos.xz-bulb.xy-vec2(0.,bulb.z*1.39))/vec2(25.+bulb.z*.14,145.);
            gleam+=exp(-dot(q,q))*.97*lanternPowers[i];
          }
        }
      }
    `)
    shader.fragmentShader=`
      varying vec2 track;
      varying vec2 leafUV;
      varying float gleam;
      uniform float rainWet;
      uniform sampler2D clay;
      uniform sampler2D clayNormal;
      uniform sampler2D litterMap;
      uniform vec3 litterTint;
    `+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 mudUV=vMapUv*.63;
      vec3 earth=texture2D(clay,mudUV).rgb;
      vec3 leaves=texture2D(litterMap,leafUV).rgb*litterTint;
      float grain=texture2D(clay,vMapUv*vec2(.29,.41)).r;
      float mottling=clamp((grain-.067)*7.+(earth.r-.07)*2.,-.48,.48);
      float usePath=smoothstep(.16,.91,track.x+mottling*.37);
      float pool=rainWet*usePath*smoothstep(.47,.79,track.y-mottling*.53);
      float grit=.035+.39*smoothstep(.32,.82,.72-track.y*.47+mottling);
      vec3 mud=earth*vec3(1.32,1.77,2.19);
      vec3 trackColor=mix(mud,diffuseColor.rgb,grit);
      diffuseColor.rgb=mix(leaves,trackColor*(1.-pool*.45),usePath);
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=mix(.86,.74-pool*.37,usePath);
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      vec3 dirtN=texture2D(clayNormal,mudUV).xyz*2.-1.;
      dirtN.xy*=.75-.6*pool;
      normal=normalize(mix(tbn*dirtN,normal,grit*(1.-pool)));
    `).replace('#include <opaque_fragment>',`
      if(rainWet!=0.){
        float ripple=texture2D(clay,vMapUv*vec2(1.35,5.7)).r;
        float shimmer=smoothstep(.41,.68,normal.z+2.6*(ripple-.061));
        outgoingLight+=pool*(.13+shimmer)*(vec3(.012,.02,.026)+vec3(.17,.075,.024)*gleam);
      }
      #include <opaque_fragment>
    `)
  }
  return ()=>lights.forEach((o,i)=>{
    if(lamps){
      const p=o.position
      positions[i].set(p.x,p.z,Math.max(p.y+21,30))
    }
    const spill=o.userData.spill??o.intensity
    powers[i]=o.visible&&o.distance>300&&o.color.r>o.color.b?spill/145000:0
  })
}

export function forestMist(yard){
  const rng=noise(3457)
  const haze=paint(256,c=>{
    for(let i=0;i<140;i++){
      const x=64+rng()*128,y=74+rng()*106,r=16+44*rng()
      const g=c.createRadialGradient(x,y,0,x,y,r)
      g.addColorStop(0,'rgba(255,255,255,.22)');g.addColorStop(1,'rgba(255,255,255,0)')
      c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r)
    }
  })
  const clouds=[]
  for(let i=0;i<20;i++){
    const sprite=new T.Sprite(new T.SpriteMaterial({map:haze,color:i<15?0x91b8c4:0xb3bcae,transparent:true,opacity:.16,depthWrite:false}))
    sprite.scale.set(700+rng()*550,210+rng()*280,1)
    const x=i<15?685+(i%5)*250:-810+180*(i-15)
    sprite.position.set(x,105+rng()*143,i<15?180+Math.floor(i/5)*125:1320+rng()*460)
    yard.add(sprite)
    clouds.push({sprite,x,z:sprite.position.z})
  }
  let last,dx=0,dz=0
  return (t,wet=0,wind)=>{
    const dt=Math.min(.2,Math.max(0,t-(last??t)))
    last=t
    dx+=dt*(wind?.x??0)*19
    dz+=dt*(wind?.y??0)*19
    clouds.forEach(({sprite,x,z},i)=>{
      // Wrap a passing wisp only while it is fully transparent.
      const u=(dx+i*271+600)%1200,v=(dz+i*187+600)%1200
      const tx=(u+1200)%1200-600,tz=(v+1200)%1200-600
      sprite.position.x=x+tx
      sprite.position.z=z+tz
      sprite.material.opacity=(.41+.59*wet)*(i<15?.095:.085)*
        (1-T.MathUtils.smoothstep(Math.max(Math.abs(tx),Math.abs(tz)),355,600))
    })
  }
}
