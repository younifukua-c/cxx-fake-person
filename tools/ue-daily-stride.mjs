// Table.glb contains an approach, a turn and a drink. Only reuse the two
// complete supports between right heel strikes, not the start or the turn.
import assert from 'node:assert/strict'

function rotate([x,y,z,w],[u,v,t]){
  const a=2*(y*t-z*v),b=2*(z*u-x*t),c=2*(x*v-y*u)
  return [u+w*a+y*c-z*b,v+w*b+z*a-x*c,t+w*c+x*b-y*a]
}

export function strideSamples(track,centimetres=88){
  const legs={}
  for(const side of ['R','L']){
    const chain=['Ankle_'+side,'Shin_'+side,'Thigh_'+side,'Hips'].map(name=>({
      position:track(name,'translation',3),rotation:track(name,'rotation',4)
    }))
    legs[side]=Array.from({length:36},(_,i)=>{
      let p=[0,0,0]
      for(const {position,rotation} of chain)
        p=rotate(rotation.subarray(i*4,i*4+4),p).map((x,k)=>x+position[3*i+k])
      return p[2]*centimetres
    })
  }
  // +Z points forward in the body frame. The planted ankle recedes
  // exactly as far as the character should advance on level ground.
  const distances=[0]
  const {L,R}=legs
  for(let i=7;i<=34;i++){
    const ankle=i<=14||i>24?L:R
    const step=ankle[i-1]-ankle[i]
    assert.ok(step>0&&step<8,'Unexpected support in the calibrated take at frame '+i)
    distances.push(distances.at(-1)+step)
  }
  // Interpolate the next touchdown to the same forward position as #14.
  const extra=R[34]-R[14]
  assert.ok(extra>0&&extra<R[34]-R[35])
  distances.push(distances.at(-1)+extra)
  return {distances,first:6,loop:14,end:34+extra/(R[34]-R[35]),fps:30}
}
