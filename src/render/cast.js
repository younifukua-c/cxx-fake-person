import {huntingProp} from './hunting-prop.js'
import {fieldCoat} from './wardrobe.js'
import * as T from '/three/three.module.js'
import {sheet,skin,surface} from './surface.js'
import {angle,solveLeg,smooth} from '../core/gait.js'
import {actions} from '../core/actions.js'
import {clamp} from './lens.js'

const cuts={zhou:[226,605,1026],dad:[222,603,1021],mom:[226,605,1021],gu:[228,614,1021]}
const {sin,cos}=Math
const group=(parent,x=0,y=0,z=0)=>{
  const joint=new T.Group()
  parent.add(joint)
  joint.position.set(x,y,z)
  return joint
}

// The natural arm position hides the fabric below it on the side view.
// Sample adjacent fabric from the back view for those strips. Each sleeve
// and wrist follows its own seam down the arm instead of borrowing trousers.
function tailoring(id){
  const [front,side,back]=cuts[id]
  return (part,x,y,z,cx)=>{
    let u=front+.94*x,v=side-z,w=back-.94*x
    if(part==='leg'&&y<795||part==='coat'&&y>311){
      const edge=part==='leg'?108:104
      const a=clamp(x,-edge,edge)
      const direction=Math.sign(x)||1
      const strip=direction*(72+z*.22)
      const fade=part==='leg'?clamp((781-y)/51,0,1):clamp((y-311)/57,0,1)
      u+=fade*(front+a-u)
      w+=fade*(back-a-w)
      // Select from this character's shirt, apron or pants, away from the arm.
      const cloth=id==='mom'&&y>450&&y<778?front+strip:back-strip
      v+=fade*(cloth-v)
    }
    if(part==='sleeve'||part==='hand'){
      const sign=Math.sign(cx)
      const k=clamp((y-264)/153,0,1)
      const centre=(1-k)*127+k*156
      const outside=(x-cx)*(y<417?.67:.55)
      u=front+sign*centre+outside
      w=back-sign*centre-outside
      v=side+24-clamp((y-384)/252,0,1)*61-z*.62
      if(id==='zhou'&&y>469){
        const palm=clamp((y-469)/105,0,1)
        v=front+sign*(152+6*palm)-z*.31
        // A narrow strip of rolled forearm has skin on all sides.
        u=front+sign*(153+6*palm)+outside*.75
        w=back-sign*(154+5*palm)-outside*.75
      }
    }
    if(part==='bag')u=v=w=back-clamp(x,22,122)
    return [u,v,w]
  }
}
function model(scene,id,texture){
  const fit={mini:true,centres:cuts[id],project:tailoring(id)}
  const cloth=skin(texture,texture)
  if(id==='gu'){
    // Cool exterior fill over the olive canvas, warm light on the face.
    cloth.fragmentShader=cloth.fragmentShader.replace('c*lighting*vec3(.91,.97,1.04)',
      'c*lighting*mix(vec3(1.05,.96,.88),vec3(.71,1.04,.86),smoothstep(.14,.23,1.-views.w)*(1.-smoothstep(.46,.52,1.-views.w)))')
  }else cloth.fragmentShader=cloth.fragmentShader.replace('vec3(.91,.97,1.04)','vec3(1.23,.91,.69)')
  cloth.vertexShader=cloth.vertexShader.replace('lighting=.76+.34*max(0.,n.z)+.06*n.x;',
    'lighting=.61+.39*max(0.,n.z)-.18*n.x+.17*max(0.,n.y);')
  cloth.fragmentShader=cloth.fragmentShader.replace('vec3(.004,.009,.014)*rim','vec3(.014,.008,.004)*rim')
  const root=group(scene),pelvis=group(root,0,654),spine=group(pelvis)
  const geometry=(joint,origin,rings,type='coat')=>{
    const mesh=surface(rings,origin,fit,cloth,type)
    joint.add(mesh);mesh.position.set(0,0,0)
    return mesh
  }
  // Blend on the same continuous mesh across each joint. The child
  // transform acts about its pivot, with a softer influence at the seam.
  const bindings=[]
  function bind(mesh,joint,center,radius,reverse=false){
    const attr=mesh.geometry.getAttribute('position')
    const base=attr.array.slice()
    const points=[]
    for(let i=0;i<attr.count;i++){
      const a=clamp(.5+(center-attr.getY(i))/(2*radius),0,1)
      const w=a*a*(3-2*a)
      if(w>0)points.push([i,w])
    }
    const q=new T.Quaternion(),delta=new T.Vector3()
    attr.setUsage(T.DynamicDrawUsage)
    bindings.push(()=>{
      q.copy(joint.quaternion)
      if(reverse)q.invert()
      for(const [i,w] of points){
        const x=base[i*3],y=base[i*3+1],z=base[i*3+2]
        delta.set(x,y,z).sub(joint.position).applyQuaternion(q).add(joint.position)
        attr.setXYZ(i,x+w*(delta.x-x),y+w*(delta.y-y),z+w*(delta.z-z))
      }
      attr.needsUpdate=true
    })
  }
  const mother=id==='mom',slim=id==='zhou'
  const hip=[0,576,0],width=mother?.93:slim?.95:1.07
  const coat=geometry(spine,hip,[[175,0,49,40,-43],[208,0,101,54,-72],[245,0,131,80,-93],[318,0,121,97,-85],
    [419,0,105,91,-84],[493,0,112,94,-84],[555,0,117,86,-81],[628,0,118,87,-76],[644,0,91,71,-68]]
    .map(([y,x,w,f,b])=>[y,x,w*width,f,b]))
  bind(coat,spine,105,149,true)
  if(id==='gu')fieldCoat(spine,texture)
  if(id==='gu')geometry(pelvis,hip,[[443,79,51,-63,-76],[457,79,68,-65,-126],[568,77,66,-65,-137],[597,74,52,-80,-111]],'bag')
  if(mother)geometry(pelvis,hip,[[470,0,122,98,-25],[554,0,132,99,-27],[641,0,143,105,-28],[759,0,145,106,-32]])
  geometry(spine,hip,[[116,0,32,35,-48],[181,0,39,48,-42],[226,0,52,45,-59]],'neck')
  const head=group(spine,0,412)
  geometry(head,[0,164,0],[[22,0,1,2,-1],[26,0,36,40,-45],[39,0,56,58,-61],
    [63,0,67,69,-75],[89,0,67,69,-72],[109,0,63,65,-60],[132,0,59,74,-51],[151,0,49,65,-27],
    [170,0,40,62,1],[180,0,22,53,24],[182,0,4,43,40]],'head')
  if(mother)geometry(head,[0,164,0],[[70,0,5,-61,-68],[86,0,32,-51,-111],[120,0,36,-41,-123],[144,0,9,-50,-83]],'hair')
  head.scale.set(1.085,1.07,1.11)
  const limbs=[]
  for(const sign of [-1,1]){
    const mirror=rings=>rings.map(([y,x,r,f,b])=>[y,sign*x,r,f,b])
    const thigh=group(pelvis,64*sign),shin=group(thigh,0,-279),boot=group(shin,0,-276)
    const pants=geometry(thigh,[64*sign,576,0],mirror([
      [533,64,49,65,-60],[599,64,65,82,-79],[677,64,62,77,-66],
      [749,64,58,65,-58],[816,64,49,57,-48],[851,64,50,57,-51],[880,64,46,52,-50],
      [937,65,51,52,-63],[1023,66,44,55,-56],[1092,66,43,52,-47],[1154,66,37,39,-39]]),'leg')
    bind(pants,shin,-279,64)
    geometry(boot,[64*sign,1131,0],mirror([[1103,64,36,46,-39],[1166,64,38,61,-58],[1209,64,44,122,-57],
      [1232,64,43,126,-57],[1239,64,6,41,28]]),'boot')
    const arm=group(spine,120*sign*width,326),elbow=group(arm,23*sign,-184)
    const sleeve=geometry(arm,[116*sign,250,0],mirror([
      [207,104,13,13,-18],[221,113,33,40,-39],[255,123,45,55,-56],[335,134,41,54,-52],
      [410,139,38,46,-41],[435,139,39,46,-42],[452,139,slim?39:37,46,-42],[462,139,slim?31:37,43,-38],
      [486,140,slim?30:36,41,-35],[554,143,slim?23:34,37,-27],[614,146,slim?19:27,31,-20],[636,146,18,23,-15]]),'sleeve')
    bind(sleeve,elbow,-184,49)
    const hand=group(elbow,7*sign,-186,8)
    geometry(hand,[146*sign,620,8],mirror([[607,146,16,30,-11],[642,146,20,37,-15],
      [669,146,16,39,-15],[676,146,13,34,-12]]),'hand')
    const fingers=[]
    for(let n=0;n<5;n++){
      const finger=group(hand,0,-47,24-n*11)
      const length=[48,54,51,42,36][n]
      geometry(finger,[146*sign,667,10],mirror([[660,146,6,17,3],[679,146,7,17,4],
        [667+length,143,5,15,5],[672+length,142,2,13,7]]),'hand')
      fingers.push(finger)
    }
    const thumb=group(hand,-sign*13,-36,18)
    thumb.rotation.z=-sign*.28
    geometry(thumb,[146*sign,662,14],mirror([[648,146,7,23,6],[667,146,8,24,5],[687,146,6,21,9],[693,146,2,17,12]]),'hand')
    limbs.push({sign,thigh,shin,boot,arm,elbow,hand,fingers})
  }
  function prop(holder,size,position,color){
    const o=new T.Mesh(new T.BoxGeometry(...size),new T.MeshStandardMaterial({color}))
    holder.add(o);o.position.set(...position)
    return o
  }
  const carried=group(spine)
  const rifle=group(carried)
  huntingProp(rifle)
  const bowl=group(carried)
  const dish=new T.Mesh(new T.CylinderGeometry(79,47,54,24),new T.MeshStandardMaterial({color:0xe1d9bd}))
  bowl.add(dish)
  const ladle=group(limbs[0].hand)
  prop(ladle,[10,161,10],[0,-58,10],0xad7234)
  const handset=group(limbs[1].hand)
  prop(handset,[58,117,14],[0,-47,8],0x0c1113)
  const knife=group(limbs[0].hand)
  prop(knife,[6,38,104],[0,-34,34],0xb3b1a5)
  let lean=0,swing=0,turn=0,nod=0,crouch=0,followGaze=0
  const wrist=new T.Vector3()
  const relaxed=()=>({shoulder:0,flex:0,inward:0})
  const joints=[relaxed(),relaxed()]
  function update(p,dt){
    const g=p.gait
    if(!g)return
    const t=p.elapsed+g.style.offset,motion=p.gesture||actions[p.task].pose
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
    nod=mix(nod,working?.24:study?-.11:motion==='wait'?.105:.015)
    const glance=sin(t*.85)*.67+.33*sin(t*1.87)
    head.rotation.set(nod+.041*sin(t*2.1)-.105*step-.27*rising,
      turn+(study?.69:motion==='listen'?.09:.32)*glance*relaxed-shoulderYaw*.52,
      .052*sin(t*1.38)+.05*g.weight)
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
      let shoulder=.135+.41*follow*g.style.arm+.055*breath+.05*sign*drift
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
      const open=.09+.073*swing+.05*step+.024*sin(t*1.8+sign)
      arm.position.y=326+sign*(6*g.weight+4*drift)+4*breath
      arm.rotation.set(j.shoulder,sign*.045,sign*open)
      hand.rotation.y=motion==='radio'?.4*sin(18*stage):0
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
    if(rifle.visible){
      // The grip follows the palm when rising. Only the seated pose rests
      // across both knees, independent of which way the head turns.
      limbs[1].hand.localToWorld(wrist.set(-9,-45,2))
      carried.worldToLocal(wrist)
      rifle.position.copy(wrist).multiplyScalar(1-onLap)
    }
    for(const deform of bindings)deform()
    if(p.holding||p.transfer||rummaging){
      root.updateWorldMatrix(true,true)
      p.palms=limbs.map(({hand})=>{
        wrist.set(0,-49,5).applyMatrix4(hand.matrixWorld)
        const scale=(p.height+(p.y-627)*.104)/1100
        return [(wrist.x-scene.parent.position.x)*scale,
          (wrist.z*.458-wrist.y*.889)*scale]
      })
    }
  }
  return update
}

