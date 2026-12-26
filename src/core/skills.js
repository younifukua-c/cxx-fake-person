import skills from '../stories/skills.json' with {type:'json'}
import {actions} from './actions.js'

export {skills}

// Missing skills mean zero experience. Unknown prerequisites fail closed.
export function validSkills(levels){
  return !!levels&&typeof levels==='object'&&!Array.isArray(levels)&&
    Object.entries(levels).every(([id,n])=>Object.hasOwn(skills,id)&&Number.isSafeInteger(n)&&n>0)
}

export function qualified(profile,requires={}){
  return validSkills(requires)&&Object.entries(requires).every(([id,min])=>{
    const value=profile.skills?.[id]
    return Number.isSafeInteger(value)&&value>=min
  })
}

// Insight reveals additional observations in the field, never someone
// else's private meters. Personal status does not require this skill.
export const canReadStats=person=>!!person?.nature&&qualified(person.nature,{insight:1})

export function canPerform(profile,task){
  return Object.hasOwn(actions,task)&&qualified(profile,actions[task].requires)
}
