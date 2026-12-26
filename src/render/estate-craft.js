import * as T from '/three/three.module.js'
import {depth} from '../core/gait.js'
import {vertical} from './actor-contacts.js'
import {noise,paint,v,group} from './garden-craft.js'
import {surface,timberForms,finishSurface} from './estate-surfaces.js'

export {v,group,depth,vertical}
// World Z is unforeshortened. A raised object and its floor anchor must
// still project to the same pointer coordinates through the orthographic lens.
export function locate(node,x,screenY,h=0){
  node.position.set(x,h,(screenY+vertical*h)/depth)
  return node
}
export const ground=(parent,x,y)=>locate(group(parent),x,y)
export const project=p=>[p.x,p.z*depth-p.y*vertical]

// Dense scans can fill a small patch. Branches spread over much greater
// distances, so keep them in wider batches to limit the number of draws.
const lowCover=new Set(['rocks','grass','shrub','sedge','oat'])
const woodland=new Set(['fir','bark','leaf','underLeaf','autumn','foliage','bentGrass','outcrop','paperBark'])
function landscapeBatches(kind,geo,list){
  const dense=lowCover.has(kind)
  if(!dense&&!woodland.has(kind))return [list]
  const minSpan=dense?350:850
  const minTriangles=dense?8000:5000
  const triangles=(geo.index?.count??geo.attributes.position.count)/3
  const batches=[]
  function split(items){
    if(items.length<2||!dense&&items.length*triangles<minTriangles){
      batches.push(items)
      return
    }
    // Read final local transforms at flush time. Limbs and roots compose
    // their matrices after piece() returns, often starting at the origin.
    let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity
    for(const {matrix} of items){
      const x=matrix.elements[12],z=matrix.elements[14]
      x0=Math.min(x0,x);x1=Math.max(x1,x)
      z0=Math.min(z0,z);z1=Math.max(z1,z)
    }
    const dx=x1-x0,dz=z1-z0
    // Sparse scans can span the whole estate despite their low triangle
    // count. Avoid sending their empty middle to both camera and shadow.
    const span=items.length*triangles<minTriangles?minSpan*2:minSpan
    if(Math.max(dx,dz)<span){
      batches.push(items)
      return
    }
    const axis=dx>dz?12:14,mid=dx>dz?(x0+x1)/2:(z0+z1)/2
    const low=[],high=[]
    for(const item of items)(item.matrix.elements[axis]<mid?low:high).push(item)
    split(low)
    split(high)
  }
  split(list)
  return batches
}

function stoneBlock(variant){
  const geo=new T.BoxGeometry(1,1,1,3,3,3)
  const {position:p,normal:n,uv}=geo.attributes
  for(let i=0;i<p.count;i++){
    const a=v().fromBufferAttribute(p,i)
    const b=a.clone().clampScalar(-.165,.165)
    const axis=a.sub(b).normalize()
    const chip=Math.sin(variant*13+b.x*29+b.y*14+b.z*7)
    const radius=.058+.018*chip
    b.multiplyScalar((.5-radius)/.165).addScaledVector(axis,radius)
    b.z+=chip*.014
    uv.setXY(i,variant*.351+uv.getX(i)*.41,variant*.237+uv.getY(i)*.228)
    p.setXYZ(i,b.x,b.y,b.z)
    n.setXYZ(i,axis.x,axis.y,axis.z)
  }
  return geo
}

