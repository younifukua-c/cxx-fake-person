import * as T from '/three/three.module.js'
import {showLeaves} from './leaf-master.js'
import {scanBitmap} from './scan-bitmap.js'

// Keep the same UVs, colour space, normal strength and lighting as the base
// scan. Never replace a prop's packed AO/roughness/metal map with grey data.
const packed=new Set(['cask','grass','rocks','oldbrick','pine-sprig'])
const sets=new Set(['oak','tile','road','duff','hide','masonry','siding','broadleaf','bark','thatch','rug',
  'orchard-bark-brown','orchard-bark-sakura','lime','soil','forged','flax','pome-apple','pome-pear',
  'white-pine','oak-bark','meadow','pebbles','scree','hearthrock','saddle','veneer','limewash',...packed])
const fields=['map','normalMap','roughnessMap','aoMap','metalnessMap','bumpMap','emissiveMap','displacementMap']
function channels(name){
  if(name==='oldbrick')return ['diff','nor_gl','arm','disp']
  if(name==='pome-pear')return ['diff']
  if(name==='broadleaf')return ['diff','nor_gl']
  return ['diff','nor_gl',packed.has(name)?'arm':'rough']
}
const path='/art/estate/'
const prefix=path+'detail/'
function match(texture){
  const key=texture?.name?.match(/^\/art\/estate\/(?:detail\/)?([\w-]+)-diff\.webp$/)?.[1]
  return key==='orchard-leaf'||key==='woodland-leaf'?'broadleaf':key
}
const active=new WeakMap()
const point=new T.Vector3()
// Offset by less than 1/100 pixel even at 8K. A ray on the exact seam
// of a symmetric mesh can otherwise miss both adjacent triangles.
const pick=new T.Raycaster(),center=new T.Vector2(1e-6,-1e-6)
const sphereWorld=new T.Sphere()
const instance=new T.Matrix4(),projection=new T.Matrix4(),blade=new T.Vector3()
const clip=new T.Matrix4()
const flatPlane=new T.Plane(new T.Vector3(0,0,1),0)
const soilPlane=new T.Plane(),soilPoint=new T.Vector3(),local=new T.Vector3()
function flatHit(ray,object){
  soilPlane.copy(flatPlane).applyMatrix4(object.matrixWorld)
  if(!ray.intersectPlane(soilPlane,soilPoint))return
  const {width,height}=object.geometry.parameters
  object.worldToLocal(local.copy(soilPoint))
  if(Math.abs(local.x)>width/2||Math.abs(local.y)>height/2)return
  return {object,point:soilPoint,distance:ray.origin.distanceTo(soilPoint)}
}
const botanical=new Set(['pome-apple','pome-pear','orchard-bark-brown','orchard-bark-sakura','white-pine','oak-bark'])
const boundsVersions=new WeakMap()
function currentBounds(object){
  if(!object.isInstancedMesh){
    if(!object.geometry.boundingSphere)object.geometry.computeBoundingSphere()
    return object.geometry.boundingSphere
  }
  // The moving forest reuses instance slots as the camera moves. Three's
  // raycast reuses an old bounding sphere until explicitly recomputed.
  const version=object.instanceMatrix.version
  const saved=boundsVersions.get(object)
  if(!object.boundingSphere||saved?.version!==version||saved?.count!==object.count){
    object.computeBoundingSphere()
    boundsVersions.set(object,{version,count:object.count})
  }
  return object.boundingSphere
}
function leafCoverage(object,limit){
  // Orchard instances are single blades. Woodland instances are crowns
  // with many blades, so their trunk origins can be far outside the view.
  const points=object.geometry.attributes.position
  const perTree=points.count>1000?24:1
  const step=Math.max(1,Math.ceil(object.count*perTree/384))
  let total=0
  for(let i=0;i<object.count;i+=step){
    object.getMatrixAt(i,instance)
    clip.multiplyMatrices(projection,object.matrixWorld).multiply(instance)
    for(let j=0;j<perTree;j++){
      if(perTree===1)blade.set(0,0,0)
      else blade.fromBufferAttribute(points,Math.floor((j+.5)*points.count/perTree))
      blade.applyMatrix4(clip)
      if(Math.abs(blade.x)<.4&&Math.abs(blade.y)<.5&&blade.z>=-1&&blade.z<=limit){
        total+=perTree===1?Math.min(step,5):4
        if(total>=128)return total
      }
    }
  }
  return total
}
function visibleSet(renderer,scene,camera,previous){
  // Use the actual culled draw list. Hidden rooms, clipped foliage and
  // shadow-only meshes must never cause a texture request.
  const list=renderer.renderLists.get(scene,0)
  let chosen,soil,score=Infinity
  const materials=new Set(),near=[],canopy=[]
  pick.setFromCamera(center,camera)
  for(const {object,material} of list.transparent?list.opaque.concat(list.transparent):list.opaque){
    const name=match(material.map)
    if(!sets.has(name)||object.count===0)continue
    materials.add(material)
    if(object.userData.flatSoil){
      soil=flatHit(pick.ray,object)
      continue
    }
    if((name==='broadleaf'||name==='pine-sprig')&&object.isInstancedMesh){
      canopy.push({object,name})
      if(name==='pine-sprig')continue
    }
    const sphere=currentBounds(object)
    point.copy(sphere.center).applyMatrix4(object.matrixWorld).project(camera)
    const size=sphere.radius*object.matrixWorld.getMaxScaleOnAxis()
    const distanceZ=camera.isPerspectiveCamera?
      -sphereWorld.copy(sphere).applyMatrix4(object.matrixWorld).center.applyMatrix4(camera.matrixWorldInverse).z:0
    if(camera.isPerspectiveCamera&&distanceZ+size<camera.near)continue
    const radius=camera.isPerspectiveCamera?size*camera.projectionMatrix.elements[5]/Math.max(camera.near,distanceZ):
      size*2/(camera.top-camera.bottom)
    if(radius<.05&&name!=='pome-apple'&&name!=='pome-pear')continue
    // A batch centre may be far from the actual board under the lens.
    // A single hi-res trunk or raised field can exceed the batch threshold.
    // Restrict the larger budget to single meshes crossing the centre ray.
    const cost=(object.geometry.index?.count??object.geometry.attributes.position.count)*(object.count??1)
    const detailed=material.displacementMap||botanical.has(name)||name==='duff'||name==='meadow'
    const budget=detailed&&!object.isInstancedMesh?210000:90000
    if(cost<budget&&pick.ray.intersectsSphere(sphereWorld.copy(sphere).applyMatrix4(object.matrixWorld)))near.push(object)
    const distance=Math.hypot(point.x*1.78,point.y)
    if(distance>radius+1.15)continue
    // A landscape-wide batch shouldn't beat a barrel at the cursor.
    const d=Math.max(0,distance-radius*.45)+Math.min(1,distance)*.31+
      Math.max(0,radius-1)*.035+.022/radius-(previous===name ? .11 : 0)
    if(d<score){score=d;chosen=name}
  }
  let hit=pick.intersectObjects(near,false)[0]
  if(soil&&(!hit||soil.distance<hit.distance))hit=soil
  const direct=match(hit?.object.material.map)
  // The fruit and branch have their own detailed silhouettes. A nearby
  // leaf cluster should only mask the background seen through its gaps.
  if(botanical.has(direct))return {chosen:direct,materials}
  if(canopy.length){
    projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
    const limit=hit?point.copy(hit.point).applyMatrix4(projection).z:1
    // Render-list order changes as trees enter the view. Count both
    // canopies before choosing the one 8K set allowed to be resident.
    const coverage={broadleaf:0,'pine-sprig':0}
    for(const {object,name} of canopy)coverage[name]+=leafCoverage(object,limit)
    const dominant=coverage.broadleaf>=coverage['pine-sprig']?'broadleaf':'pine-sprig'
    if(coverage[dominant]>=20){
      const hold=coverage[previous]>=20&&coverage[previous]*1.14>=coverage[dominant]
      return {chosen:hold?previous:dominant,materials}
    }
  }
  return {chosen:direct??chosen,materials}
}

