import * as T from '/three/three.module.js'
import {joint as group} from './sculpt.js'
import {angle,depth,actorScale,solveLeg,smooth} from '../core/gait.js'
import {strideHeight} from '../core/run-cycle.js'
import {palm,seatOffset,shoulderOffset,vertical} from './actor-contacts.js'
import {alignLongProp,carryingArm,longPropPose,wipeStock} from './long-prop.js'
import {actions} from '../core/actions.js'
import {clamp} from './lens.js'
import {mountPhone,phoneMotion} from './phone-motion.js'
import {socialPose} from './social-pose.js'
import {handIndex,phoneSide as carryingHand,skeleton} from '../core/actor-spec.js'
import {checkRig,handAnatomy} from './rig-binding.js'
import {splitPose} from './woodlot-motion.js'
import {fishingPose} from './fishing-motion.js'
import {gripTool} from './arm-reach.js'
import {harvestPose} from './harvest-motion.js'
import {homeBend,touchFixture} from './house-reach.js'
import {farmPose,farmBend} from './farm-motion.js'
import {workingArm} from './worktop-pose.js'
import {cleaningPose} from './housekeeping-motion.js'

export {handAnatomy}

const {sin,cos}=Math
// Roll the ankle about the contact patch of the boot. Keep the footprint
// in gait unchanged, including during the two-footed part of a slow step.
function ankleTarget(leg,weight,setback,floorSit){
  const {sign,forward,lift}=leg
  const back=smooth(88,230,-forward),front=smooth(86,193,forward)
  const rock=weight*(.265*back-.105*front)*(1-smooth(0,62,lift))
  const pivot=rock>0?108:-46
  const ankle=skeleton.ankleHeight
  const c=cos(rock),s=sin(rock)
  return {
    side:leg.side+sign*floorSit*111,
    forward:forward+setback+floorSit*(167+sign*42)+ankle*s+pivot*(1-c),
    lift:lift+pivot*s-ankle*(1-c),tilt:leg.tilt+rock
  }
}
export function actorRig(scene,id){
  const root=group(scene),pelvis=group(root,0,654),spine=group(pelvis)
  const head=group(spine,0,412)
  const limbs=[]
  const width=shoulderOffset(id)
  for(const sign of [-1,1]){
    const thigh=group(pelvis,skeleton.hipHalfWidth*sign),shin=group(thigh,0,-skeleton.thigh),boot=group(shin,0,-skeleton.shin)
    const arm=group(spine,width*sign,skeleton.shoulderY),elbow=group(arm,21*sign,-skeleton.upperArm)
    const hand=group(elbow,7*sign,-skeleton.forearm,8)
    const limb={sign,thigh,shin,boot,arm,elbow,hand,fingers:[]}
    limbs.push(limb)
  }
  const carried=group(spine),rifle=group(carried),bowl=group(carried)
  const ladle=group(limbs[0].hand),knife=group(limbs[0].hand),handset=group(limbs[1].hand)
  const rig={model:id,version:skeleton.version,root,pelvis,spine,head,limbs,rifle,bowl,ladle,knife,handset,update}
  checkRig(rig)
  let lean=0,swing=0,turn=0,nod=0,crouch=0,followGaze=0,initialized=false
  let floorReach=0
  const wrist=new T.Vector3(),origin=new T.Vector3()
  const relaxed=()=>({shoulder:0,flex:0,inward:0})
  const joints=[relaxed(),relaxed()]
  let showHandset,carryingSide
  function fitPhone(hand,sign){
    hand.add(handset)
    return mountPhone(handset,sign)
  }
  function update(p,dt){
    const g=p.gait
    if(!g)return
    const t=p.elapsed+g.style.offset,motion=p.gesture||actions[p.task].pose
    const cup=rig.cupPose
    const crank=p.cupMotion==='pump'?(p.cupProgress??0):0
    const pump=smooth(0,.16,crank)*(1-smooth(.82,1,crank))
    rig.expression?.(t,p)
    const damping=initialized?1-Math.exp(-dt*11):1
    const mix=(old,next)=>old+(next-old)*damping
    const working=['clean','stir','cut','serve','search','radio','write','inspect','warm','rummage'].includes(motion)
    const cleaning=motion==='clean'&&!p.phonePose&&!p.transfer&&!p.holding&&!cup
    const eating=p.task==='eat'&&g.seat>.88&&!p.phonePose
    const dining=eating||motion==='dishes'
    const cycle=t%4.2
    const lift=eating?smooth(.58,1.7,cycle)*(1-smooth(2.05,3.36,cycle)):0
    const holds=p.holding||motion==='carry'||motion==='serve'||dining||p.serving==='table'||p.serving==='sink'
    const stage=p.serving?p.serveProgress:p.active?.started?p.phase/p.active.duration:0
    const tool=p.active?.chore==='split'&&p.active.started?splitPose(p,stage):fishingPose(p)
    // A tall worker crouches further to reach the same bucket handle.
    const shoulderHeight=tool?646+skeleton.shoulderY*cos(tool.lean):0
    const toolDrop=tool?Math.min(tool.maxDrop??Infinity,
      Math.max(tool.drop/tool.scale,shoulderHeight-(tool.right[1]+40)/tool.scale)):0
    const rummaging=motion==='rummage'
    crouch=mix(crouch,rummaging?smooth(0,.18,stage)*(1-smooth(.68,.93,stage)):0)
    const sitting=g.seat,isSeated=sitting>.52
    const step=g.velocity
    const jog=g.run||0
    const wind=p.wind||0,tired=p.fatigue||0
    const floorSit=p.seat?0:p.recovery?.weight||0
    const bracing=4*floorSit*(1-floorSit)
    const pant=wind*sin(p.breathPhase||0)
    const study=motion==='look'||motion==='watch'
    const rising=4*sitting*(1-sitting)
    const relaxed=1-step
    const breath=(sin(t*1.87)*.76+sin(t*.73)*.35)*(1-wind)+1.72*pant
    const idle=sin(t*.83)+.39*sin(t*1.52)
    const drift=relaxed*(1-sitting)*(1-floorSit)*idle
    const ahead=clamp(angle(p.heading-(p.gaze??p.target)),-1.42,1.42)
    const free=!holds&&!working&&!cup&&!p.phonePose&&!p.transfer&&!tool&&!rummaging
    const sideLoad=free?(g.sideLoad||0):0,frontLoad=free?(g.frontLoad||0):0
    const narrow=Math.hypot(sideLoad,frontLoad)
    const shift=(g.style.sway*g.weight*(.91-.46*jog+.23*tired)+11*drift)*(1-.8*narrow)-32*sideLoad
    const lag=g.travel-g.cross
    const twist=-(.139+.043*jog)*(g.travel+.24*lag)
    const edge=(g.squeeze||0)*(free?1:.43)
    const hipYaw=twist-.08*g.turn+.21*edge
    followGaze+=(ahead-followGaze)*(1-Math.exp(-dt*4.8))
    const shoulderYaw=(.12+.067*jog)*(g.travel-.28*lag)+.35*followGaze+.042*drift+.68*edge
    // Transfer weight onto the support foot. Keep the head level relative
    // to the shoulders while the pelvis drops into each heel strike.
    const {back,drop}=seatOffset(p)
    // After the cup stops moving, come back up on the planted feet.
    const stoop=cup?.bend||p.housework?.bend||homeBend(p,stage)||farmBend(p,stage)
    floorReach=stoop||Math.max(0,floorReach-dt/.44)
    const bend=stoop||smooth(0,1,floorReach)
    const rise=step*(1-jog)*(1-.6*tired)*(1-sitting)*(1-floorSit)*(1-narrow)
    const hip=strideHeight(g)+rise*(4+4*g.roll)-4*relaxed+2*breath-drop-188*crouch-362*bend-toolDrop
      -tired*(9+8*step)-floorSit*(528-13*tired)
    lean=mix(lean,cup ? .08+.17*cup.extend-.08*cup.tip : rummaging?.48*crouch:eating?.14+.06*lift:working?(isSeated?.32:.29):motion==='wait'?.095:.036)
    root.rotation.y=Math.PI/2-p.heading
    root.scale.x=p.frameWidth??1
    const setback=112*crouch+back+165*bend+toolDrop*(tool?.chore==='split' ? .22 : .055)+floorSit*154+36*frontLoad
    pelvis.position.set(shift,hip,-setback)
    pelvis.rotation.y=hipYaw
    const compression=step*(.5-g.roll)
    spine.rotation.x=lean+.94*bend+.068*step+.065*jog+.18*g.accel+.016*breath+.43*rising+(working?(cleaning?.016:.052)*sin(t*3):0)
    spine.rotation.x+=.035*compression-.13*frontLoad
    spine.rotation.x+=.21*tired+.25*floorSit+.4*bracing+.025*pant
    spine.rotation.y=shoulderYaw-hipYaw
    spine.rotation.z=-(.034+.015*jog)*g.weight-.023*drift+(.06+.08*step)*g.turn+.138*sideLoad
    spine.rotation.z+=.31*(cup?.sink||0)-.09*pump
    if(pump)spine.rotation.x+=pump*(.15+.046*sin(4*Math.PI*crank))
    const glanceTarget=(.58-.18*step)*ahead+.18*step*followGaze
    turn=initialized?turn+clamp((glanceTarget-turn)*damping,-dt*3.8,dt*3.8):glanceTarget
    const holding=p.holding||p.transfer?.weight||p.serving==='table'
    const lookingDown=motion==='wait' ? .105 : holding ? .145 : .036
    nod=mix(nod,eating?.36-.12*lift:working?.24:study?-.085:lookingDown)
    const glance=sin(t*.85)*.67+.33*sin(t*1.87)
    head.rotation.set(nod-.145+.031*sin(t*2.1)-.067*step-.09*jog-.046*compression-.27*rising+.16*tired+.18*floorSit+.026*pant,
      turn+(eating?.12*(1-lift):cleaning?-.13+.056*sin(3.8*t):(study?.69:motion==='listen'?.09:.32)*glance*relaxed)-shoulderYaw*(.52+.26*step),
      .039*sin(t*1.38)+.041*g.weight+.016*relaxed-.106*sideLoad)
    if(free)head.rotation.x+=.105*step+.026*jog+(p.drowsiness||0)*(.055+.21*Math.max(0,sin(t*1.24))**4)*(1-step)
    if(p.signal){
      const u=p.signal.elapsed/1.65
      const wave=Math.sin(Math.PI*u)
      if(p.signal.sign==='nod')head.rotation.x+=.29*Math.sin(2*Math.PI*u)**2
      if(p.signal.sign==='turn')head.rotation.y+=.72*wave*wave
      if(p.signal.sign==='bow'){spine.rotation.x+=.24*wave;head.rotation.x+=.15*wave}
    }
    const beat=socialPose(p)
    if(beat){
      head.rotation.x+=beat.nod
      head.rotation.y+=beat.yaw
      spine.rotation.x+=beat.lean
    }
    if(cup){
      head.rotation.x+=.12*cup.extend-.21*cup.tip
      head.rotation.y*=1-.9*cup.sip
    }
    if(tool){
      spine.rotation.set(tool.lean,tool.twist??(-.08*(tool.lift??0)),0)
      head.rotation.set(.4-tool.lean*.5,0,0)
    }
    const equipped=p.profile.equipment?.includes('rifle')&&(!p.daily||['clean','watch','patrol'].includes(motion))
    rifle.visible=!tool&&!cup&&!!p.profile.skills?.firearms&&(equipped||p.seatTask==='clean')
    bowl.visible=!tool&&!cup&&holds&&!p.holding&&!p.transfer&&!rifle.visible
    bowl.userData.meal=eating?{cycle,lift}:null
    carried.position.set(0,158-35*sitting+7*breath,232-21*sitting)
    carried.rotation.x=-spine.rotation.x
    const propPose=rifle.visible?longPropPose(sitting):null
    ladle.visible=!tool&&!cup&&motion==='stir'
    knife.visible=!tool&&!cup&&motion==='cut'
    const side=carryingHand(p),phoneSide=handIndex(side)
    const device=p.phonePose
    if(!device&&showHandset){
      showHandset.reset()
      showHandset=null
      handset.position.set(0,-47,8)
      handset.quaternion.identity()
      handset.scale.x=1
    }
    handset.visible=!device&&motion==='phone'
    if(handset.visible&&handset.parent!==limbs[phoneSide].hand)limbs[phoneSide].hand.add(handset)
    swing=mix(swing,working?1:0)
    const rollWeight=step*(1-jog)*(1-sitting)*(1-floorSit)*(1-.7*Math.abs(g.turn))
    for(const [index,{sign,thigh,shin,boot,arm,elbow,hand,fingers}] of limbs.entries()){
      const leg=g.legs[index]
      // Keep both soles on their planted marks while the hips move back.
      const foot=ankleTarget(leg,rollWeight,setback,floorSit)
      // At ground level the ankle and hip are nearly level. Open the knees
      // around the vertical axis instead of rolling the leg through the floor.
      const hipX=thigh.position.x+shift
      const spread=floorSit?Math.atan2(foot.side-hipX,foot.forward)*smooth(.45,.9,floorSit):0
      if(spread){
        const x=foot.side-hipX,z=foot.forward
        foot.side=hipX+x*cos(spread)-z*sin(spread)
        foot.forward=z*cos(spread)+x*sin(spread)
      }
      const solved=solveLeg(foot,hipX,hip+thigh.position.y,hipYaw,
        -shin.position.y*thigh.scale.y,-boot.position.y*thigh.scale.y*shin.scale.y)
      thigh.rotation.order='YZX'
      thigh.rotation.y=spread
      thigh.rotation.x=solved.thigh
      thigh.rotation.z=clamp(solved.side,-.41,.41)
      shin.rotation.x=solved.knee
      boot.rotation.x=-(solved.thigh+solved.knee)+foot.tilt
      boot.rotation.z=-thigh.rotation.z
      // Let the supporting heel pivot as the knee turns. The toes should
      // never aim through the other shoe on a tight change of heading.
      const toe=sign*angle(p.heading-leg.yaw)
      boot.rotation.y=sign*(clamp(toe,-.13,.52)+.095)-hipYaw
      const follow=sign*(g.travel+.22*lag)
      const recoil=sign*lag
      const carry=propPose&&sign>0?carryingArm(propPose,step,follow):null
      // The forearm folds on the forward stroke, then trails the upper
      // arm back. Carrying, working and hand-off poses take precedence.
      let shoulder=.087+.36*follow*g.style.arm+.055*breath+.05*sign*drift
      let flex=.33+.16*step-.17*follow+.085*recoil+.049*sin(t*2+sign),inward=.085
      shoulder+=jog*(.28+(.24+.2*g.style.arm)*follow-shoulder)-tired*(.14*follow+.115)
      flex+=jog*(1.54-.105*follow+.045*recoil-flex)-tired*.11
      inward+=jog*(.13-.07*follow)
      const tuck=Math.max(Math.abs(edge),sign*sideLoad)
      shoulder+=tuck*(.36*frontLoad-.13-shoulder)
      flex+=tuck*(.99-.38*frontLoad-flex)
      inward+=tuck*.11
      if(cup&&index===0){
        shoulder=-.2-.42*cup.extend
        flex=1.4+.76*cup.sip-.36*cup.extend
        inward=.16+.17*cup.sip
      }else if(p.transfer||p.holding){
        const extension=p.transfer?.extend||0,amount=p.transfer?.weight??1
        const sip=p.sip||0
        shoulder+=amount*(-.23-.49*extension-.33*sip-shoulder)
        flex+=amount*(1.44-.24*extension+.93*sip-flex)
        inward=.34-.085*extension+.15*sip
      }else if(rummaging){
        const raise=smooth(.2,.43,stage),lift=smooth(.6,.78,stage)
        const retract=smooth(.76,.95,stage),reach=smooth(.04,.2,stage)*(1-retract)
        const dig=smooth(.44,.51,stage)*(1-lift)
        shoulder+=reach*(-.72-.53*raise+.91*dig)
        flex+=reach*(.4+.33*lift+.21*dig*sin(stage*59))
        inward=.1+.16*dig*(1+sign*sin(stage*48))+.35*retract
        if(sign>0&&stage>.43){shoulder+=.68*reach;flex+=.24*reach}
      }else if(carry){
        shoulder=carry.shoulder;flex=carry.flex;inward=carry.inward
      }else if(propPose&&sitting>0){
        const amount=smooth(.39,.92,sitting)
        const stroke=cleaning?.55*sin(t*3.8):0
        shoulder+=amount*(-.21+.06*stroke-shoulder)
        flex+=amount*(1.56+.085*stroke-flex)
        inward+=amount*(.55+.34*stroke-inward)
      }else if(p.serving==='pot'&&stage>0){
        const reach=smooth(0,.8,stage)
        shoulder-=.68*reach;flex+=.69*reach;inward=.12+.23*reach
      }else if(holds){
        shoulder=-.26;flex=1.31+(index===0?.93*lift:0);inward=.36+.15*lift
        if(p.serving==='table'){
          const place=smooth(.05,1,stage)
          shoulder-=.38*place;flex-=.66*place
        }
        if(motion==='dishes'&&sign<0){flex+=.16*sin(5*t);inward+=.13*cos(5*t)}
      }else if(['search','radio','inspect'].includes(motion)){
        const contact=smooth(0,.31,stage)*(1-smooth(.78,1,stage))
        if(sign<0){
          shoulder-=contact*(motion==='radio'?1.02:motion==='search'?.94:.63)
          flex+=contact*(motion==='search'?.82*stage:.47)
          inward=.32+contact*(motion==='radio'?.11*sin(stage*26):.09)
        }else{shoulder-=.27*contact;flex+=.64*contact}
      }else if(working){
        ({shoulder,flex,inward}=workingArm(motion,t,sign))
      }else if(!device&&motion==='phone'&&index===phoneSide){shoulder=-.54;flex=1.98;inward=.35}
      else if(motion==='listen'&&sign<0){flex=.57+.33*sin(t*3);shoulder=-.15}
      else if(motion==='rest'){inward=.35;flex=1.42;shoulder=.12}
      if(beat&&!equipped&&!holds&&!working&&!device&&!p.holding&&!p.transfer&&!rummaging&&(beat.both||sign<0)){
        shoulder-=beat.reach
        flex+=beat.arm
        inward+=beat.close
      }
      if(floorSit&&!cup&&!holds&&!carry&&!device){
        shoulder+=(-.62-shoulder)*floorSit
        flex+=(1.38-flex)*floorSit
        inward+=(.07-inward)*floorSit
      }
      const j=joints[index]
      // The carrying arm already follows the eased seat track. A second
      // lag here would lower the hand before the stock clears the knees.
      if(carry||!initialized){
        j.shoulder=shoulder;j.flex=flex;j.inward=inward
      }else{
        j.shoulder+=(shoulder-j.shoulder)*(1-Math.exp(-dt*(11+13*step)))
        j.flex=mix(j.flex,flex);j.inward=mix(j.inward,inward)
      }
      const open=carry?.open??(.116+.073*swing+.05*step+.029*sin(t*1.8+sign)-.105*tuck)
      arm.position.y=skeleton.shoulderY+sign*(6*g.weight+4*drift)+4*breath
      arm.rotation.set(j.shoulder,sign*.045,sign*open)
      hand.rotation.y=motion==='radio'?.4*sin(18*stage):sign*(.26+.11*idle)*(1-swing)*(p.holding||p.transfer?0:1)
      hand.rotation.z=-sign*(.1+.064*breath)
      hand.rotation.x=.06+.136*sign*g.cross-.064*recoil
      const fist=free&&!isSeated&&!propPose&&!p.serving?smooth(.01,.96,jog):0
      limbs[index].relaxHand?.(.72*fist)
      hand.rotation.x-=fist*(.092+.03*follow)
      hand.rotation.y+=sign*fist*.18
      handAnatomy(hand,p.effect)
      for(const [n,finger] of fingers.entries()){
        finger.visible=n<4||p.effect.fingers===6
        finger.rotation.x=(n-1.5)*.07
        const curled=holds||isSeated||(propPose&&sign>0)||(device?.pose>.64&&index===phoneSide)
        const rest=.14+.39*smooth(.06,.95,jog)+.052*step-.034*follow
        finger.rotation.z=-sign*((curled?.88:rest)+.07*n+.059*sin(1.9*t+n*.44))
      }
      elbow.rotation.order='YXZ'
      elbow.rotation.set(-j.flex,-sign*j.inward,0)
    }
    initialized=true
    if(tool)gripTool(rig,tool)
    if(p.active?.treePick||rig.harvest)harvestPose(rig,p)
    if(p.active?.homeReach||rig.returnGrip)touchFixture(rig,p,stage,dt)
    farmPose(rig,p,stage)
    if(p.housework||p.active?.floorTool||rig.cleaners)cleaningPose(rig,p,t,dt)
    if(knife.visible||ladle.visible||p.serving)rig.worktop?.(p,t)
    if(device){
      if(!showHandset||carryingSide!==phoneSide){
        carryingSide=phoneSide
        showHandset=phoneMotion({limbs,neck:head},side,fitPhone)
      }
      showHandset(device,t,!p.memory.state.admitted)
    }
    rig.drape?.(limbs,spine.rotation.x)
    if(propPose)alignLongProp(rifle,limbs[1].hand,wrist,propPose,t)
    wipeStock(rifle,limbs[0],cleaning&&propPose?propPose.lap:0,t)
    if(p.holding||p.transfer||rummaging){
      root.updateWorldMatrix(true,true)
      scene.getWorldPosition(origin)
      const scale=actorScale(p)
      p.palms=limbs.map(({hand})=>{
        wrist.set(...palm).applyMatrix4(hand.matrixWorld)
        return [(wrist.x-origin.x)*scale,
          (wrist.z*depth-wrist.y*vertical)*scale]
      })
    }
  }
  return rig
}
