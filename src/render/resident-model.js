import {inspectionPerson} from '/studio/game-cast.js'
import {inspectionComplexion} from './inspection-complexion.js'
import {inspectionMotion} from './inspection-motion.js'
import {skinInScene} from './eye-detail.js'

// Both cameras use the same study, fitting and motion. They need independent
// joints: the live room inset can be drawn while a palm is being examined.
export async function residentModel(id,amber,inRoom){
  const person=id==='zhou'?
    await (await import('./keeper-model.js')).inspectionKeeper(amber):await inspectionPerson(id,amber)
  const complexion=inspectionComplexion(person,id)
  if(inRoom)skinInScene(person.face?.material)
  return {...person,complexion,motion:inspectionMotion(person)}
}