// Render the four articulated actors into separate cells of one transparent
// orthographic pass. The floor compositor can then place furniture between them.
export async function cast(){
  const board=document.createElement('canvas')
  const gl=board.getContext('webgl2',{alpha:true,antialias:true})
  const ids=Object.keys(cuts)
  const maps=await Promise.all(ids.map(id=>new Promise((resolve,reject)=>{
    const map=sheet(id+'-turn')
    const wait=()=>map.image?resolve(map):requestAnimationFrame(wait)
    wait()
    setTimeout(()=>reject(Error('Missing character '+id)),15000)
  })))
  if(!gl)return fallback(ids)
  const renderer=new T.WebGLRenderer({canvas:board,context:gl,alpha:true,antialias:true})
  const scene=new T.Scene()
  const camera=new T.OrthographicCamera(-2550,2550,1370,-300,1,10000)
  camera.position.set(0,2320,4500);camera.lookAt(0,0,0)
  scene.add(new T.HemisphereLight(0xffe7b3,0xb88463,2.2))
  renderer.setSize(1760,576,false)
  const cells=ids.map((_,i)=>group(scene,(i-1.5)*1275))
  const variants=cells.map(()=>new Map())
  function pose(p,dt){
    const slot=ids.indexOf(p.id)
    const key=p.profile.appearance.model
    const cache=variants[slot]
    if(!cache.has(key)){
      const node=group(cells[slot])
      cache.set(key,{node,update:model(node,key,maps[ids.indexOf(key)])})
    }
    for(const [name,item] of cache)item.node.visible=name===key
    cache.get(key).update(p,dt)
  }
  let last=-1
  return {
    frame(people){
      const t=people[0].elapsed
      const dt=last<0||t<last?.12:Math.min(t-last,.12)
      last=t
      for(const p of people)pose(p,dt)
      renderer.render(scene,camera)
    },
    paint(c,p,h){
      const s=h/1100
      c.drawImage(board,ids.indexOf(p.id)*440+3,0,434,576,p.x-630*s,p.y-1370*s,1260*s,1670*s)
    }
  }
}

async function fallback(ids){
  const sheets={}
  await Promise.all(ids.map(async id=>{
    const image=new Image()
    image.src='/art/'+id+'-turn.webp';await image.decode()
    const c=document.createElement('canvas');c.width=c.height=1254
    const ctx=c.getContext('2d')
    ctx.drawImage(image,0,0,1254,1254)
    const d=ctx.getImageData(0,0,1254,1254)
    for(let i=0;i<d.data.length;i+=4)if(Math.min(d.data[i],d.data[i+2])-d.data[i+1]>54)d.data[i+3]=0
    ctx.putImageData(d,0,0)
    sheets[id]=c
  }))
  return {
    frame(){},
    paint(c,p,h){
      const vertical=sin(p.heading),side=Math.abs(vertical)<.64
      const cx=cuts[p.profile.appearance.model][side?1:vertical>0?0:2]
      c.save();c.translate(p.x,p.y);c.scale(side?-p.dir:1,1)
      c.drawImage(sheets[p.profile.appearance.model],cx-206,0,412,1240,-h/6,-h+2*sin(p.elapsed*2),h/3,h)
      c.restore()
    }
  }
}
