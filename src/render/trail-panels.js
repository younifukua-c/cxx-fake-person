import {canvas,cutFabric,trailMaterials,trailFront,trailCuff,trailLeg} from './inspection-shell.js'
import {radius,tailoring} from './inspection-tailoring.js'
import {beltFront} from './inspection-belt.js'
import {button} from './inspection-household.js'

// During a two-handed action the jacket remains on the articulated
// contact mesh. The shirt and belt share its bend at the waist. The
// unfastening rig has a separate, fully wrapped belt under the leaves.
function chest(coat,m){
  cutFabric(coat,m.shell,radius)
  const cut=tailoring(coat,32)
  const gap=radius*Math.PI/8
  cut.stitch=()=>{}
  cut.grid(m.check,20,44,(u,v)=>{
    const x=2*u-1
    const y=34+v*(cut.top-35)
    return [gap*x,y,1.35+.52*Math.sin(.069*y+x),.99-.33*x**4]
  })
  cut.grid(m.twill,18,12,(u,v)=>[gap*(2*u-1),cut.hem+v*(24-cut.hem),1.4,.83])
  for(let y=84;y<340;y+=49)button(cut,m,0,y,4.7,2.08)
  beltFront(cut,m.twill,gap-8)
  trailFront(cut,m)
}

export function trailPanels(){
  const m=trailMaterials()
  m.horn=m.brass
  m.dark=m.piping
  m.check=canvas('shirt-front',0x65737a,false,'check')
  m.pack=canvas('pack',0x685239,true,'twill')
  m.khaki=canvas('trousers',m.twill.color,true)
  return (part,key,sign)=>{
    if(key==='body')chest(part,m)
    else if(key==='pack')cutFabric(part,m.pack,106)
    else if(key==='thigh'){
      cutFabric(part,m.khaki,66,sign*117)
      trailLeg(part,m,sign)
    }else if(key==='calf')cutFabric(part,m.khaki,51,sign*117)
    else{
      cutFabric(part,m.arm,43,sign*78)
      if(key==='sleeve')trailCuff(part,m,sign)
    }
  }
}
