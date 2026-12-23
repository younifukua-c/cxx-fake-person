import {onEstate} from '../core/property-space.js'
import {W,H} from './lens.js'

// The handheld lamp follows the keeper's aim on the floor. It adds reflected
// light to the already visible pixels, never changes the sight test.
export function floorLight(stage,frame,person){
  const c=stage.getContext('2d')
  const {scale,x,y}=frame.hall||frame
  const [u,v]=onEstate(person.zone,person.x,person.y)
  c.save()
  c.setTransform(stage.width/W,0,0,stage.height/H,0,0)
  c.translate(x+scale*u,y+scale*(v-92))
  c.scale(scale,scale/1.65)
  c.rotate(person.gaze??person.heading)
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
