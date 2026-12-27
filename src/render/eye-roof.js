import * as T from '/three/three.module.js'
import {depth,group} from './estate-craft.js'
import {wallHeight} from '../core/home-scale.js'
import {homeWindows} from '../core/home-windows.js'
import {primaryOutline} from '../core/primary-bath.js'
import {entrance} from './entry-bay.js'
import {upperLights} from './eye-transoms.js'
import {hearth} from '../core/hearth.js'

const eaves=[[20,217],[504,150],[947,92],[954,116],[1380,57],[1559,389],[1494,600],
  [1677,776],[1306,854],[1197,736],[150,938],[53,788],[67,611],[129,554]]

// Keep the underside on the true ceiling plane. A rectangular fill over
// the entire bounding box leaves a floating canopy above the side garden.
function slab(a,parent,outline,top){
  const corners=outline.map(([x,y])=>new T.Vector2(x,y/depth))
  const geo=new T.ExtrudeGeometry(new T.Shape(corners),{bevelEnabled:false,depth:14})
  const uv=geo.attributes.uv
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/324,uv.getY(i)/324)
  geo.rotateX(Math.PI/2)
  a.piece(parent,geo,'plaster',0xe7d7ba,0,top+14,0,1,1,1)
}

// The two wings have different bearings. Span actual supporting walls
// so no exposed beam crosses a partition, a transom or a ceiling rose.
function joists(a,cover,top){
  const frame=(name,[x,y,u,v],cross=false)=>{
    const root=group(cover,x,0,y/depth)
    root.name=name+' joists'
    root.rotation.y=-Math.atan2((v-y)/depth,u-x)-(cross?Math.PI/2:0)
    const c=Math.cos(root.rotation.y),s=Math.sin(root.rotation.y)
    const local=(a,b)=>[(a-x)*c-(b-y)/depth*s,(a-x)*s+(b-y)/depth*c]
    return (z,left,right)=>{
      const stop=([x1,y1,x2,y2])=>{
        const [a,b]=local(x1,y1),[u,v]=local(x2,y2)
        return a+(z-b)*(u-a)/(v-b)
      }
      // Seat the ends in the crown moulding (12 units from the wall axis).
      const lo=stop(left)+6,hi=stop(right)-6
      const count=Math.ceil((hi-lo)/510),w=(hi-lo)/count
      for(let i=0;i<count;i++){
        const mid=lo+w*(i+.5)
        a.beam(root,'wood',0x815536,mid,top-5,z,w,10,15)
        a.beam(root,'wood',0x603722,mid,top-1.5,z,w,3,19)
        a.beam(root,'wood',0x985b32,mid,top-9.5,z,w,2,16)
      }
    }
  }
  const lounge=frame('Lounge',hearth.wall,true)
  for(const along of [146,331,516])lounge(-along,hearth.wall,homeWindows.loungeWindow.wall)
  const kitchen=frame('Kitchen',homeWindows.kitchenWindow.wall)
  const pantry=[504,150,512,472]
  kitchen(169,pantry,[947,92,1014,220])
  kitchen(405,pantry,[1014,220,1170,366])
  kitchen(710,[654,441,852,544],[1170,366,1171,483])
}

function attic(a,front,top){
  // The hipped slate, attic window and flue on the original south wall
  // already share roof-local coordinates. Lift them once, never the sash.
  const lift=top-wallHeight+23
  for(const name of ['Hipped roof','Chimney stack']){
    const frame=a.scene.getObjectByName(name)?.parent
    if(frame&&frame!==a.scene)frame.position.y+=lift
  }
  const [x,y,u,v]=homeWindows.loungeWindow.wall
  const width=Math.hypot(u-x,(v-y)/depth)
  const course=lift/8,siding=a.surfaces.clapboard?'clapboard':'wood'
  const wall=(p,x,z,width,tint)=>{
    for(let i=0;i<8;i++)
      a.beam(p,siding,tint,x,wallHeight+course*(i+.5),z,width,course+.8,4,-.15)
    a.beam(p,'wood',0xded5b9,x,wallHeight+3,z+1,width,7,8)
  }
  const openings=upperLights.filter(w=>w.facade)
  for(let i=0;i<8;i++){
    const h=wallHeight+course*(i+.5)
    const run=(lo,hi)=>a.beam(front,siding,0x93a1a1,(lo+hi)/2,h,18,hi-lo,course+.8,4,-.15)
    let cursor=0
    for(const {x,width,low,high} of openings){
      if(h+course/2<=low||h-course/2>=high)continue
      run(cursor,x-width/2)
      cursor=x+width/2
    }
    run(cursor,width)
  }
  a.beam(front,'wood',0xded5b9,width/2,wallHeight+3,19,width,7,8)
  for(let i=0;i<8;i++){
    const y=wallHeight+lift+6.5+i*13
    a.beam(front,siding,0x879696,551,y,13,354*(1-i/8),13.8,4,-.154)
  }
  const bay=group(front,entrance.x,0,entrance.z)
  bay.rotation.y=entrance.yaw
  wall(bay,1340-entrance.x,9,408,0x89999b)
  for(let i=0;i<8;i++)a.beam(bay,siding,0x798788,1340-entrance.x,303+lift+12*i,
    2,2*(402-303-12*i-6.5)*226/107,12.5,5,-.14)
  // Continue the old downpipes to grade when raising the eaves.
  for(const px of [21,width-21]){
    a.rod(front,'iron',0x625e58,[px,5,30],[px,lift+24,30],8)
    a.rod(front,'iron',0x625e58,[px,6,30],[px,1,57],8)
  }
}

