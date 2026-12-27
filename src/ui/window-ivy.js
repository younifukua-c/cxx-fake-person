import {careForIvy} from '../core/window-ivy.js'
import {sillPlant} from '../core/step-over.js'
import {msg} from '../languages.js'
import {toast} from './paper.js'

export function tendWindowIvy(run,actor,life,visit,props){
  if(actor.person.active||actor.person.transfer)return true
  visit.showActions(false)
  life.menu.close()
  props.cancel()
  life.cross(sillPlant.zone,()=>careForIvy(run,actor,(key,ml)=>toast(msg(key).replace('{ml}',ml))))
  return true
}
