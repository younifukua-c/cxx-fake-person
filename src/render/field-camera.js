import * as T from '/three/three.module.js'
import {hudRenderer} from './hud-renderer.js'
import {cameraFinishes} from './camera-finish.js'
import {cameraBody} from './camera-body.js'

// Only the instrument is rendered here. House, film and HUD never pass
// through each other, even when the title has loaned us its GL surface.
export function fieldCamera(canvas){
  const renderer=hudRenderer(canvas)
  const scene=new T.Scene(),eye=new T.OrthographicCamera(-90,90,58,-58,.1,640)
  eye.position.z=300
  renderer.setClearColor(0,0)
  renderer.setPixelRatio(1)
  const paint=()=>renderer.render(scene,eye)
  const {body,status}=cameraBody(scene,cameraFinishes(paint))
  const bounds=new T.Box3()
  function project(fraction,yaw=0,pitch=0){
    const closed=1-fraction
    body.rotation.set(.2*closed+pitch,(Math.PI-.31)*closed+yaw,-.065*closed,'XYZ')
    // Fit the moving assembly without ever moving the registered back panel.
    body.scale.setScalar(1)
    bounds.setFromObject(body)
    const {min,max}=bounds
    body.scale.setScalar(Math.min(1,89/Math.max(-min.x,max.x),57/Math.max(-min.y,max.y)))
    paint()
  }
  let last=0
  project.status=(lit,recording,shooting)=>{
    const flags=Number(lit)+2*Number(recording)+4*Number(shooting)
    if(last===flags)return
    last=flags
    status(lit,recording,shooting)
    paint()
  }
  // The viewport is 180 by 116. Size the backing store to the open camera
  // at device resolution with headroom for fine lettering and cut metal.
  function resize(){
    const pixels=window.innerWidth*devicePixelRatio
    const width=Math.ceil(T.MathUtils.clamp(pixels*.41,900,2700)/45)*45
    if(renderer.domElement.width===width&&renderer.domElement.height===width*29/45)return
    renderer.setSize(width,width*29/45,false)
    paint()
  }
  resize()
  window.addEventListener('resize',resize)
  renderer.domElement.addEventListener('webglcontextrestored',paint)
  return project
}
