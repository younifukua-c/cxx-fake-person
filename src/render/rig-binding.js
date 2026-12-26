import {shoulderOffset,skeleton} from '../core/actor-spec.js'

// Hand-local Z runs from the little finger towards the thumb. Mirror this
// axis at the wrist; the elbow, used arm, gaze and hand count stay intact.
export function handAnatomy(hand,effect){
  hand.scale.z=Math.abs(hand.scale.z)*(effect.swappedHands?-1:1)
}

// Validate the neutral rig at assembly time. A later explicit trait may mirror
// a wrist or reveal the reserved finger, without changing the binding.
export function checkRig(rig,{hands=false,phone=false}={}){
  const {model,root,pelvis,spine,head,limbs}=rig
  const fail=reason=>{throw Error(model+' · 骨架不匹配 · '+reason)}
  shoulderOffset(model)
  if(rig.version!==skeleton.version)fail('版本 '+rig.version)
  const bound=new Set()
  function bind(name,node,parent){
    if(!node?.isObject3D||parent&&node.parent!==parent)fail(name+' 挂点错误')
    if(bound.has(node))fail(name+' 重复绑定')
    bound.add(node)
    const {position,quaternion,scale}=node
    if(![...position,...quaternion,...scale].every(Number.isFinite)||
      Math.min(scale.x,scale.y,scale.z)<=0||Math.abs(quaternion.lengthSq()-1)>1e-5)fail(name+' 变换无效')
  }
  bind('root',root)
  bind('pelvis',pelvis,root)
  bind('spine',spine,pelvis)
  bind('head',head,spine)
  if(!Array.isArray(limbs)||limbs.length!==2)fail('缺少左右肢体')
  for(const [i,side] of ['right','left'].entries()){
    const {arm,elbow,hand,thigh,shin,boot,sign,thumb,fingers}=limbs[i]??{}
    if(sign!==2*i-1)fail(side+' 方向错误')
    bind(side+'.arm',arm,spine)
    bind(side+'.elbow',elbow,arm)
    bind(side+'.hand',hand,elbow)
    bind(side+'.thigh',thigh,pelvis)
    bind(side+'.shin',shin,thigh)
    bind(side+'.boot',boot,shin)
    if(arm.position.x*sign<=0||thigh.position.x*sign<=0)fail(side+' 肩或髋位置错误')
    for(const [key,node] of Object.entries({elbow,hand,shin,boot})){
      if(node.position.y>=0)fail(side+'.'+key+' 骨段长度或方向错误')
    }
    if(hands||phone){
      bind(side+'.thumb',thumb,hand)
      if(!Array.isArray(fingers)||fingers.length!==5)fail(side+' 手指挂点数量错误')
      for(const [j,finger] of fingers.entries())bind(side+'.finger'+j,finger,hand)
      if(phone&&typeof hand.userData.holdPhone!=='function')fail(side+' 未绑定握持动作')
    }
  }
  bind('carried',rig.rifle?.parent,spine)
  bind('rifle',rig.rifle,rig.rifle.parent)
  bind('bowl',rig.bowl,rig.rifle.parent)
  bind('knife',rig.knife,limbs[0].hand)
  bind('ladle',rig.ladle,limbs[0].hand)
  bind('handset',rig.handset,limbs[1].hand)
}
