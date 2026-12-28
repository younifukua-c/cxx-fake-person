import * as T from '/three/three.module.js'
import {flightOf} from '../core/hand-state.js'
import {wetness} from '../core/cup-spill.js'
import {depth,smooth} from '../core/gait.js'
import {onEstate} from '../core/property-space.js'
import {leafBed} from '../core/yard-tracks.js'
import {locate,v} from './estate-craft.js'
import {grade,yardLevel} from './estate-grade.js'
import {noise} from './garden-craft.js'
import {fraction,lip,radius} from './enamel-cup.js'
import {flightPoint,throwGravity} from './toss-motion.js'

const {sin,cos,PI}=Math
const surfaceCache=new WeakMap()
const surfaces=new Set(['Woven rug','Tiled floor','En suite tile'])
const scale=.208,rim=(radius+1)*scale,halfCup=lip*scale/2
const tilt=t=>PI*.5*smooth(.04,.87,t)
const pourAt=amount=>.54-.34*amount

// Sample only the raised floor coverings, once per landing. The same point
// supports both the enamel lip and the water left behind after retrieval.
export function cupSurface(scene,item){
  const {zone,x,y}=item
  const saved=surfaceCache.get(item)
  if(saved&&saved.sceneId===scene.id&&saved.zone===zone&&saved.x===x&&saved.y===y)return saved
  const [u,w]=onEstate(zone,x,y)
  const point=locate({position:v()},u,w,grade(u,w,zone)).position
  const soil=zone==='yard'&&point.y===yardLevel
  if(soil)point.y+=leafBed(x,y,0)
  let spring=zone==='hall'?1:.43
  if(zone==='hall'){
    const covers=scene.children.filter(o=>surfaces.has(o.name))
    const ray=new T.Raycaster(point.clone().setY(4),v(0,-1,0),0,4)
    for(const cover of covers)cover.updateWorldMatrix(true,true)
    const hit=ray.intersectObjects(covers,true)[0]
    if(hit){
      // A mug bridges narrow grout lines. At a seam the point ray alone
      // hits the backing under the tiles, below the actual contact plane.
      const cover=hit.object.parent,rug=cover.name==='Woven rug'
      point.y=rug?hit.point.y:new T.Box3().setFromObject(cover).max.y
      spring=rug?.28:1.16
    }
  }
  const result={sceneId:scene.id,x,y,zone,point,spring,soil}
  surfaceCache.set(item,result)
  return result
}

// The pivot of the shared enamel vessel is at its foot. Roll about the
// body, rest on the reinforced rim, then right it as the hand closes.
export function fallenCup(scene,mug,cup,people,spring){
  const {root}=mug,flight=flightOf(cup)
  const pickup=cup.pickup?people.find(p=>p.id===cup.holder)?.cupProgress:0
  const right=smooth(.08,.31,pickup||0)
  const yaw=cup.fallenYaw
  mug.airborne=!!flight
  let angle=PI*.5*(1-right),amount=0,dirty=cup.dirty
  if(flight){
    const {elapsed,travel,duration,spill}=flight
    const t=Math.min(1,elapsed/travel)
    flightPoint(scene,flight,root.position,t)
    angle=tilt(t)
    if(t<1){
      dirty=!flight.clean
      if(spill){
        const full=fraction(spill)
        amount=full*(1-smooth(pourAt(full),.63,t))
      }
    }else{
      const stage=(elapsed-travel)/(duration-travel)
      const first=stage<.68
      const u=first?stage/.68:(stage-.68)/.32
      root.position.y+=4*u*(1-u)*(first?3.9:.76)*spring
      angle+=.16*sin(3*PI*stage)*(1-stage)*spring
    }
  }
  root.position.x-=halfCup*sin(angle)*sin(yaw)
  root.position.z-=halfCup*sin(angle)*cos(yaw)
  root.position.y+=rim*sin(angle)
  const turn=Math.atan2(sin(.47-yaw),cos(.47-yaw))
  root.rotation.set(angle,yaw+turn*right,0,'YXZ')
  mug.fill(amount,dirty,angle)
}

const spread=mark=>6+17*Math.sqrt(fraction(mark))

