const unit=value=>Number.isFinite(value)?Math.min(1,Math.max(0,value)):0
const coverage=value=>value===true?1:unit(value)

// The face wets first. Water retained inside the weave evaporates much
// more slowly. Relative load is separate from energy and exhaustion.
export function clothesLoad(p){
  const cloth=p.clothing
  return cloth?.lining==null?0:unit(cloth.lining)*.84+unit(cloth.surface)*.16
}

// dt in simulation seconds, rain and shelter in [0,1]. Link the actor
// to the corresponding saved resident rather than serializing rig state.
export function soakClothes(p,dt,rain,shelter=0,stats=p){
  const cloth=p.clothing=stats.clothing??={surface:0,lining:0}
  const sheltered=p.zone==='hall'||p.private||p.absent
  const exposure=p.rainExposure=sheltered?0:coverage(rain)*(1-coverage(shelter))
  if(!Number.isFinite(dt)||dt<=0)return cloth
  const face=unit(cloth.surface),lining=unit(cloth.lining)
  const fast=sheltered?.16:.085+.275*exposure
  const slow=sheltered?.021:.016+.022*exposure
  // Analytic solution of surface' = a (rain - surface),
  // lining' = b (surface - lining). A long tick has the same result as
  // subdividing it into short ticks, even while drying under an eave.
  const outer=Math.exp(-fast*dt),inner=Math.exp(-slow*dt)
  cloth.surface=unit(exposure+(face-exposure)*outer)
  cloth.lining=unit(exposure+(lining-exposure)*inner+
    (face-exposure)*slow*(inner-outer)/(fast-slow))
  return cloth
}
