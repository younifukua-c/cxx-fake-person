import * as T from '/three/three.module.js'
import {inPrimaryBath} from '../core/primary-bath.js'
import {bathroomPassage} from '../core/wash-layout.js'
import {depth} from '../core/country-space.js'
import {reflectEyeBody} from './eye-body.js'

// The wooden frames share a 64 × 82 opening. Sit just in front of the
// original enamel so the ordinary surface can take over at a distance.
const glass=13.16,halfX=32,halfY=41,reach=300
const steps=[256,512,1024,1536,2048]
function resolution(size,previous){
  if(size>=previous*.52&&size<=previous*1.08)return previous
  return steps.find(n=>n>=size)??steps.at(-1)
}

// Clip in frame coordinates. At 12× the visible region can lie wholly
// inside the glass, with none of its four corners inside the screen.
function aperture(frame,camera,canvas){
  const vp=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse)
  vp.multiply(frame.matrixWorld)
  const frustum=new T.Frustum().setFromProjectionMatrix(vp)
  let poly=[[-halfX,-halfY],[halfX,-halfY],[halfX,halfY],[-halfX,halfY]]
    .map(([x,y])=>new T.Vector3(x,y,glass))
  for(const plane of frustum.planes){
    const output=[]
    let a=poly.at(-1),from=plane.distanceToPoint(a)
    for(const b of poly){
      const to=plane.distanceToPoint(b)
      if((from<0)!==(to<0))output.push(a.clone().lerp(b,from/(from-to)))
      if(to>=0)output.push(b)
      a=b;from=to
    }
    if(output.length<3)return
    poly=output
  }
  const local=new T.Box3().setFromPoints(poly)
  const screen=new T.Box3().setFromPoints(poly.map(v=>v.applyMatrix4(vp)))
  const w=(screen.max.x-screen.min.x)*.5*canvas.width
  const h=(screen.max.y-screen.min.y)*.5*canvas.height
  if(w<8||h<8)return
  // Leave an overscan margin during pans between rate-limited updates.
  const dx=(local.max.x-local.min.x)*.24,dy=(local.max.y-local.min.y)*.24
  const left=Math.max(-halfX,local.min.x-dx),right=Math.min(halfX,local.max.x+dx)
  const low=Math.max(-halfY,local.min.y-dy),high=Math.min(halfY,local.max.y+dy)
  return {left,right,low,high,width:w*(right-left)/(local.max.x-local.min.x),
    height:h*(high-low)/(local.max.y-local.min.y)}
}

function aim(reflected,pane,frame,pupil,{left,right,low,high}){
  const {x,y,z}=pupil
  pane.position.set((left+right)/2,(low+high)/2,glass)
  pane.scale.set(right-left,high-low,1)
  // Behind the wall the virtual eye faces +Z. Its right axis is -X.
  frame.localToWorld(reflected.position.set(x,y,glass-z))
  frame.getWorldQuaternion(reflected.quaternion)
  reflected.rotateY(Math.PI)
  reflected.near=z
  reflected.far=z+640
  reflected.projectionMatrix.makePerspective(x-right,x-left,high-y,low-y,z,reflected.far)
  reflected.projectionMatrixInverse.copy(reflected.projectionMatrix).invert()
  reflected.updateMatrixWorld(true)
}

function capture(renderer,scene,yard,camera,reflected,target){
  const last=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel()
  const shadows=renderer.shadowMap,{autoUpdate,needsUpdate}=shadows
  const outside=yard?.visible
  try{
    shadows.autoUpdate=shadows.needsUpdate=false
    if(yard)yard.visible=false
    renderer.setRenderTarget(target)
    reflectEyeBody(camera,()=>renderer.render(scene,reflected))
  }finally{
    if(yard)yard.visible=outside
    shadows.autoUpdate=autoUpdate
    shadows.needsUpdate=needsUpdate
    renderer.setRenderTarget(last,face,level)
  }
}

export function bathMirrors(scene){
  const family=scene.getObjectByName('Family mirror'),shared=scene.getObjectByName('Vanity mirror')
  const yard=scene.getObjectByName('Courtyard')
  const reflected=new T.PerspectiveCamera(),pupil=new T.Vector3()
  const shape=new T.PlaneGeometry(1,1),uv=shape.attributes.uv
  for(let i=0;i<uv.count;i++)uv.setX(i,1-uv.getX(i))
  const pane=new T.Mesh(shape,new T.MeshBasicMaterial({color:0xf1f6f5}))
  pane.name='Mirror glass'
  let target,last=-Infinity
  function release(){
    if(!target)return
    pane.removeFromParent()
    pane.material.map=null
    target.dispose()
    target=null
  }
  function idle(now){
    pane.visible=false
    if(now-last>1000)release()
  }
  function room(camera,hero){
    if(hero?.zone!=='hall'||hero.private||hero.absent)return
    const {x,z}=camera.position,y=z*depth
    if(inPrimaryBath(x,y))return family
    if(x>=bathroomPassage.x&&bathroomPassage.local(x,y)[1]<0)return shared
  }
  return function draw(renderer,camera,hero,now=performance.now()){
    const frame=room(camera,hero)
    if(!frame)return release()
    if(now-last<1000/15){
      if(frame!==pane.parent)pane.visible=false
      return
    }
    for(let node=frame;node;node=node.parent)if(!node.visible)return idle(now)
    frame.worldToLocal(pupil.copy(camera.position))
    pupil.z-=glass
    if(pupil.z<=1||pupil.lengthSq()>reach*reach)return idle(now)
    const view=aperture(frame,camera,renderer.domElement)
    if(!view)return idle(now)
    pane.visible=false
    const width=resolution(view.width,target?.width),height=resolution(view.height,target?.height)
    if(!target){
      target=new T.WebGLRenderTarget(width,height)
      target.texture.colorSpace=T.SRGBColorSpace
      pane.material.map=target.texture
    }else target.setSize(width,height)
    if(pane.parent!==frame)frame.add(pane)
    aim(reflected,pane,frame,pupil,view)
    capture(renderer,scene,yard,camera,reflected,target)
    pane.visible=true
    last=now
  }
}
