import * as T from '/three/three.module.js'

// A camera ray can leave the house through the front door, an open sash
// or the narrow transom above one. Use the solid plaster boxes themselves
// instead of a second plan with assumed openings.
const minTriangles=3000,edgeInset=2,pointsPerFrame=12000
const cover=new Set(['Family orchard','Forest trail','Rain meadow','Understory','Woodland grass',
  'Orchard wheelbarrow','Foothills','Lower pasture','Farm elm 1','Farm elm 2',
  'Perimeter','Well','Kitchen garden','Hayloft','Outhouse','Paddock'])

function visible(node){
  for(let p=node;p;p=p.parent)if(!p.visible)return false
  return true
}

function collectWalls(scene,yard){
  const walls=[],matrix=new T.Matrix4(),size=new T.Vector3()
  for(const root of scene.children){
    if(root===yard)continue
    root.traverse(mesh=>{
      if(!mesh.isInstancedMesh||mesh.material.name!=='plaster'||mesh.geometry.type!=='BoxGeometry')return
      const {width,height,depth}=mesh.geometry.parameters
      if(width!==1||height!==1||depth!==1||mesh.geometry.index?.count!==36)return
      mesh.updateWorldMatrix(true,false)
      for(let i=0;i<mesh.count;i++){
        mesh.getMatrixAt(i,matrix)
        matrix.premultiply(mesh.matrixWorld)
        const m=matrix.elements
        size.setFromMatrixScale(matrix)
        if(size.x<55||size.y<45||size.z<3||size.z>30)continue
        if(Math.abs(m[1])+Math.abs(m[4])+Math.abs(m[6])+Math.abs(m[9])>1e-5||
          Math.abs(m[0]*m[8]+m[2]*m[10])>1e-5*size.x*size.z)continue
        walls.push({mesh,index:i,version:mesh.instanceMatrix.version,parent:mesh.matrixWorld.clone(),
          x:m[12],y:m[13],z:m[14],c:m[0]/size.x,s:m[2]/size.x,
          half:size.x/2-edgeInset,height:size.y/2-edgeInset,thickness:size.z/2})
      }
    })
  }
  // Test the largest uninterrupted sheets first.
  return walls.sort((a,b)=>b.half*b.height-a.half*a.height)
}

function face(w,camera){
  const {mesh}=w,mat=mesh.material
  if(!visible(mesh)||!mat.visible||!mat.colorWrite||mat.transparent||!mat.depthWrite||mat.alphaTest||
    mat.alphaMap||mat.displacementMap||mat.clippingPlanes||!camera.layers.test(mesh.layers))return false
  mesh.updateWorldMatrix(true,false)
  if(!w.parent.equals(mesh.matrixWorld)||w.index>=mesh.count||w.version!==mesh.instanceMatrix.version)return false
  const eye=camera.position,dx=eye.x-w.x,dz=eye.z-w.z
  w.u=dx*w.c+dz*w.s
  w.v=eye.y-w.y
  w.d=dz*w.c-dx*w.s
  // Do not rely on a wall the camera's near plane might clip through.
  return Math.abs(w.d)>w.thickness+camera.near*3
}

// Perspective projection preserves convexity on the far side of a plane.
// Test both ends of each vertical box edge. Even one unproven corner keeps
// the complete batch, including its wind animation and alpha-tested tips.
function covered({min,max},wall){
  const {x,y,z,c,s,d,u,v,half,height}=wall
  for(let i=0;i<4;i++){
    const dx=(i&1?min.x:max.x)-x,dz=(i&2?min.z:max.z)-z
    const back=dz*c-dx*s
    if(d*back>=0)return false
    const t=d/(d-back)
    if(Math.abs(u+t*(dx*c+dz*s-u))>half||
      v+t*(min.y-y-v)<-height||v+t*(max.y-y-v)>height)return false
  }
  return true
}

function blocksOutside(yard){
  const entries=[]
  for(const root of yard.children){
    if(!cover.has(root.name))continue
    root.traverse(mesh=>{
      if(!mesh.isMesh||mesh.children.length||mesh.isSkinnedMesh||mesh.morphTargetInfluences||
         !mesh.material.isMaterial||mesh.material.displacementMap||mesh.material.isShaderMaterial)return
      const geometry=mesh.geometry
      const triangles=(geometry.index?.count??geometry.attributes.position.count)/3
      if(triangles*(mesh.instanceMatrix?.count??1)<minTriangles)return
      entries.push({mesh,box:new T.Box3()})
    })
  }
  return entries
}

function bounds(entry,flight,budget){
  const {mesh,box}=entry
  const {geometry,instanceMatrix,count}=mesh
  if(entry.version!==instanceMatrix?.version||entry.count!==count||entry.geometry!==geometry||
     entry.positions!==geometry.attributes.position.version){
    // Defer optional work on a cold load. An unmeasured batch is drawn in
    // full, so the first frame never has to scan all the trees and meadows.
    if(budget.left<=0)return
    // An instanced bound transforms eight corners per copy. Always let
    // the first pending batch finish, even when larger than one slice.
    budget.left-=1+(geometry.boundingBox?0:geometry.attributes.position.count)+(instanceMatrix?count*8:0)
    const source=mesh.isInstancedMesh?mesh:geometry
    if(mesh.isInstancedMesh||!source.boundingBox||entry.geometry===geometry)source.computeBoundingBox()
    entry.local=source.boundingBox.clone()
    entry.version=instanceMatrix?.version
    entry.count=count
    entry.geometry=geometry
    entry.positions=geometry.attributes.position.version
  }
  mesh.updateWorldMatrix(true,false)
  box.copy(entry.local).applyMatrix4(mesh.matrixWorld)
  if(mesh.material.userData.deciduous){
    // A detached leaf can descend all the way to the yard and is carried
    // by wind seen in previous frames, not just by this frame's gust.
    box.min.y=Math.min(-40,box.min.y)
    box.min.x-=flight;box.max.x+=flight
    box.min.z-=flight;box.max.z+=flight
  }
  return box.expandByScalar(96)
}

export function outdoorCulling(scene){
  const yard=scene.getObjectByName('Courtyard')
  const walls=yard?collectWalls(scene,yard):[],batches=yard?blocksOutside(yard):[]
  const hidden=[],active=[],budget={left:0}
  const view=new T.Frustum(),clip=new T.Matrix4()
  let last,windUntil=-Infinity
  function restore(){
    for(const mesh of hidden)mesh.visible=true
    hidden.length=0
  }
  function cull(camera,hero,shadow,t,air){
    restore()
    // The longest leaf flight plus its settling time is under eight seconds.
    if(t<last||air?.wind>0)windUntil=t+8
    last=t
    if(hero?.zone!=='hall'||!camera.isPerspectiveCamera||camera.parent||!walls.length)return
    camera.updateMatrixWorld()
    const flight=!air||!Number.isFinite(t)||t<windUntil?800:0
    view.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    active.length=0
    for(const w of walls)if(face(w,camera))active.push(w)
    const refresh=!shadow||shadow.needsUpdate||shadow.autoUpdate||!shadow.map
    budget.left=pointsPerFrame
    for(const entry of batches){
      const {mesh}=entry
      if(refresh&&mesh.castShadow||mesh.count===0||!visible(mesh))continue
      const box=bounds(entry,flight,budget)
      if(!box)continue
      // Three tests a sphere around a whole batch. A long line of grass
      // can span that sphere while its actual footprint is behind the eye.
      if(!view.intersectsBox(box)||active.some(w=>covered(box,w))){
        mesh.visible=false
        hidden.push(mesh)
      }
    }
  }
  cull.restore=restore
  return cull
}
