import * as T from '/three/three.module.js'
import {W,H} from './lens.js'
import {onEstate} from '../core/property-space.js'
import {depth,vertical} from './estate-craft.js'
import {yardLevel} from './estate-grade.js'

// The survey and legacy camera still use the construction plan.
export function projectPlan(frame,camera,fog,pivot,angle,hero,cx,cy){
  const {x,y,scale}=frame
  // Preserve the isometric projection on both sides of the homestead.
  const wide=1-T.MathUtils.smoothstep(scale,.27,.61)
  const rotating=!angle&&frame.angle
  const [u,w]=angle?onEstate('yard',hero.x,hero.y):[cx,rotating?cy:cy-T.MathUtils.clamp(cy,550,1100)*(1-wide)]
  const altitude=angle||rotating&&hero?.zone==='yard'?yardLevel:0
  // The bank view is centred on the worker at camera depth 5000.
  // Move the fog behind the fishing lane when changing the camera pivot.
  const distant=T.MathUtils.smoothstep(Math.abs(w),0,860)
  fog.near=angle?5220:rotating?5400:4020+distant*(900-(cy-w)*.89)+wide*2640
  fog.far=angle?6680:fog.near+1860
  pivot.set(u,altitude,(w+vertical*altitude)/depth)
  const bearing=angle||frame.angle||0
  camera.position.set(5000*vertical*Math.sin(bearing),5000*depth,5000*vertical*Math.cos(bearing)).add(pivot)
  camera.lookAt(pivot)
  Object.assign(camera,{left:-x/scale-u,right:(W-x)/scale-u,top:y/scale+w,bottom:(y-H)/scale+w})
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
}
