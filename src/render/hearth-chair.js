import * as T from '/three/three.module.js'
import {surface} from './estate-surfaces.js'
import {seam,mesh} from './sculpt.js'

let saddle
export function armchairHide(){
  if(!saddle){
    saddle=surface('saddle',{normal:1.26,rough:.79})
    saddle.name='hide'
    saddle.color.setRGB(2.5,2.25,3.05)
    saddle.side=T.DoubleSide
  }
  return saddle
}

// The welt follows the rolled arm and the seat front, below the wrist
// and thigh contacts. Preserve the existing armrest and cushion heights.
export function armchairSeams(seat,back,welt){
  const rim=new T.TorusGeometry(13.6,.48,7,40)
  const facing=new T.SphereGeometry(1,28,16)
  for(const s of [-1,1]){
    const x=s*58.5
    mesh(seat,facing,armchairHide(),x,62,28).scale.set(16.4,15.8,4.6)
    mesh(seat,rim,welt,x,62,30.35)
    seam(seat,welt,.48,[[x+s*13.5,61,30],[x+s*15,67,22],[x+s*16,69,13],
      [x+s*16,69,-8],[x+s*16,69,-31],[x+s*14,68,-42]])
    seam(back,welt,.38,[[s*41.4,13,17],[s*41.7,28,17],[s*41.7,52,17],[s*40.1,61,17],
      [s*36.8,66.9,17],[s*31,69.4,17],[s*15,69.4,17],[0,69.4,17]])
  }
  seam(seat,welt,.7,[[-59,25,47],[-53,25,49],[-20,25,49],[20,25,49],[53,25,49],[59,25,47]])
}
