import {sedges} from './estate-sedge.js'
import {meadowPoint,meadow} from './estate-soil.js'
import * as T from '/three/three.module.js'
import {depth,group,ground} from './estate-craft.js'
import {surface,loadSet} from './estate-surfaces.js'
import {pineStand} from './estate-grove.js'
import {noise} from './garden-craft.js'
import {footTrail,trailHeight,riverX} from '../core/valley-space.js'

const {sin,cos,abs}=Math
const {smoothstep}=T.MathUtils
const first=1650,end=riverX(1710)
const altitude=(x,y)=>{
  const side=y-trailHeight(x)
  const e=smoothstep(abs(side),90,544)*smoothstep(Math.min(x-first,end-x),0,357)
  const lift=side<0?101+62*sin(x*.004)+50*cos(x*.007):21
  return -2.7-5*smoothstep(x,end-65,end)+e*(lift+26*sin(.013*x+y*.022)+22*sin(.008*x-y*.034)+9*sin(x*.066+y*.043))
}
export function forestTrail(a,yard){
  const terrain=group(yard)
  terrain.name='Forest trail'
  const floor=meadow(a.surfaces.litter)
  const rng=noise(1920)
  const tuft=sedges(a),shrubs=noise(9006)
  const rubble=[],thickets=[]
  const count=14
  for(let strip=0;strip<count;strip++){
    const length=(end-first)/count
    const start=first+strip*length
    const segment=group(terrain)
    const land=new T.PlaneGeometry(length,3060/depth,30,133).rotateX(-Math.PI/2)
    land.translate(start+length/2,0,860/depth)
    const {position:p,uv}=land.attributes
    const color=[]
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i),y=z*depth
      const h=altitude(x,y)
      p.setY(i,h)
      meadowPoint(x,z,uv,i,color)
    }
    land.setAttribute('color',new T.Float32BufferAttribute(color,3))
    land.computeVertexNormals()
    const slab=new T.Mesh(land,floor)
    slab.receiveShadow=true;segment.add(slab)
    for(let n=0;n<24;n++){
      const center=start+shrubs()*length,side=shrubs()<.5?-1:1
      const offset=55+shrubs()**2*183
      for(let j=0;j<5;j++){
        const x=center+shrubs()*86-43
        const y=trailHeight(x)+side*(offset+shrubs()*38)
        tuft(segment,x,y,altitude(x,y),14+shrubs()*32)
      }
    }
    const trees=[]
    for(let n=0;n<62;n++){
      const x=start+rng()*length
      const side=n%3?-1:1
      const y=trailHeight(x)+side*((side<0?132:285)+rng()*768)
      const h=135+rng()*390
      if(side>0&&y-trailHeight(x)<h*.79+119||rng()<.3+.24*cos(x*.006+y*.01))continue
      trees.push([x,y,h,altitude(x,y)])
    }
    pineStand(a,segment,trees)
    for(let i=0;i<42;i++){
      const x=start+rng()*length,s=i%2?1:-1
      const y=trailHeight(x)+s*(94+rng()*226)
      const h=altitude(x,y)
      if(i%4===0)rubble.push([x,y,h,12+rng()*47])
      if(i%3===1)thickets.push([x,y,h,44+rng()*72])
    }
    for(let i=0;i<2;i++){
      const x=start+rng()*length
      const y=trailHeight(x)+(i%2?1:-1)*(111+rng()*140)
      const h=altitude(x,y)
      const log=group(segment,x,h+5,y/depth)
      log.rotation.y=rng()*1.5-.75
      const logLength=38+rng()*73
      a.rod(log,'wood',0x6b4c33,[-logLength/2,0,0],[logLength/2,4,0],7)
      a.rod(log,'wood',0x7e6044,[-9,0,0],[-19,7,-22],4)
      a.rod(log,'wood',0x7e6044,[6,1,0],[20,9,14],4)
      a.shade(log,0,0,logLength*1.38,41,-5)
    }
    if([1,5,10].includes(strip)){
      const lamp=ground(segment,start,trailHeight(start)-92)
      a.beam(lamp,'wood',0x98623c,0,95,0,12,195,13)
      a.beam(lamp,'wood',0x846348,0,185,20,9,9,60)
      a.rod(lamp,'iron',0x554137,[0,135,0],[0,184,33],5)
      a.lamp(lamp,0,147,42,.95)
    }
  }
  loadSet('rocks',set=>{
    for(const [x,y,h,r] of rubble)a.piece(terrain,set[1],'rocks',0xd7d7c2,x,h-4,y/depth,r,r*.88,r,0,x)
    a.flush()
  })
  loadSet('shrub',set=>{
    for(const [x,y,h,r] of thickets)a.piece(terrain,set[0],'shrub',0xdad593,x,h-3,y/depth,r,r,r,0,x)
    a.flush()
  })
  return [[1410,698],[1560,899],...footTrail]
}

// Vertex weights give the outer tread a broken grass border, plus two worn
// wheel lines. The diffuse, normal and roughness maps all meet at that edge.
export function trackSurface(){
  const track=surface('scree',{tint:0xe2ceb7,normal:1.02,rough:.68})
  track.transparent=true
  track.depthWrite=false
  track.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec2 wheel; varying vec2 worn;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      worn=wheel;
    `)
    shader.fragmentShader='varying vec2 worn;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float lanes=1.-smoothstep(.02,.18,abs(abs(worn.x)-.37));
      float edge=abs(worn.x)+.11*sin(worn.y*.036)+.05*sin(worn.y*.16+worn.x*8.);
      float grit=texture2D(map,vMapUv*1.74).r;
      diffuseColor.a*=1.-smoothstep(.46,1.,edge+.35*grit);
      diffuseColor.rgb*=.8+grit*.75+.19*sin(worn.y*.013)-lanes*.19;
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      roughnessFactor=max(.14,roughnessFactor-.19*lanes);
    `)
  }
  track.name='ForestPath'
  return track
}
