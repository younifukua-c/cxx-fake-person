import {canPerform} from './skills.js'
import {night,profiles} from './catalog.js'
import {actions} from './actions.js'
import {draw} from './random.js'
import {scatter,compose} from './traits.js'
import {validateAppearance,validateGait} from './actor-spec.js'

export function character(slot,options={}){
  const {seed=0}=options
  const names=night.cast[slot]
  const id=options.profile??names[Math.floor(draw(seed,slot,'casting')*names.length)]
  const profile=profiles[id]
  validateAppearance(profile.appearance)
  validateGait(profile.animation)
  const traits=options.traits??scatter(profile,seed,slot,night)
  const effect=compose(profile,traits,night)
  const {identity,appearance,personality,animation}=profile
  const random=(...channel)=>draw(seed,slot,id,...channel)
  // Choose the carrying arm once. A reversed palm is a separate trait.
  const primary=appearance.phoneHand
  const phoneHand=primary&&appearance.alternatePhoneHand&&random('phoneHand')>=.5
    ?(primary==='left'?'right':'left'):primary
  const variance=1+(random('tempo')-.5)*.10
  const build=appearance.height/220
  const energy=personality.tempo*personality.fitness*variance
  const gait={
    ...animation,
    length:animation.length*build**.32*(.92+.08*energy),
    stance:animation.stance*(identity.sex==='女'?.96:1),
    offset:animation.offset+random('breath')
  }
  const response=.25/personality.tempo+effect.reaction
  return {id:slot,profileId:id,profile,traits,effect,random,gait,phoneHand,
    can(task){return canPerform(this.profile,task)},
    name:identity.name,title:identity.title,height:appearance.height,
    offsets:{response},speed:169*energy*Math.sqrt(build),
    nextActivity(schedule,from,cycle,heard){
      const branch=schedule[from].after
      const next=(from+1)%schedule.length
      if(!branch)return next
      const choices=branch.filter(rule=>!rule.heard||heard.has(rule.heard)).map(rule=>{
        const index=schedule.findIndex(job=>job.key===rule.to)
        if(index<0)throw Error(id+' 缺少日程 '+rule.to)
        const preference=personality.likes.includes(schedule[index].action)?1.65:1
        return {index,weight:rule.weight*preference}
      })
      let pick=random('routine',from,cycle)*choices.reduce((total,r)=>total+r.weight,0)
      for(const option of choices){
        pick-=option.weight
        if(pick<0)return option.index
      }
      return next
    },
    action(task,index){
      const action=actions[task]
      const load=action.pace??1
      const interest=personality.likes.includes(task)?1.09:1
      const variation=1+(random('action',task,index)-.5)*.09
      return {pace:load*variation,duration:interest*variation*(action.duration??1)/Math.sqrt(energy),
        stride:action.stride??Math.sqrt(load),pause:effect.hesitation*random('pause',task,index)}
    }}
}
