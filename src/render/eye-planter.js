import * as T from '/three/three.module.js'
import {sillPlant} from '../core/step-over.js'
import {ivyMoisture} from '../core/window-ivy.js'
import {smooth} from '../core/gait.js'
import {ground} from './estate-craft.js'
import {blade} from './estate-ivy.js'

const dry=new T.Color(0x856144),wet=new T.Color(0x392519)
export function dampenPlanter(pot,life,hero){
  const action=hero?.active
  const pouring=action?.ivy&&action.rootWater&&action.started
  const added=pouring?action.rootWater*smooth(.47,.77,hero.phase/action.duration):0
  const level=Math.round(ivyMoisture(life,added)*255)
  if(level===pot.userData.dampness)return
  pot.userData.dampness=level
  const soil=pot.getObjectByName('Ivy potting soil').material
  soil.color.lerpColors(dry,wet,level/255)
  soil.roughness=.96-.38*level/255
}

export function windowPlanter(a,parent){
  const {x,y,radius:r,height}=sillPlant
  const pot=ground(parent,x,y)
  pot.name='South window ivy'
  const rim=height-9
  // Turn the saucer, tapered wall and rolled rim around the same axis.
  const profile=[[0,0],[r*.71,0],[r*.91,.8],[r*.97,2.4],[r*.97,3.4],[r*.91,3.6],
    [r*.86,2.1],[r*.66,2.1],[r*.86,rim-4],[r*.95,rim-3.6],[r,rim-2.7],
    [r,rim-.5],[r*.96,rim],[r*.84,rim],[r*.8,rim-3]]
  const clay=new T.LatheGeometry(profile.map(v=>new T.Vector2(...v)),48)
  a.piece(pot,clay,'glaze',0xa96846,0,0,0,1,1,1)
  const soil=new T.Mesh(new T.CylinderGeometry(r*.83,r*.8,1.6,40),a.surfaces.earth.clone())
  soil.name='Ivy potting soil'
  soil.position.y=sillPlant.soilHeight-.8
  soil.receiveShadow=true
  pot.add(soil)
  dampenPlanter(pot)
  a.shade(pot,0,0,34,32,.25)
  const leaf=blade(),colors=[0x627d3b,0x81974d,0x506f33,0x738d42]
  for(let i=0;i<17;i++){
    const theta=i*2.4,d=2+(i%5)*.86,tilt=.33+d*.14
    const stem=[d*Math.sin(theta),height-6.4-d*.38,d*Math.cos(theta)]
    a.rod(pot,'matte',0x667438,[0,rim-2,0],stem,.56)
    a.piece(pot,leaf,'foliage',colors[i%4],...stem,5.9,7,6,tilt,theta,Math.sin(i)*.24)
  }
  return pot
}
