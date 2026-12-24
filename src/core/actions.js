import actions from '../stories/actions.json' with {type:'json'}
import {validateAction} from './actor-spec.js'

for(const [id,action] of Object.entries(actions))validateAction(id,action)
export {actions}
export const tasks=Object.fromEntries(Object.entries(actions).map(([id,action])=>[id,action.label]))
