import {animal,alive,flock} from './animal-needs.js'
import {atPen,byre} from './estate-layout.js'
import {depth} from './country-space.js'
import {poultryPose,cattlePose,dairyPen} from './livestock.js'
import {tubAt} from './pen-water.js'
import {visitingWater,waterPose} from './pen-sips.js'

const vertical=Math.sqrt(1-depth**2)
export function animalAt(life,x,y){
  if(Math.abs(x-byre.x)>300||Math.abs(y-byre.y)>350||tubAt(x,y))return
  const feed=life?.livestock
  let nearest=1,pick
  function match(id,species,u,v,h,rx,ry){
    const [a,b]=atPen(u,v)
    const d=((x-a)/rx)**2+((y-b+vertical*h)/ry)**2
    if(d>=nearest||!alive(life,id))return
    nearest=d
    pick={id,species,focus:{x:a,y:b},food:id==='cow'?'hay':'grain'}
  }
  for(const b of flock){
    const pose=waterPose(life,b)??poultryPose(b,feed?.grainTime)
    match(b.id,b.duck?'duck':'hen',pose.x,pose.z,b.h*(.58-.18*pose.neck),b.h*.47,b.h*.52)
  }
  if(pick)return pick
  const {x:u,z:v,yaw,bend}=waterPose(life)??dairyPen
  const h=dairyPen.units
  for(const offset of [-.65,0,.55,1]){
    const head=offset===1
    const level=head?1.22-(bend??cattlePose(feed?.hayTime))*.95:.93
    match('cow','cow',u+h*offset*Math.sin(yaw),v+h*offset*Math.cos(yaw),h*level,head?39:52,head?43:61)
  }
  return pick
}

// Ordinary play exposes behaviour, not exact need values.
export function penObservation(life,id){
  const state=animal(life,id)
  if(!alive(life,id))return 'away'
  if(visitingWater(life,id))return 'drinkingNow'
  const eating=!life.penSips&&life.livestock?.[id==='cow'?'hayTime':'grainTime']!=null
  if(eating)return 'feedingNow'
  if(state.thirst>=18)return 'needsWater'
  if(state.hunger>=55)return id==='cow'?'needstraw':'needgrain'
  if(state.health<60)return 'recovering'
  return 'settledAnimal'
}
