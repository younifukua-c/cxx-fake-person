// Retargeted timing from Fukuchi et al., Running Biomechanics Dataset,
// RBDS001runT25markers, 38 right strides (https://figshare.com/articles/dataset/4543435).
// One step, in tenths from opposite contact to swing-foot contact. Distances
// are in the 1100-unit rig. The boot has a taller ankle than a running shoe.
const pass = [0,.071,.16,.266,.379,.49,.604,.727,.844,.946,1]
const lift = [123,137,142,138,123,98,66,41,23,14,0]
const pitch = [1.04,1.08,1.07,.98,.83,.61,.39,.2,.04,-.055,0]
// Hip height bottoms during loading, then rises through toe-off. Both legs
// share this phase. Filtering it again would put the low point at mid-swing.
const pelvis = [630,611,594,585,588,600,616,632,641,641,630]
// Rear ankle migrates only after the heel comes up. Its endpoint is also
// the next swing's initial pose. Angles are positive with the toe down.
const pull = [0,0,0,0,0,.018,.062,.12,.18,.237,.30]
const heel = [0,0,0,0,0,12,33,58,84,105,lift[0]]
const roll = [0,0,0,0,0,.11,.34,.58,.81,.96,pitch[0]]

function tangent(a,b){
  return a*b>0?2*a*b/(a+b):0
}

// Shape-preserving cubic. In particular, don't overshoot the floor or
// pull the planted foot back between two equal samples.
function sample(keys,t,loop=false){
  const at=t*(keys.length-1),i=Math.min(keys.length-2,Math.floor(at)),u=at-i
  const a=keys[i],b=keys[i+1],delta=b-a
  const prev=i?keys[i-1]:loop?keys.at(-2):a
  const next=keys[i+2]??(loop?keys[1]:b)
  return a+u*u*(3-2*u)*delta+u*(1-u)*((1-u)*tangent(a-prev,delta)-u*tangent(delta,next-b))
}

export function runStep(t,from){
  // Preserve the actual release pose when accelerating out of a walk.
  const carry=(1-t)**2
  const progress=sample(pass,t)
  // The first running stride starts much closer to the hip. Let the body
  // move over this foot before the shin advances, especially out of a turn.
  const short=Math.max(0,1-from.lift/lift[0])
  return {
    pass:progress-.39*short*progress*(1-progress),
    lift:sample(lift,t)+(from.lift-lift[0])*carry,
    tilt:sample(pitch,t)+(from.tilt-pitch[0])*carry,
    pull:sample(pull,t),
    heel:sample(heel,t),
    roll:sample(roll,t),
    hip:sample(pelvis,t,true)
  }
}

export function strideHeight(g){
  const walk=650-36*(1-g.roll)*g.velocity
  return walk+((g.runHip??pelvis[0])-walk)*(g.run||0)
}
