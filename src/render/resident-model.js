import {inspectionPerson} from '/studio/game-cast.js'
import {inspectionComplexion} from './inspection-complexion.js'
import {inspectionMotion} from './inspection-motion.js'
import {skinInScene} from './eye-detail.js'
import {ageAppearance} from './age-appearance.js'
import {agePosture} from './age-posture.js'

// Both cameras use the same study, fitting and motion. They need independent
// joints: the live room inset can be drawn while a palm is being examined.
export async function residentModel(id,amber,inRoom){
  const person=id==='zhou'?
    await (await import('./keeper-model.js')).inspectionKeeper(amber):await inspectionPerson(id,amber)
  const complexion=inspectionComplexion(person,id)
  if(inRoom)skinInScene(person.face?.material)
  // Install the material hooks before compileAsync. The first real pose
  // supplies the wearer's values without recompiling the face and hands.
  ageAppearance(person.root)
  function pose(p,...args){
    const result=person.pose(p,...args)
    ageAppearance(person.root,p)
    // Animated frames then replace this static pose through actorRig.
    agePosture(person.rig,p)
    return result
  }
  return {...person,pose,complexion,motion:inspectionMotion(person)}
}
