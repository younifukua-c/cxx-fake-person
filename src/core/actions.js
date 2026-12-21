import actions from '../stories/actions.json' with {type:'json'}

export {actions}
export const tasks=Object.fromEntries(Object.entries(actions).map(([id,action])=>[id,action.label]))
