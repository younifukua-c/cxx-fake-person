import {SpotLight} from '/three/three.module.js'
import {centimeters} from '../core/home-scale.js'
import {onEstate} from '../core/property-space.js'
import {W,H} from './lens.js'
import {torchShadow} from './torch-shadow.js'
import {retainBeam} from './estate-present.js'

// The on-camera diffuser covers the unzoomed lens. Digital cropping does
// not narrow the beam. Keep the same shadow slot through every toggle.
export function cameraLight(scene,plaster){
  const range=centimeters(480),power=1.2*centimeters(200)**2
  const fill=new SpotLight(0xfff2d9,0,range,.64,.8,2)
  fill.name='Camera fill'
  scene.add(fill,fill.target)
  const meter=torchShadow(scene,plaster,fill)
  // The eye rig hides the wearer's head from colour, but still casts the
  // full silhouette into sunlight. Skip its depth only for the camera LED.
  fill.shadow.camera.near=centimeters(17)
  return (camera,on)=>{
    if(!on||!camera.isPerspectiveCamera)return meter(false)
    camera.getWorldPosition(fill.position)
    camera.getWorldDirection(fill.target.position).multiplyScalar(range).add(fill.position)
    meter(true)
    // The short-range diffuser needs less near-wall return than a torch.
    fill.intensity=Math.min(power,fill.intensity*.48)
  }
}

// The handheld lamp follows the keeper's aim on the floor. It adds reflected
// light to the already visible pixels, never changes the sight test.
export function floorLight(stage,frame,person){
  const {scale,x,y}=frame.hall||frame
  const [u,v]=onEstate(person.zone,person.x,person.y)
  const yaw=person.gaze??person.heading
  const paint=c=>drawBeam(c,x+scale*u,y+scale*(v-92),scale,yaw)
  paint(stage.getContext('2d'))
  retainBeam(stage,paint)
}
function drawBeam(c,x,y,scale,yaw){
  c.save()
  c.setTransform(c.canvas.width/W,0,0,c.canvas.height/H,0,0)
  c.translate(x,y)
  c.scale(scale,scale/1.65)
  c.rotate(yaw)
  c.globalCompositeOperation='screen'
  const beam=c.createRadialGradient(265,0,15,328,0,350)
  beam.addColorStop(0,'#fff2cb5a')
  beam.addColorStop(.32,'#fff3d344')
  beam.addColorStop(.8,'#d6ebe916')
  beam.addColorStop(1,'#cbe9ff00')
  c.scale(1,.88)
  c.fillStyle=beam
  c.fillRect(-24,-352,710,704)
  c.restore()
}
