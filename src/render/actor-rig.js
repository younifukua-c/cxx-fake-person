import * as T from '/three/three.module.js'
import {joint as group} from './sculpt.js'
import {angle,solveLeg,smooth} from '../core/gait.js'
import {actions} from '../core/actions.js'
import {clamp} from './lens.js'

const {sin,cos}=Math
// Shared contacts, movement and expression timing for both the sculpted
// figures and cut-paper silhouettes. Local units are 1100 per actor.
export function actorRig(scene,id){
  const root=group(scene),pelvis=group(root,0,654),spine=group(pelvis)
  const head=group(spine,0,412)
  const limbs=[]
  const width={zhou:123,gu:141,dad:126,mom:115}[id]
  for(const sign of [-1,1]){
    const thigh=group(pelvis,64*sign),shin=group(thigh,0,-279),boot=group(shin,0,-276)
    const arm=group(spine,width*sign,326),elbow=group(arm,21*sign,-184)
    const hand=group(elbow,7*sign,-186,8)
    const limb={sign,thigh,shin,boot,arm,elbow,hand,fingers:[]}
    limbs.push(limb)
  }
  const carried=group(spine),rifle=group(carried),bowl=group(carried)
  const ladle=group(limbs[0].hand),knife=group(limbs[0].hand),handset=group(limbs[1].hand)
  const rig={root,pelvis,spine,head,limbs,rifle,bowl,ladle,knife,handset,update}
  let lean=0,swing=0,turn=0,nod=0,crouch=0,followGaze=0
  const wrist=new T.Vector3(),origin=new T.Vector3()
  const relaxed=()=>({shoulder:0,flex:0,inward:0})
  const joints=[relaxed(),relaxed()]
  function update(p,dt){
    const g=p.gait
    if(!g)return
    const t=p.elapsed+g.style.offset,motion=p.gesture||actions[p.task].pose
    rig.expression?.(t)
    const damping=1-Math.exp(-dt*11)
    const mix=(old,next)=>old+(next-old)*damping
    const working=['clean','stir','cut','serve','search','radio','write','inspect','warm','rummage'].includes(motion)
    const holds=p.holding||motion==='carry'||motion==='serve'
    const stage=p.active?.started?p.phase/p.active.duration:0
    const rummaging=motion==='rummage'
    crouch=mix(crouch,rummaging?smooth(0,.18,stage)*(1-smooth(.68,.93,stage)):0)
    const sitting=g.seat,isSeated=sitting>.52
    const step=g.velocity
    const study=motion==='look'||motion==='watch'
    const rising=4*sitting*(1-sitting)
    const relaxed=1-step
    const breath=sin(t*1.87)*.76+sin(t*.73)*.35
    const idle=sin(t*.83)+.39*sin(t*1.52)
    const drift=relaxed*(1-sitting)*idle
    const ahead=clamp(angle(p.heading-(p.gaze??p.target)),-1.42,1.42)
    const shift=g.style.sway*g.weight+11*drift
    const twist=-.145*g.travel
    const hipYaw=twist-.08*g.turn
    followGaze+=(ahead-followGaze)*(1-Math.exp(-dt*4.8))
    const shoulderYaw=-twist*.86+.35*(isSeated?followGaze:ahead)+.042*drift
    // Transfer weight onto the support foot. Keep the head level relative
    // to the shoulders while the pelvis drops into each heel strike.
    const hip=650-(39-39*g.roll)*step-4*relaxed+2*breath-231*sitting-188*crouch
    lean=mix(lean,rummaging?.48*crouch:working?(isSeated?.32:.29):motion==='wait'?.095:.036)
    root.rotation.y=Math.PI/2-p.heading
    const setback=112*crouch+259*sitting
    pelvis.position.set(shift,hip,-setback)
    pelvis.rotation.y=hipYaw
    spine.rotation.x=lean+.097*step+.16*g.accel+.016*breath+.43*rising+(working?.052*sin(t*3):0)
    spine.rotation.y=shoulderYaw-hipYaw
    spine.rotation.z=-.043*g.weight-.023*drift+.064*g.turn
    turn=mix(turn,ahead*.58)
    const holding=p.holding||p.transfer?.weight
    const lookingDown=motion==='wait' ? .105 : holding ? .145 : .036
    nod=mix(nod,working?.24:study?-.085:lookingDown)
    const glance=sin(t*.85)*.67+.33*sin(t*1.87)
    head.rotation.set(nod-.145+.031*sin(t*2.1)-.091*step-.27*rising,
      turn+(study?.69:motion==='listen'?.09:.32)*glance*relaxed-shoulderYaw*.52,
      .039*sin(t*1.38)+.041*g.weight+.016*relaxed)
    const equipped=p.profile.equipment?.includes('rifle')
    rifle.visible=equipped||isSeated&&p.seatTask==='clean'
    bowl.visible=holds&&!p.holding&&!p.transfer
    carried.position.set(0,(isSeated?123:158)+7*breath,isSeated?211:232)
    carried.rotation.x=-spine.rotation.x
    const onLap=smooth(.28,.95,sitting)
    rifle.rotation.set(0,-1.47*(1-onLap),-.56+(.73+.046*sin(t*2.9))*onLap,'YXZ')
    ladle.visible=motion==='stir'
    knife.visible=motion==='cut'
    handset.visible=motion==='phone'
    swing=mix(swing,working?1:0)
    for(const [index,{sign,thigh,shin,boot,arm,elbow,hand,fingers}] of limbs.entries()){
      const leg=g.legs[index]
      // Keep both soles on their planted marks while the hips move back.
      const foot=setback>.001?{...leg,forward:leg.forward+setback}:leg
      const solved=solveLeg(foot,64*sign+shift,hip,hipYaw)
      thigh.rotation.order='ZXY'
      thigh.rotation.x=solved.thigh
      thigh.rotation.z=clamp(solved.side,-.41,.41)
      shin.rotation.x=solved.knee
      boot.rotation.x=-(solved.thigh+solved.knee)+leg.tilt
      boot.rotation.z=-thigh.rotation.z
      boot.rotation.y=clamp(angle(p.heading-leg.yaw)-hipYaw,-.52,.52)+sign*.095
      const follow=sign*(g.travel*1.29-g.cross*.29)
      let shoulder=.087+.41*follow*g.style.arm+.055*breath+.05*sign*drift
      let flex=.33+.20*step-.14*follow+.049*sin(t*2+sign),inward=.085
      if(p.transfer||p.holding){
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
      }else if((isSeated&&p.seatTask==='clean')||holds){
        shoulder=isSeated?-.14:-.26;flex=isSeated?1.43:1.31;inward=.36
        if(isSeated&&motion==='clean'&&sign===-1){inward=.55+.34*sin(t*4);flex+=.13*sin(t*4);shoulder+=.09*sin(t*4)}
      }else if(equipped&&sign>0){
        shoulder=.04+.11*follow;flex=.26+.05*step;inward=.03
      }else if(['search','radio','inspect'].includes(motion)){
        const contact=smooth(0,.31,stage)*(1-smooth(.78,1,stage))
        if(sign<0){
          shoulder-=contact*(motion==='radio'?1.02:motion==='search'?.94:.63)
          flex+=contact*(motion==='search'?.82*stage:.47)
          inward=.32+contact*(motion==='radio'?.11*sin(stage*26):.09)
        }else{shoulder-=.27*contact;flex+=.64*contact}
      }else if(working){
        shoulder=-.61;flex=.66;inward=.13
        if(sign<0){
          const stroke=sin(t*(motion==='cut'?11:4.1))
          shoulder+=stroke*(motion==='stir'?.15:.11)
          flex+=stroke*(motion==='cut'?.34:.14)
          inward+=motion==='stir'?.36*cos(t*4.1):.1*sin(t*3)
        }
      }else if(motion==='phone'&&sign>0){shoulder=-.54;flex=1.98;inward=.35}
      else if(motion==='listen'&&sign<0){flex=.57+.33*sin(t*3);shoulder=-.15}
      else if(motion==='rest'){inward=.35;flex=1.42;shoulder=.12}
      const j=joints[index]
      j.shoulder+=(shoulder-j.shoulder)*(1-Math.exp(-dt*(11+13*step)))
      j.flex=mix(j.flex,flex);j.inward=mix(j.inward,inward)
      const open=.116+.073*swing+.05*step+.029*sin(t*1.8+sign)
      arm.position.y=326+sign*(6*g.weight+4*drift)+4*breath
      arm.rotation.set(j.shoulder,sign*.045,sign*open)
      hand.rotation.y=motion==='radio'?.4*sin(18*stage):sign*(.26+.11*idle)*(1-swing)*(p.holding||p.transfer?0:1)
      hand.rotation.z=-sign*(.1+.064*breath)
      hand.rotation.x=.06+.136*sign*g.cross
      for(const [n,finger] of fingers.entries()){
        finger.visible=n<4||p.effect.fingers===6
        finger.rotation.x=(n-1.5)*.07
        const curled=holds||isSeated||(equipped&&sign>0)
        finger.rotation.z=-sign*((curled?.88:.14)+.07*n+.059*sin(1.9*t+n*.44))
      }
      elbow.rotation.order='YXZ'
      elbow.rotation.set(-j.flex,-sign*j.inward,0)
    }
    rig.drape?.(limbs,spine.rotation.x)
    if(rifle.visible){
      // The grip follows the palm when rising. Only the seated pose rests
      // across both knees, independent of which way the head turns.
      limbs[1].hand.localToWorld(wrist.set(-9,-45,2))
      carried.worldToLocal(wrist)
      rifle.position.copy(wrist).multiplyScalar(1-onLap)
    }
    if(p.holding||p.transfer||rummaging){
      root.updateWorldMatrix(true,true)
      scene.getWorldPosition(origin)
      p.palms=limbs.map(({hand})=>{
        wrist.set(0,-49,5).applyMatrix4(hand.matrixWorld)
        const scale=(p.height+(p.y-627)*.104)/1100
        return [(wrist.x-origin.x)*scale,
          (wrist.z*.458-wrist.y*.889)*scale]
      })
    }
  }
  return rig
}
