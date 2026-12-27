import * as T from '/three/three.module.js'
import {depth} from './estate-craft.js'
import {upperLights} from './eye-transoms.js'

// Treat a high light as a diffuse opening. The sun still uses the shadow
// map through the actual mullions. The return has no glow sprite, filament,
// switch or focus target. It uses the same ten slots as all other sources.
export function skylightReturns(scene){
  const ambient=new T.Color(0xc8e2ff),warm=new T.Color(0xffe1ad)
  const windows=[]
  for(const {id,wall,facade,point,width,high,low} of upperLights){
    const [x,y,u,v]=wall
    const normal=new T.Vector3(-(v-y)/depth,0,u-x).normalize()
    if(facade)normal.negate()
    const area=(high-low)*width
    const bulb=new T.PointLight(0,0,Math.min(660,490+width*.85))
    // Daylight spreads down and inward from the high glazing. Keeping
    // the virtual source in the glass creates a white disc on the ceiling.
    const inset=Math.max(90,width*.56)
    bulb.position.set(point[0],(high+low)*.5-inset*.63,point[1]/depth).addScaledVector(normal,inset)
    bulb.name='Sky return '+id
    bulb.userData.daylight=sun=>{
      const incidence=Math.max(0,-normal.x*sun.x-normal.z*sun.z)
      const direct=incidence*sun.direct
      bulb.color.copy(ambient).lerp(warm,direct*(.6+.4*sun.amber))
      bulb.intensity=area*(sun.level*(13.8-4.5*sun.haze)+5.2*direct)
    }
    scene.add(bulb)
    windows.push(bulb)
  }
  return windows
}

// Adapt gradually at the threshold. Keep the colour of clouds and the
// contrast of unlit rooms at night, even next to a lit kitchen.
export function eyeExposure(){
  let indoor,last
  const cream=new T.Color(0xe7c496),earth=new T.Color(0xb48a70)
  return function adapt(sky,amber,hero,t,sun){
    const target=hero?.zone==='hall'?1:0
    const delta=last==null?0:Math.min(.15,Math.max(0,t-last))
    indoor=last==null||t<last?target:T.MathUtils.damp(indoor,target,4,delta)
    last=t
    const daylight=sun?.level??0
    sky.groundColor.copy(earth).lerp(cream,indoor*daylight)
    sky.intensity*=1+indoor*(.42*daylight-.16)
    amber.intensity*=1-indoor*.55
  }
}