// The old front roof reached only to the sitting room. Close the north
// wing and en suite with pitched planes, keeping the kitchen windows clear.
function hip(a,parent,edges,ridges,top){
  const coords=[],uv=[]
  const point=([x,y,rise=0])=>new T.Vector3(x,top+14+rise,y/depth)
  const ridge=ridges.map(point)
  const tri=(A,B,C)=>{
    const right=B.clone().sub(A).normalize()
    const normal=right.clone().cross(C.clone().sub(A))
    if(normal.lengthSq()<1e-6)return
    const along=normal.clone().normalize().cross(right)
    for(const p of normal.y>0?[A,B,C]:[A,C,B]){
      coords.push(p.x,p.y,p.z)
      uv.push(p.dot(right)/215,p.dot(along)/215)
    }
  }
  for(let i=0;i<edges.length;i++){
    const j=(i+1)%edges.length
    const A=point(edges[i]),B=point(edges[j]),C=ridge[j],D=ridge[i]
    tri(A,B,C);tri(C,D,A)
    const centre=A.clone().lerp(B,.5)
    a.beam(parent,'wood',0x58392a,centre.x,centre.y-7,centre.z,A.distanceTo(B)+12,18,30,
      0,-Math.atan2(B.z-A.z,B.x-A.x))
    a.rod(parent,'iron',0x64666a,A.toArray(),D.toArray(),5)
    if(C.distanceTo(D)>1)a.rod(parent,'iron',0x64666a,D.toArray(),C.toArray(),9)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(coords,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.computeVertexNormals()
  a.piece(parent,geo,'slate',0x8d8e8d,0,0,0,1,1,1)
}

export function closeRoof(a,parent,front,top){
  const cover=group(parent)
  cover.name='Interior ceiling'
  slab(a,cover,eaves,top)
  slab(a,cover,primaryOutline,top)
  joists(a,cover,top)
  attic(a,front,top)
  const roof=group(parent)
  roof.name='North roof'
  const west=[317,406,171],east=[1236,267,171]
  hip(a,roof,[...eaves.slice(0,7),[62,647],[129,554]],
    [west,west,east,east,east,east,east,west,west],top)
  const a1=[-120,336,85],a2=[-80,440,85]
  hip(a,roof,primaryOutline,[a1,a1,a2,a2],top)
}

// Draw the horizon behind the yard, never as a hittable object. The fog
// colour matches the horizon as sunlight fades and rain scatters the sun.
export function openSky(scene){
  const uniforms={
    horizon:{value:new T.Color()},zenith:{value:new T.Color()},
    sun:{value:new T.Vector3()},strength:{value:0}
  }
  const sky=new T.Mesh(new T.SphereGeometry(1,24,16),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms,
    vertexShader:`
      varying vec3 direction;
      void main(){
        direction=position;
        gl_Position=(projectionMatrix * vec4(mat3(viewMatrix)*position,1.)).xyww;
      }`,
    fragmentShader:`
      varying vec3 direction;
      uniform vec3 sun, horizon, zenith;
      uniform float strength;
      void main(){
        vec3 ray=normalize(direction);
        float light=max(0.,dot(ray,sun));
        vec3 color=mix(horizon,zenith,pow(max(ray.y,0.),.58));
        color+=strength*vec3(1.,.84,.66)*(.3*pow(light,40.)+smoothstep(.99994,.99999,light));
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }))
  sky.name='Distant sky'
  sky.raycast=()=>{}
  sky.frustumCulled=false
  sky.renderOrder=300
  scene.add(sky)
  const day=new T.Color(0xc1dbee),cloud=new T.Color(0x9baab3),dusk=new T.Color(0xffc286)
  const blue=new T.Color(0x487cad),storm=new T.Color(0x73818d)
  return (sun,darkness=0)=>{
    const haze=sun?.haze??0,level=sun?.level??1-darkness
    uniforms.horizon.value.set(0x192935).lerp(day,level).lerp(cloud,haze*level).lerp(dusk,(sun?.amber??0)*level)
    uniforms.zenith.value.set(0x07111e).lerp(blue,level).lerp(storm,haze*level)
    uniforms.sun.value.set(sun?.x??0,sun?.y??1,sun?.z??0).normalize()
    uniforms.strength.value=sun?.direct??0
    scene.fog?.color.copy(uniforms.horizon.value)
  }
}
