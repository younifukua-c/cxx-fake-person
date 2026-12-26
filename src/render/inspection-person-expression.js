import {MathUtils} from '/three/three.module.js'

const {smoothstep,lerp}=MathUtils
const bell=x=>Math.exp(-x*x)

// Both cameras sample the simulated person's clock. No gaze, blink or
// reaction timer starts when a portrait finishes loading or is reopened.
export function portraitExpression(t,person,id){
  const phase=((t+.38*Math.sin(t*.51))%4.95)-1.45
  const mother=id==='mom',fitted=mother||id==='dad'
  const blink=Math.max(fitted?smoothstep(phase,-.118,-.018)*(1-smoothstep(phase,.024,.19)):bell(phase/.064),
    (person.drowsiness||0)*(.17+.56*bell(phase/.49)))
  const turn=person.gait.turn
  const brow=.39*Math.sin(.84*t)+.4*Math.abs(turn)
  const down=mother?(person.walking?.03:-.105):fitted?(person.walking?.04:-.08):(person.walking?-.1:-.36)
  const side=mother?.65*turn-.08:.72*turn+(id==='gu'?.29:0)
  return {t,blink,brow,down,side}
}

export function liveExpression(person,id){
  const t=person.elapsed+person.gait?.style?.offset
  if(!Number.isFinite(t))return null
  return portraitExpression(t,person,person.profile?.appearance?.model??id)
}

export function focusExpression(daily,down,side){
  // The closer rig looks at the phone, a held cup or the work surface.
  // Ease out of the shared resting gaze as the object comes into focus.
  const attention=smoothstep(down,.12,.43)
  const blink=daily.blink+(1-daily.blink)*attention*down*.19
  return {blink,down:lerp(daily.down,down,attention),side:lerp(daily.side,side,attention)}
}