// Draw up to the raised binding. A single flat puddle straddling the rug
// otherwise floats over the boards or disappears underneath the pile.
function trimRug(scene,mark,mesh){
  const rug=scene.children.find(o=>o.name==='Woven rug')
  const pile=rug?.children.find(o=>o.geometry?.type==='PlaneGeometry')
  if(!pile)return
  mesh.scale.setScalar(spread(mark))
  mesh.updateMatrix()
  const local=new T.Matrix4().copy(pile.matrixWorld).invert().multiply(mesh.matrix)
  const p=v().applyMatrix4(local)
  const {width,height}=pile.geometry.parameters
  const x=width/2,z=height/2,dx=Math.abs(p.x)-x,dz=Math.abs(p.z)-z
  if(Math.abs(Math.max(dx,dz))>spread(mark)*1.8)return
  const sx=Math.sign(p.x),sz=Math.sign(p.z)
  const back=local.clone().invert(),pos=mesh.geometry.attributes.position
  for(let i=0;i<pos.count;i++){
    p.fromBufferAttribute(pos,i).applyMatrix4(local)
    if(Math.max(dx,dz)<=0){
      p.x=T.MathUtils.clamp(p.x,-x,x)
      p.z=T.MathUtils.clamp(p.z,-z,z)
    }else if(dx>dz)p.x=sx*Math.max(x+.02,sx*p.x)
    else p.z=sz*Math.max(z+.02,sz*p.z)
    p.applyMatrix4(back)
    pos.setXYZ(i,p.x,0,p.z)
  }
}

// The worn path and soil meet inside a single splash. Sample the actual
// wheel-rut triangles only after the footprint has moved appreciably.
function followRuts(pool,mark,r){
  if(Math.abs(r-pool.lastRadius)<.6)return
  pool.lastRadius=r
  const {geometry,rotation,position}=pool.mesh
  const pos=geometry.attributes.position,c=r*cos(rotation.y),s=r*sin(rotation.y)
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i)
    const bed=leafBed(mark.x+c*x+s*z,mark.y+(c*z-s*x)*depth,0)
    pos.setY(i,yardLevel+bed+.36-position.y)
  }
  pos.needsUpdate=true
  geometry.computeVertexNormals()
}

// Single mesh, soft irregular shore, wet rim and separated beads. Keep
// the floor texture visible through the stain as it dries.
function patch(scene,mark,poolState){
  const {point,spring,soil}=cupSurface(scene,mark)
  const rand=noise(mark.id),xyz=[],ink=[],index=[]
  const water=spring>.6
  function pool(x,z,r,n,phase){
    const first=xyz.length/3
    const rings=[[.01,.98],[.85,.88],[.95,1],[1,0]]
    if(soil&&n===64)rings.splice(1,0,[.22,.96],[.43,.94],[.64,.91])
    for(const [edge,alpha] of rings){
      for(let i=0;i<n;i++){
        const a=i*2*PI/n
        const w=r*edge*(1+.09*sin(a*3+phase)+.07*cos(a*5)+.06*cos(11*a+phase))
        xyz.push(x+cos(a)*w,0,z-sin(a)*w*.8)
        const shine=water&&edge===.95?.07+.09*cos(a):0
        ink.push(.014+shine,.029+shine,.033+shine,alpha)
      }
    }
    for(let i=0;i<n;i++){
      index.push(first,first+i,first+(i+1)%n)
      for(let row=0;row<rings.length-1;row++){
        const a=first+i+n*row,b=first+(i+1)%n+n*row
        index.push(a,a+n,b,b,a+n,b+n)
      }
    }
  }
  pool(0,0,1,64,rand()*PI*2)
  for(let i=0;i<17;i++){
    const a=rand()*2*PI,d=1+rand()*.55
    pool(cos(a)*d,sin(a)*d*.8,.024+rand()*.068,9,a)
  }
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(ink,4))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  const material=new T.MeshPhongMaterial({vertexColors:true,transparent:true,depthWrite:false,
    specular:water?0x9dbec4:0x152122,shininess:water?63:8,polygonOffset:true,polygonOffsetFactor:-1})
  const mesh=new T.Mesh(geometry,material)
  mesh.name='CupSpill_'+mark.id
  mesh.position.copy(point)
  mesh.position.y+=water?.22:.64
  mesh.rotation.y=rand()*PI
  mesh.receiveShadow=true
  if(mark.zone==='hall')trimRug(scene,mark,mesh)
  if(soil)poolState.lastRadius=-1
  scene.add(mesh)
  return mesh
}

