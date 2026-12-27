import {Group,MathUtils,Vector2} from '/three/three.module.js'
import {actorRig,handAnatomy} from './actor-rig.js'
import {checkRig} from './rig-binding.js'
import {levelAnkle,standingHip} from './footwear.js'
import {dress,miniatureLeg,sleeves} from './miniature-costume.js'
import {wardrobe} from './miniature-fabric.js'
import {headSculpt,faceData} from './miniature-head.js'
import {batchParts} from './sculpt.js'
import {keeperNeck} from './keeper-neck.js'

// The live actor and the independent close camera need separate joints,
// but the same face registration, clothes, boots and contact coordinates.
export function buildFigure(scene,id,maps,w,makeHead=headSculpt){
  const rig=actorRig(scene,id)
  const {root,pelvis,spine,head,limbs}=rig
  rig.expression=makeHead(head,id,maps)
  rig.drape=dress(spine,pelvis,id,w)
  if(id===keeper)keeperNeck(spine,head)
  const shoes=limbs.map(limb=>miniatureLeg(limb,w))
  const hands=limbs.map(limb=>{
    const parts=sleeves(limb,id,w)
    limb.thumb=parts.thumb
    return parts
  })
  batchParts(root)
  return {rig,hands,shoes}
}

const keeper='zhou'
const {sin}=Math

// The body under the rolled sleeves is a shirt tucked into a belt. Do
// not attach a removable visitor's coat, coat pocket or pack to it.
function keeperActor(root,{rig,shoes},scan){
  checkRig(rig,{hands:true})
  const {spine,head,pelvis,limbs}=rig
  const shirt=spine.getObjectByName('body')
  shirt.userData.part='shirt'
  const origin='daily-face-'+keeper
  let face=head.getObjectByName(origin),aim
  head.traverse(node=>{
    // The procedural fallback also has a blink target but no named scan.
    if(!face&&node.morphTargetInfluences?.length)face=node
    if(node.geometry?.attributes.optical)aim=node.material.uniforms.aim.value
  })
  if(face)face.name=origin
  head.userData.part='face'
  for(const prop of [rig.rifle,rig.bowl,rig.knife,rig.ladle,rig.handset])prop.visible=false
  for(const {hand,boot,thigh,shin,sign} of limbs){
    hand.userData.part='hand'
    boot.userData.part='shoe'
    thigh.userData.part=shin.userData.part='leg'
    thigh.rotation.set(-.065,0,.048*sign)
    shin.rotation.x=.134
    levelAnkle(thigh,shin,boot,.12*sign)
  }
  const focus=new Vector2(),neckDepth=head.position.z
  function glanceDown(down,side=0){
    aim?.lerp(focus.set(side*2.4,-.42-down*3.9),MathUtils.smoothstep(down,.12,.43))
  }
  let mounted=false
  // Portraits and stationary examinations can precede the first gait
  // sample. Supply a quiet standing pose until inspectionMotion takes over.
  function pose(p,t=0,talking=0,removed,progress,attention=0){
    const breath=sin(1.84*t)+.31*sin(3.3*t),shift=sin(.51*t+.6)
    head.userData.poseTime=t
    // Looking into the pocket adds a local extension for this frame.
    head.position.z=neckDepth
    rig.root.position.y=0
    pelvis.position.set(0,standingHip,0)
    spine.position.x=shift*4
    spine.rotation.set(.024+.011*breath,.025*sin(.92*t),.016*shift)
    head.rotation.set(.035+.019*sin(1.18*t)+.026*talking,.102*sin(.94*t+1)+attention*.082,
      .03*sin(.7*t)+.018*talking,'YXZ')
    rig.expression?.(t,p.gait?p:{...p,gait:{turn:0}})
    const effect=p.effect??{}
    for(const {arm,elbow,hand,fingers,sign} of limbs){
      arm.rotation.set(.063+sign*.033*shift,sign*.07,sign*(.16+.015*breath))
      elbow.rotation.set(-.34-.064*sin(t*.9+sign),-sign*.12,0,'YXZ')
      hand.rotation.set(0,sign*.25,-sign*(.13+.035*shift))
      handAnatomy(hand,effect)
      hand.userData.crookedThumb=!!effect.crookedThumb
      for(const [i,finger] of fingers.entries()){
        finger.visible=!mounted&&(i<4||effect.fingers===6)
        finger.rotation.set((i-1.55)*.082,0,-sign*(.18+.056*i+.044*sin(1.77*t+i*.4)))
      }
    }
    // The first frame may already be mid-call. Install the grip before
    // inspectionGesture sends that first phone transform to the wrist.
    if(!mounted&&scan){
      scan(p)
      mounted=true
    }
  }
  function finishHands(p){
    pelvis.updateMatrix()
    shoes.forEach((plant,i)=>plant((p.gait?.legs?.[i]?.lift??0)+rig.root.position.y))
    if(scan){
      for(const limb of limbs)limb.fingers[4].visible=p.effect?.fingers===6
      scan(p)
    }
  }
  return {root,rig,limbs,neck:head,head,origin,face,skin:face?.material,shirt,
    study:keeper,eyeOffset:0,gazePitch:0,pose,glanceDown,finishHands,finishWrist:scan?.fitWrist}
}

export async function inspectionKeeper(amber=true){
  const [maps,outfits,makeHead,handModule]=await Promise.all([
    faceData(),wardrobe([keeper],amber,true),
    import('./miniature-portrait.js').then(m=>m.dailyPortraits()),
    import('./plan-player-hands.js')
  ])
  const root=new Group()
  const figure=buildFigure(root,keeper,maps,outfits[keeper],makeHead)
  const scan=await handModule.playerHands(figure.rig,figure.hands,{inspection:true}).catch(error=>{
    console.warn('主角手模未就绪，保留原手部动作',error)
  })
  return keeperActor(root,figure,scan)
}
