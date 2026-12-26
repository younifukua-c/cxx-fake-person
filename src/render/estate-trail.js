import {sedges} from './estate-sedge.js'
import {meadowPoint,meadow} from './estate-soil.js'
import * as T from '/three/three.module.js'
import {depth,group,ground} from './estate-craft.js'
import {surface,loadSet} from './estate-surfaces.js'
import {altitude,trailGrid} from '../core/terrain.js'
import {noise} from './garden-craft.js'
import {footTrail,trailHeight} from '../core/valley-space.js'
import {trailSections,trailSedges} from '../core/valley-plants.js'
import {attachPlant} from './plant-stands.js'

const {west:first,east:end,north,south,cols,rows}=trailGrid
export function forestTrail(a,yard){
  const terrain=group(yard)
  terrain.name='Forest trail'
  const floor=meadow(a.surfaces.litter)
  const rng=noise(1920)
  const tuft=sedges(a)
  const rubble=[],thickets=[]
  const count=trailSections
  const groups=Array.from({length:count},()=>[])
  trailSedges((site,strip,y,h)=>groups[strip].push({site,y,h}))
  for(let strip=0;strip<count;strip++){
    const length=(end-first)/count
    const start=first+strip*length
    const segment=group(terrain)
    const land=new T.PlaneGeometry(length,(south-north)/depth,cols/count,rows).rotateX(-Math.PI/2)
    land.translate(start+length/2,0,(north+south)/2/depth)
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
    for(const {site,y,h} of groups[strip]){
      const {stem,shadow}=tuft(segment,site.x,y,h,site.height)
      attachPlant(yard,site,stem)
      attachPlant(yard,site,shadow)
    }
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