function release(mesh){
  if(!mesh)return
  mesh.removeFromParent()
  mesh.dispose?.()
  mesh.material.dispose()
  mesh.geometry.dispose()
}

const capacity=24
function makeDrops(scene){
  const material=new T.MeshPhongMaterial({color:0x8abcca,shininess:95,specular:0xffffff,
    transparent:true,opacity:.76,depthWrite:false})
  const drops=new T.InstancedMesh(new T.SphereGeometry(1,8,6),material,capacity)
  drops.name='Cup splash'
  drops.frustumCulled=false
  drops.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(drops)
  return drops
}

// Trace parcels from the low edge of the tilted lip. Each lands slightly
// before or after the body, then splashes radially out of the wet patch.
function splash(scene,mark,flight,drops,yaw){
  const {elapsed,travel}=flight
  const {point,spring}=cupSurface(scene,mark)
  const amount=fraction(mark)
  const count=Math.ceil(capacity*Math.sqrt(amount))
  const start=pourAt(amount),range=spread(mark)
  const pos=v(),dest=v(),matrix=new T.Matrix4()
  drops.count=0
  for(let i=0;i<count;i++){
    const birth=start+(.63-start)*i/count
    const t=elapsed/travel,land=.93+.13*(i%7)/6
    if(t<birth)continue
    const a=i*2.39996,d=range*(.24+.37*(i%5)/4)
    dest.copy(point)
    dest.x+=d*sin(a)
    dest.z+=d*cos(a)
    let size=.68+.32*sin(17*i)
    if(t<land){
      const u=(t-birth)/(land-birth),angle=tilt(birth)
      pos.copy(point)
      flightPoint(scene,flight,pos,birth)
      const offset=halfCup*sin(angle)+rim*cos(angle)
      pos.x+=offset*sin(yaw)
      pos.z+=offset*cos(yaw)
      pos.y+=2*halfCup*cos(angle)
      pos.lerp(dest,u)
      pos.y+=.5*throwGravity*((land-birth)*travel)**2*u*(1-u)
    }else{
      const u=(elapsed-land*travel)/(.12+.07*(i%3)/2)
      if(u>=1)continue
      pos.copy(dest)
      pos.x+=u*range*.78*sin(a)
      pos.z+=u*range*.78*cos(a)
      pos.y+=4*u*(1-u)*(4+i%8)*spring
      size*=1-u
    }
    matrix.makeScale(size,size*1.67,size).setPosition(pos)
    drops.setMatrixAt(drops.count++,matrix)
  }
  drops.instanceMatrix.needsUpdate=true
  drops.visible=drops.count>0
}

export function wetFloor(scene){
  const pools=new Map()
  return life=>{
    const state=life.drinking
    const marks=state?.spills
    for(const [mark,pool] of pools){
      if(marks?.includes(mark))continue
      release(pool.mesh)
      release(pool.drops)
      pools.delete(mark)
    }
    if(marks)for(const mark of marks){
      if(!pools.has(mark)){
        const cup=state.cups.find(c=>c.id===mark.cupId)
        const flight=flightOf(cup)
        pools.set(mark,flight?.spill===mark?{flight,yaw:cup.fallenYaw}:{})
      }
      const pool=pools.get(mark),flight=pool.flight
      let size=1
      if(flight&&flight.elapsed<flight.duration){
        pool.drops??=makeDrops(scene)
        splash(scene,mark,flight,pool.drops,pool.yaw)
        size=smooth(.93,1.22,flight.elapsed/flight.travel)
        if(!size)continue
      }else if(flight){
        release(pool.drops)
        pool.flight=pool.drops=null
      }
      const mesh=pool.mesh??=patch(scene,mark,pool)
      const wet=wetness(mark,life.plan?.day,life.bodyMinute)
      const r=spread(mark)*Math.sqrt(size)*(.4+.6*wet)
      mesh.scale.set(r,1,r)
      if(pool.lastRadius!=null)followRuts(pool,mark,r)
      mesh.material.opacity=.6*Math.sqrt(wet)
    }
    return !!marks?.length
  }
}
