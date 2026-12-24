// Local rest dimensions, in the same units for daily and inspection rigs.
// A new identity can use an existing body without adding another animation.
export const skeleton=Object.freeze({
  version:1,units:1100,hipHalfWidth:64,shoulderY:326,
  upperArm:184,forearm:186,thigh:279,shin:276,ankleHeight:108
})
const shoulders=Object.freeze({zhou:123,dad:126,mom:115,gu:141})
export const modelIds=Object.freeze(Object.keys(shoulders))
export function shoulderOffset(model){
  if(!Object.hasOwn(shoulders,model))throw Error('未登记人物模型 · '+model)
  return shoulders[model]
}

// Sides always refer to the wearer, independent of the camera and hand traits.
export function handIndex(side){
  if(side==='right')return 0
  if(side==='left')return 1
  throw Error('持物侧必须是 left 或 right · '+side)
}
export function phoneSide(person){
  return person.phoneHand??person.profile?.appearance?.phoneHand??'left'
}

export function validateAppearance(appearance){
  shoulderOffset(appearance?.model)
  if(!Number.isFinite(appearance.height)||appearance.height<=0)throw Error('人物身高必须是正数')
  if(appearance.alternatePhoneHand!==undefined&&typeof appearance.alternatePhoneHand!=='boolean')throw Error('随机持物侧必须是布尔值')
  if(appearance.phoneHand!==undefined||appearance.alternatePhoneHand)handIndex(appearance.phoneHand)
}

export function validateGait(style){
  for(const key of ['length','sway','arm','stance','offset']){
    if(!Number.isFinite(style?.[key]))throw Error('缺少动作参数 '+key)
  }
  if(style.length<=0||style.stance<=0)throw Error('步长和站距必须是正数')
  if(style.tread!==undefined&&(!Number.isInteger(style.tread)||style.tread<0||style.tread>100)){
    throw Error('落脚轻重必须是 0 至 100 的整数')
  }
}

const poses=new Set(['clean','watch','warm','cut','stir','serve','carry','idle','wait','inspect',
  'write','radio','phone','listen','look','search','rest','rummage','offer','receive','drink','dishes'])
export function validateAction(id,action){
  if(typeof action?.label!=='string'||!action.label.trim())throw Error(id+' · 缺少动作名称')
  if(!poses.has(action.pose))throw Error(id+' · 未登记的动作姿态 '+action.pose)
  for(const key of ['pace','duration','stride']){
    const value=action[key]===undefined?1:action[key]
    if(!Number.isFinite(value)||value<=0)throw Error(id+' · 无效动作参数 '+key)
  }
}