export function estateCraft(scene){
  const rng=noise(1741),loader=new T.TextureLoader(),tiles=new Map()
  function tile(name,x=1,y=1){
    const key=name+'/'+x+'/'+y
    if(tiles.has(key))return tiles.get(key)
    const map=loader.load('/art/garden/'+name+'.webp')
    map.wrapS=map.wrapT=T.RepeatWrapping
    map.repeat.set(x,y)
    map.anisotropy=4
    if(!name.endsWith('normal'))map.colorSpace=T.SRGBColorSpace
    tiles.set(key,map)
    return map
  }
  const board=timberForms(),paintedBoard=timberForms(true)
  const soft=paint(128,c=>{
    const g=c.createRadialGradient(64,64,0,64,64,64)
    for(const [r,a] of [[0,1],[.12,.66],[.32,.32],[.6,.11],[1,0]])g.addColorStop(r,'rgba(255,255,255,'+a+')')
    c.fillStyle=g;c.fillRect(0,0,128,128)
  })
  const phong=options=>new T.MeshPhongMaterial(options)
  const surfaces={
    wood:surface('oak',{normal:1.12,rough:.78}),
    tiles:surface('tile',{tint:0x7b9abe,normal:1.1,rough:.61}),
    stone:finishSurface('stone'),iron:finishSurface('iron'),slate:finishSurface('slate'),
    brass:finishSurface('brass'),glaze:finishSurface('glaze'),bark:finishSurface('bark'),
    earth:surface('soil',{normal:1,rough:.94}),
    matte:finishSurface('plaster'),
    foliage:phong({map:tile('leaf'),color:new T.Color(4.9,2.34,12.6),side:T.DoubleSide,
      specular:0x212c1e,shininess:12}),
    bulb:new T.MeshBasicMaterial(),
    shadow:new T.MeshBasicMaterial({color:0x160f0f,transparent:true,depthWrite:false,map:soft,opacity:.95})
  }
  const box=new T.BoxGeometry(),ashlar=Array.from({length:5},(_,i)=>stoneBlock(i)),ball=new T.SphereGeometry(1,12,8)
  const tube=new T.CylinderGeometry(.5,.5,1,8),groundShade=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2)
  const bins=new Map()
  // Batch each independently moving assembly. A gate leaf, a crop and
  // its stake can move without rebuilding a single static wall.
  function piece(parent,geo,kind,color,x,y,z,w,h,d,rx=0,ry=0,rz=0){
    const mat=surfaces[kind]
    const key=parent.id+'-'+geo.id+'-'+mat.id
    if(!bins.has(key))bins.set(key,{parent,geo,mat,kind,list:[]})
    const q=new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz,'YXZ'))
    const matrix=new T.Matrix4().compose(v(x,y,z),q,v(w,h,d))
    bins.get(key).list.push({matrix,color:new T.Color(color),base:parent.userData.windBase})
    return matrix
  }
  let grain=0,course=0
  function beam(p,k,c,x,y,z,w,h,d,...rotation){
    const oak=k==='wood'
    const painted=k==='paintedSiding'
    const shape=k==='stone'?ashlar[course++%ashlar.length]:
      painted?paintedBoard(w,h,d,grain++):oak&&Math.max(w,h,d)>48?board(w,h,d,grain++):box
    const tint=oak?new T.Color(c).lerp(new T.Color(0xffd4b5),.26).multiplyScalar(2.1):c
    return piece(p,shape,k,tint,x,y,z,w,h,d,...rotation)
  }
  const oval=(p,k,c,...dims)=>piece(p,ball,k,c,...dims)
  function rod(p,k,c,a,b,d){
    const path=v(...b).sub(v(...a)),center=v(...a).addScaledVector(path,.5)
    const length=path.length()
    return piece(p,tube,k,c,0,0,0,1,1,1).compose(center,
      new T.Quaternion().setFromUnitVectors(v(0,1,0),path.normalize()),v(d,length,d))
  }
  function shade(p,x,z,w,d,y=.6){
    return piece(p,groundShade,'shadow',0xffffff,x,y,z,w,1,d)
  }
  function flush(){
    for(const {parent,geo,mat,kind,list} of bins.values()){
      for(const batch of landscapeBatches(kind,geo,list)){
        let shape=geo
        if(batch.some(o=>o.base!=null)){
          // A batch can straddle a hillside. Give each instance its own
          // ground level so that roots do not travel with the crown.
          shape=new T.BufferGeometry()
          shape.setIndex(geo.index)
          for(const [name,attr] of Object.entries(geo.attributes))shape.setAttribute(name,attr)
          shape.setAttribute('windBase',new T.InstancedBufferAttribute(Float32Array.from(batch,o=>o.base??0),1))
        }
        const mesh=new T.InstancedMesh(shape,mat,batch.length)
        batch.forEach(({matrix,color},i)=>{
          mesh.setMatrixAt(i,matrix)
          mesh.setColorAt(i,color)
          matrix.onInstance?.(mesh,i)
        })
        mesh.receiveShadow=!mat.isMeshBasicMaterial
        mesh.castShadow=mesh.receiveShadow&&kind!=='windowGlass'&&kind!=='innerPane'
        parent.add(mesh)
      }
    }
    bins.clear()
  }
  function glow(p,x,y,z,r,color=0xffa845,opacity=.42){
    const o=new T.Sprite(new T.SpriteMaterial({map:soft,color,transparent:true,depthWrite:false,
      blending:T.AdditiveBlending,opacity}))
    o.scale.set(r,r,1)
    o.position.set(x,y,z)
    p.add(o)
    return o
  }
  const cap=new T.CylinderGeometry(3,15,9,8),round=new T.CylinderGeometry(1,1,1,16)
  const hook=new T.TorusGeometry(4,1,6,20)
  function lamp(p,x,y,z,r=1){
    const metal=0x423225
    const frame=group(p,x,y,z)
    frame.scale.setScalar(r)
    for(const h of [-16,14]){
      piece(frame,round,'iron',metal,0,h,0,13,3,13)
      piece(frame,round,'iron',0xb17c41,0,h+2,0,12,1,12)
    }
    for(let i=0;i<6;i++){
      const x=Math.sin(i*1.047)*10,z=Math.cos(i*1.047)*10
      rod(frame,'iron',metal,[x,-15,z],[x,15,z],1.55)
    }
    piece(frame,cap,'iron',metal,0,20,0,1,1,1)
    piece(frame,hook,'iron',metal,0,28,0,1,1,1)
    oval(frame,'bulb',0xffeaaf,0,0,0,9,17,9)
    rod(frame,'iron',metal,[0,32,0],[0,36,0],2)
    glow(frame,0,6,14,263,0xff8832,.66)
    glow(frame,0,8,14,87,0xffd273,.91)
    const light=new T.PointLight(0xffb766,158000*r*r,525*r)
    light.position.set(x,y-10*r,z+24*r)
    p.add(light)
    return light
  }
  return {scene,rng,beam,oval,rod,shade,flush,piece,tile,glow,lamp,surfaces}
}
