import * as T from '/three/three.module.js'
import {mergeGeometries} from '/three/utils/BufferGeometryUtils.js'

const {PI,cos,sin,tan,acos}=Math
const moduleSize=3.04,pressure=25*PI/180
const pitch=count=>count*moduleSize/2
const root=count=>pitch(count)-1.16*moduleSize
const involute=a=>tan(a)-a

// Common base pitch. Leave a little backlash on both flanks and blend the
// straight section below the base circle into the bottom of the tooth space.
function profile(count){
  const r=pitch(count),base=r*cos(pressure),tip=r+.9*moduleSize
  const floor=root(count),half=PI/(2*count)-.1/r
  const points=[]
  const at=(radius,angle)=>points.push(new T.Vector2(radius*cos(angle),radius*sin(angle)))
  const width=radius=>half+involute(pressure)-involute(acos(Math.min(1,base/radius)))
  for(let i=0;i<count;i++){
    const axis=i*2*PI/count
    at(floor,axis-PI/count)
    at(floor,axis-width(base)-.57/floor)
    at(floor+.18,axis-width(base)-.14/floor)
    at(floor+.55,axis-width(base))
    for(let j=0;j<=6;j++){
      const radius=base+(tip-base)*j/6
      at(radius,axis-width(radius))
    }
    at(tip,axis)
    for(let j=6;j>=0;j--){
      const radius=base+(tip-base)*j/6
      at(radius,axis+width(radius))
    }
    at(floor+.55,axis+width(base))
    at(floor+.18,axis+width(base)+.14/floor)
    at(floor,axis+width(base)+.57/floor)
  }
  return new T.Shape(points)
}

function bore(shape,r,x=0,y=0){
  const hole=new T.Path()
  hole.absarc(x,y,r,0,2*PI,true)
  shape.holes.push(hole)
}

function blank(shape,depth,cut){
  // Recess the bevel into the blank. Extruding outwards changes the tooth
  // thickness at the pitch circle and jams the pair as it turns.
  return new T.ExtrudeGeometry(shape,{
    depth:depth-2*cut,bevelSize:cut,bevelOffset:-cut,bevelThickness:cut,
    curveSegments:18,bevelSegments:2,steps:1
  }).translate(0,0,-depth/2+cut)
}

function turned(section){
  return new T.LatheGeometry(section.map(p=>new T.Vector2(...p)),64)
    .rotateX(PI/2).toNonIndexed()
}

// A darker oxide in the roots and bores, clean steel on the machined bevels.
function finish(geometry,top,edge,wall){
  const {position,normal}=geometry.attributes
  const rgb=new Float32Array(position.count*3)
  const face=new T.Color(top),lip=new T.Color(edge),side=new T.Color(wall)
  for(let i=0;i<position.count;i++){
    const z=normal.getZ(i)
    const color=z>.994?face:z>.17?lip:side
    color.toArray(rgb,i*3)
  }
  geometry.setAttribute('color',new T.BufferAttribute(rgb,3))
  return geometry
}

function wheel(count,large,material){
  const rim=root(count)-3.25,shaft=large?6.15:4.5,hub=shaft+(large?5.15:3.85)
  const depth=large?10:9
  const outline=profile(count)
  bore(outline,rim)
  const web=new T.Shape()
  web.absarc(0,0,rim+.24,0,2*PI,false)
  bore(web,hub-.9)
  if(large){
    const orbit=(rim+hub)/2
    for(let i=0;i<5;i++){
      const angle=(i+.33)*2*PI/5
      bore(web,3.03,orbit*cos(angle),orbit*sin(angle))
    }
  }
  const parts=[
    finish(blank(outline,depth,.54),0x8596a2,0xced8dd,0x44515b),
    finish(blank(web,5.6,.48),large?0x586976:0x536571,0xa7b9c0,0x2b343a),
    finish(turned([
      [shaft,-3.25],[shaft+.65,-4],[hub-.7,-4],[hub,-3.25],[hub,3.35],
      [hub-.8,4.3],[hub-.8,5.8],[hub-1.52,6.55],[shaft+1.32,6.55],
      [shaft+.84,6.18],[shaft+.42,6.18],[shaft,5.61],[shaft,-3.25]
    ]),large?0x949fa3:0xa46b33,large?0xe5edef:0xeac27b,0x33393c),
    finish(turned([
      [rim-1,2.7],[rim-.95,3.3],[rim-1.2,3.61],[rim-1.45,3.48],[rim-1.6,2.7]
    ]),0x8e9c9e,0xbac4c5,0x434747)
  ]
  const mesh=new T.Mesh(mergeGeometries(parts),material)
  mesh.name='Spur gear · '+count
  return mesh
}

// The radial sheen follows the camera while the lathe grooves and nicks
// stay in local space. A narrow reflected strip keeps the rims readable
// under the menu's three directional lights without a reflection texture.
function machinedSteel(){
  const metal=new T.MeshStandardMaterial({vertexColors:true,metalness:.48,roughness:.36})
  metal.onBeforeCompile=shader=>{
    const varyings='varying vec2 gearLocal, gearView;\n'
    shader.vertexShader=varyings+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      gearLocal=position.xy;
      gearView=(modelViewMatrix*vec4(position.xy,0.,0.)).xy;
    `)
    shader.fragmentShader=varyings+shader.fragmentShader.replace('#include <opaque_fragment>',`
      float radius=length(gearLocal);
      float cut=sin(6.9*radius+0.45*sin(radius*4.1));
      float scratches=sin(2.7*radius+0.12*gearLocal.y);
      float groove=(cut*.055+scratches*.038)*(1.-smoothstep(.26,.93,fwidth(radius)));
      vec2 ray=normalize(gearView);
      float stripe=pow(abs(dot(ray,vec2(-.83205,.55470))),9.);
      float glint=pow(abs(dot(ray,vec2(.58124,.81372))),16.);
      float face=smoothstep(.42,.86,normal.z);
      outgoingLight*=.78+groove*face;
      outgoingLight+=diffuseColor.rgb*(.06+face*(.08+.65*stripe+.26*glint));
      outgoingLight/=1.+outgoingLight*.42;
      #include <opaque_fragment>
    `)
  }
  return metal
}

export function makeGears(parent){
  const frame=new T.Group()
  const large=18,small=12,ratio=large/small,axis=.61,spacing=pitch(large)+pitch(small)
  const steel=machinedSteel()
  const driver=wheel(large,true,steel),follower=wheel(small,false,steel)
  driver.position.set(-14,-8.8,0)
  follower.position.copy(driver.position).add(new T.Vector3(spacing*cos(axis),spacing*sin(axis),0))
  frame.rotation.set(-.53,-.18,0)
  frame.add(driver,follower)
  parent.add(frame)
  // At zero one tooth points towards the middle of the opposite gear's gap.
  let last=null,angle=0,velocity=0
  function update(focus,time){
    const dt=last==null?0:Math.min(.07,Math.max(0,time-last))
    last=time
    const rate=focus>velocity/1.12?12:6.5
    velocity+=(1.12*focus-velocity)*(1-Math.exp(-rate*dt))
    angle+=velocity*dt
    driver.rotation.z=axis+angle
    follower.rotation.z=axis+PI+PI/small-angle*ratio
  }
  update(0,0)
  last=null
  return update
}