// Keep the directional shadow projection stable within each zoom band.
// Only allocate the larger depth target for a real high-resolution view.
export function focusShadows(shadow,width){
  const size=width>=6000?4096:2048
  if(shadow.mapSize.x===size)return
  shadow.map?.dispose()
  shadow.map=null
  shadow.mapSize.set(size,size)
  shadow.normalBias=size===4096 ? .32 : .52
  shadow.radius=size===4096?2.2:1.55
  shadow.needsUpdate=true
}
async function decode(url,size,signal,height=size){
  const r=await fetch(url,{signal})
  if(!r.ok)throw Error(url+' '+r.status)
  const opts={imageOrientation:'flipY',colorSpaceConversion:'none',premultiplyAlpha:'none'}
  if(size<8192)Object.assign(opts,{resizeWidth:size,resizeHeight:height,resizeQuality:'high'})
  const image=await scanBitmap(await r.blob(),opts,signal)
  if(image.width!==size||image.height!==height){
    image.close()
    throw Error('Unexpected scan dimensions '+url)
  }
  return image
}

export function detailCache(read=decode){
  const restore=new Map(),clones=new Map(),sources=new Map(),retry=new Map()
  const leaves=new Set()
  const bearing=new T.Quaternion()
  let lastTurn
  let pending,first,live,controller,lastDraw,retirement
  let chain=Promise.resolve()
  function release(){
    controller?.abort()
    clearTimeout(retirement)
    for(const m of leaves)showLeaves(m)
    leaves.clear()
    for(const [m,original] of restore)Object.assign(m,original)
    for(const t of clones.values())t.dispose()
    for(const src of sources.values())src.data.close()
    restore.clear();clones.clear();sources.clear()
    live=undefined
  }
  function apply(materials){
    for(const m of materials){
      if(match(m.map)!==live.name)continue
      if(live.name==='broadleaf'){
        const maps=[]
        for(const field of ['diff','nor_gl']){
          const file='broadleaf-'+field+'.webp',source=sources.get(path+file)
          if(!source)break
          if(!clones.has(field)){
            const texture=new T.Texture()
            texture.source=source
            texture.name=prefix+file
            if(field==='diff')texture.colorSpace=T.SRGBColorSpace
            texture.anisotropy=8
            texture.flipY=false
            texture.needsUpdate=true
            clones.set(field,texture)
          }
          maps.push(clones.get(field))
        }
        if(maps.length===2){showLeaves(m,...maps);leaves.add(m)}
        continue
      }
      if(!restore.has(m))restore.set(m,Object.fromEntries(fields.filter(f=>m[f]).map(f=>[f,m[f]])))
      for(const [f,base] of Object.entries(restore.get(m))){
        const canonical=base.name.replace(prefix,path)
        const src=sources.get(canonical)
        if(!src)continue
        if(!clones.has(base)){
          // Texture.clone increments the base source version. Copy the
          // sampler and UV transform without dirtying the base GPU upload.
          const t=new T.Texture()
          for(const k of ['mapping','channel','wrapS','wrapT','magFilter','minFilter','anisotropy','colorSpace','rotation'])t[k]=base[k]
          for(const k of ['offset','repeat','center','matrix'])t[k].copy(base[k])
          // The existing pear UVs address only the 1792 px skin island.
          // At full resolution sample that rectangle in the original atlas.
          if(live.name==='pome-pear'){
            t.repeat.setScalar(1792/8192)
            t.offset.set(5760/8192,1-(3584+1792)/8192)
          }
          t.matrixAutoUpdate=base.matrixAutoUpdate
          t.source=src
          t.name=canonical.replace(path,prefix)
          t.flipY=false
          t.needsUpdate=true
          clones.set(base,t)
        }
        m[f]=clones.get(base)
      }
    }
  }
  async function stream(name,size,signal){
    for(const id of channels(name)){
      if(signal.aborted)return
      const slot=name==='rug'&&id!=='diff'?'flax':name
      const file=slot+'-'+id+'.webp'
      const image=await read(prefix+file,size,signal,slot==='plaid'?size/2:size)
      if(signal.aborted){image.close();return}
      sources.set(path+file,new T.Source(image))
      // Give the renderer time between successive channel uploads.
      await new Promise(resolve=>setTimeout(resolve,100))
    }
  }
  function update(name,size,materials,now){
    const key=name&&name+'@'+size
    if(pending!==key){pending=key;first=now}
    if(!key){
      // Tolerate a gap in the canopy, but release full scans after a
      // sustained zoom-out even if another material never takes focus.
      if(live&&now-first>=1200)release()
      return
    }
    if(live?.key===key){
      clearTimeout(retirement)
      const complete=sources.size===channels(name).length
      retirement=setTimeout(release,complete?8000:30000)
      apply(materials)
      return
    }
    if(now-first<350||now<retry.get(key))return
    release()
    live={name,key,size}
    controller=new AbortController()
    const {signal}=controller
    // On a cold or software renderer the first render can outlast the
    // regular idle timeout. Leave time for the in-flight decode to finish.
    retirement=setTimeout(release,30000)
    chain=chain.then(()=>stream(name,size,signal)).catch(e=>{
      if(signal.aborted)return
      console.warn('Estate detail',e.message)
      retry.set(key,performance.now()+60000)
      release()
    })
  }
  function draw(renderer,scene,camera,scale,now){
    if(camera.isPerspectiveCamera){
      // Keep the resident scan while panning. Don't raycast the whole
      // canopy or start another decode for every object swept past.
      if(lastTurn===undefined)bearing.copy(camera.quaternion)
      else if(1-Math.abs(bearing.dot(camera.quaternion))>.000008){
        bearing.copy(camera.quaternion)
        lastTurn=now
        pending=undefined
      }
      lastTurn??=-Infinity
      if(now-lastTurn<120)return
    }
    if(now-lastDraw<320)return
    lastDraw=now
    const width=renderer.domElement.width
    if(scale<1.95&&width<6000)return update(null,0,[],now)
    const {chosen,materials}=visibleSet(renderer,scene,camera,live?.name)
    const fibreCloseUp=chosen==='thatch'&&camera.isPerspectiveCamera&&camera.zoom>=1.45
    const size=width>=6000||scale>=4.6||fibreCloseUp?8192:4096
    const retained=live&&live.name===chosen?Math.max(live.size,size):size
    update(chosen,Math.min(retained,renderer.capabilities.maxTextureSize),materials,now)
  }
  return {draw,update,release}
}

export function estateDetail(renderer,scene,camera,scale){
  if(typeof createImageBitmap!=='function'||!renderer.renderLists)return
  if(!active.has(scene))active.set(scene,detailCache())
  active.get(scene).draw(renderer,scene,camera,scale,performance.now())
}
