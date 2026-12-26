import * as T from '/three/three.module.js'
import {actorRig,handAnatomy} from './actor-rig.js'
import {checkRig} from './rig-binding.js'
import {form,joint,oval,seam} from './sculpt.js'
import {wardrobe} from './miniature-fabric.js'
import {legClothes,sleeves,dress} from './miniature-costume.js'
import {levelAnkle,fitBoot,standingHip} from './footwear.js'
import {inspectionHead} from './inspection-head.js'
import {liveExpression} from './inspection-person-expression.js'
import {shearling,rainShell} from './inspection-coat.js'
import {detailHand} from './inspection-hands.js'
import {fieldPack,satchel,satchelBelt} from './inspection-pack.js'
import {fitShoulders,sleeveFit} from './inspection-fit.js'
import {shirtFront,shirtRows} from './inspection-shirt.js'
import {hairClothing} from './inspection-hair-motion.js'
import {hikingTrousers} from './inspection-trousers.js'
import {dressingMotion} from './inspection-dressing.js'

// Shared skin sampling and lighting at the collar seam. Blend into the
// original garment along its V, then fade into the neck above the collar.
function neckline(tunic,face,id){
  const base=id==='mom'?287:id==='gu'?314:306
  for(const obj of [tunic,face.throat]){
    const body=obj===tunic
    const material=obj.material.clone()
    const weave=obj.material.onBeforeCompile
    material.onBeforeCompile=shader=>{
      weave(shader)
      shader.uniforms.portrait={value:face.map}
      shader.uniforms.mid={value:face.mid}
      shader.uniforms.base={value:base}
      shader.uniforms.isTunic={value:body}
      shader.vertexShader='varying vec3 local;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlocal=position;')
      shader.fragmentShader='varying vec3 local;uniform float mid,base;uniform sampler2D portrait;uniform bool isTunic;\n'+shader.fragmentShader
        .replace('#include <opaque_fragment>',`
          float center=1.-smoothstep(28.,49.,abs(local.x));
          float edge=smoothstep(-2.,4.,local.y-base-abs(local.x)*.86);
          float area=isTunic?center*edge:1.-smoothstep(369.,400.,local.y);
          float row=mix(882.,749.,clamp((local.y-280.)/150.,0.,1.));
          vec2 skinUV=vec2((mid+local.x*2.38)/1774.,1.-row/887.);
          vec3 pigment=texture2D(portrait,skinUV).rgb;
          vec3 light=vec3(.65,.53,.46)*(.55+.33*center+.18*local.x/45.);
          outgoingLight=mix(outgoingLight,pigment*light,area*smoothstep(18.,42.,local.z));
          #include <opaque_fragment>
        `)
    }
    obj.material=material
  }
}

function plaid(id){
  const cloth=document.createElement('canvas')
  cloth.width=cloth.height=512
  const c=cloth.getContext('2d')
  c.fillStyle=id==='dad'?'#723626':'#394246';c.fillRect(0,0,512,512)
  for(let side=0;side<2;side++){
    c.setTransform(1-side,side,side,1-side,0,0)
    for(let i=0;i<512;i+=128){
      for(const [off,width,ink] of [[0,42,'#11131985'],[15,4,'#ead6ad77'],[53,4,'#141110cc'],[79,19,'#b8ab9380'],[86,4,'#2019118a'],[108,2,'#e1ca9f88']]){
        c.fillStyle=ink;c.fillRect(i+off,0,width,512)
      }
    }
    c.fillStyle='#100f102e'
    for(let i=0;i<512;i+=3)c.fillRect(i,0,1,512)
  }
  const map=new T.CanvasTexture(cloth)
  map.colorSpace=T.SRGBColorSpace
  map.wrapT=map.wrapS=T.RepeatWrapping
  return new T.MeshStandardMaterial({map,roughness:.96})
}

function innerShirt(id,spine,limbs){
  const cloth=plaid(id),parts=[]
  function shirtPart(parent,lines){
    const around=64
    const garment=form(parent,cloth,lines,.032,around)
    garment.userData.ringSize=around
    const pos=garment.geometry.getAttribute('position')
    const uv=[]
    const sleeve=id==='gu'&&parent!==spine
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
      const cap=sleeve?T.MathUtils.smoothstep(y,-52,19):0
      // Unroll the cylinder, then lay the checks flat over the sleeve cap.
      const arc=sleeve?Math.asin(Math.cos(i%around*2*Math.PI/around+.58))*50:x+.31*z
      uv.push(T.MathUtils.lerp(arc,z-.38*x,cap)/192,(y+.33*Math.abs(x)*cap)/192)
    }
    garment.geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    parts.push(garment)
    return garment
  }
  const body=shirtPart(spine,id==='gu'?shirtRows:[[-62,132,101],[-53,133,107],[45,116,89],[65,119,94],[78,116,97,0,0,9,-8],
    [111,119,94],[217,123,98],[290,137,94],[327,148,78],[349,106,67],[383,64,56],[394,54,52]])
  body.userData.part='shirt'
  if(id!=='gu')for(let i=0;i<6;i++){
    oval(body,0x36291c,0,30+56*i,i===5?89:99,6,6,2)
  }
  if(id==='gu'){
    shirtFront(body)
    const knit=new T.MeshStandardMaterial({color:0x272527,roughness:.93})
    // Seat the undershirt behind the button placket and turn its edge
    // inwards inside the opening, above the hollow of the clavicles.
    form(body,knit,[[312,39,21,43],[334,38,18,40],[348,36,16,39,0,-4],
      [353,35,14,39,0,-4],[354,34,12,38,0,-4],[347,32,10,37,0,-4]],.012,64)
  }else for(const s of [-1,1])seam(body,0x222428,6,[[s*58,372,13],[s*49,347,68],[s*16,315,92],[s*4,290,96]])
  for(const {arm,elbow,sign:s} of limbs){
    const upper=[[-197,41,47,0,s*20],[-170,45,52,0,s*19],[-91,44,48,0,s*10],[-35,49,56]]
    const crown=id==='gu'
      ?[[-17,49,56],[0,47,52],[10,44,47,0,-s*2],[18,41,40,0,-s*6],
        [24,34,32,0,-s*11],[28,27,25,0,-s*16],[31,17,17,0,-s*20],[32,9,9,0,-s*21]]
      :[[7,46,50],[21,37,34,0,-s*14],[30,22,21,0,-s*22]]
    const shoulder=shirtPart(arm,upper.concat(crown))
    if(id==='gu'){
      const p=shoulder.geometry.attributes.position
      for(let i=0;i<p.count;i++){
        const cap=T.MathUtils.smoothstep(p.getY(i),-54,23)
        const local=p.getX(i)*s
        p.setY(i,p.getY(i)+cap*(-8-local*.42-.004*local*local))
        p.setZ(i,p.getZ(i)*(1-.08*cap)-8*cap)
      }
      shoulder.geometry.computeVertexNormals()
    }
    shirtPart(elbow,[[-181,34,38,4,7*s],[-161,37,36,5,6*s],[-158,40,44,5,5*s],[-113,38,44],[-62,42,46],[-15,43,45],[10,40,41],[28,27,25]])
  }
  return parts
}

export async function inspectionPerson(id,amber){
  const root=new T.Group()
  const rig=actorRig(root,id)
  const {spine,pelvis,limbs,head}=rig
  const [face,outfits]=await Promise.all([inspectionHead(head,id),wardrobe([id],amber)])
  const w=outfits[id]
  const outer=joint(spine)
  outer.userData.part='coat'
  dress(outer,pelvis,id,w)
  if(id==='gu')shearling(outer,w.amber)
  const pack=outer.children.find(o=>o.userData.part==='pack')
  // Leave the neck on the body, independent from the removable garment.
  if(pack&&w.amber)fieldPack(pack)
  const throat=outer.children.find(o=>o.isMesh&&!o.material.map)
  if(throat)outer.remove(throat)
  const tunic=outer.getObjectByName('body')
  if(!tunic)throw Error(id+' · 缺少外套主体')
  if(pack&&!w.amber){
    const atlas=tunic.material.map
    satchel(pack,atlas)
    tunic.userData.beltHit=uv=>pack.visible&&!outer.userData.noBag&&tunic.material.map===atlas&&satchelBelt(uv)
  }
  const pos=tunic.geometry.attributes.position
  // Cut a natural scoop in the collar. Exclude the old collar photograph's
  // fragment of chin and let the new continuous neck show through.
  const tex=tunic.geometry.attributes.uv
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i),y=pos.getY(i)
    const inner=T.MathUtils.smoothstep(y,285,395)*T.MathUtils.smoothstep(z,0,44)
      *(1-T.MathUtils.smoothstep(Math.abs(x),22,64))
    pos.setY(i,y-inner*28)
    pos.setZ(i,z-inner*(id==='gu'?32:9))
    if(id==='gu')tex.setY(i,tex.getY(i)-.024*inner)
  }
  tunic.geometry.computeVertexNormals()
  if(face.throat)neckline(tunic,face,id)
  const cuffs=[]
  for(const limb of limbs){
    legClothes(limb,w,true,id==='gu'&&!w.amber)
    if(id==='gu')hikingTrousers(limb,w.amber)
    limb.boot.userData.part='shoe'
    limb.hand.userData.part='hand'
    const jacketArm=joint(limb.arm),jacketElbow=joint(limb.elbow)
    for(const o of [jacketArm,jacketElbow]){o.userData.part='coat';cuffs.push(o)}
    const {thumb,top,lower}=sleeves({...limb,arm:jacketArm,elbow:jacketElbow},id,w)
    limb.thumb=thumb
    limb.sleeve={top,lower}
    if(id==='gu'){
      sleeveFit(jacketArm,jacketElbow,limb.sign,top)
      detailHand(limb,id)
    }
    for(const o of [...jacketElbow.children])if(o.isMesh&&!o.material.map){
      if(id==='gu')jacketElbow.remove(o)
      else limb.elbow.add(o)
    }
    limb.thigh.rotation.x=-.065;limb.shin.rotation.x=.134
    limb.thigh.rotation.z=.048*limb.sign
    levelAnkle(limb.thigh,limb.shin,limb.boot,.12*limb.sign)
    fitBoot(limb.thigh,limb.shin,limb.boot)
  }
  if(id==='gu')rainShell(root,tunic,w.amber)
  const shirt=id==='mom'?[]:innerShirt(id,spine,limbs)
  if(id==='gu'){
    fitShoulders(limbs,tunic,shirt[0],pack,w.amber)
    shirt[0].userData.fitButtons()
    head.position.y+=7
  }
  checkRig(rig,{hands:true})
  const hairFit=hairClothing(head,outer,shirt[0],w.amber?pack:null)
  const changeClothes=dressingMotion(spine,outer,tunic,shirt,pack,cuffs,limbs,hairFit)
  let undress=0,holdingSide=1
  function settle(side=holdingSide){
    changeClothes(undress,side,!!pack&&!outer.userData.noBag)
  }
  let speech=0,expression
  function glanceDown(down,side){
    face.animate(head.userData.poseTime,speech,down,side,expression)
  }
  const pose=(p,t,talking,removed,progress,attention)=>{
    const tired=Math.min(1,p.memory.state.seconds/100+p.memory.state.patience*.07)
    const breath=Math.sin(t*1.84)+.31*Math.sin(t*3.3)
    const shift=Math.sin(t*.51+.6)
    const u=shirt.length?T.MathUtils.clamp(removed?1-progress:progress,0,1):0
    undress=u
    holdingSide=(p.phoneHand??p.profile?.appearance?.phoneHand)==='left'?-1:1
    const gesture=Math.sin(Math.PI*u)**2
    const fit=id==='gu'
    head.userData.poseTime=t
    speech=talking
    expression=liveExpression(p,id)
    // 呼吸与重心摆动从腰以上传递，脚底固定在原地。
    pelvis.position.set(0,standingHip,0)
    spine.position.x=shift*4
    spine.rotation.x=.024+.011*breath+gesture*.105
    spine.rotation.z=.016*shift+.016*gesture
    spine.rotation.y=.025*Math.sin(t*.92)
    const glance=Math.sin(t*.94+1)+.44*Math.sin(t*.44)
    if(fit)head.position.z=12+2.6*gesture+.6*breath
    head.rotation.set((fit?.136:.035)+.019*Math.sin(t*1.18)+gesture*(fit?.193:.28)+.08*tired+.026*talking,
      (fit?.052:.102)*glance+.09*tired*shift+attention*.082,.03*Math.sin(.7*t)+.018*talking,'YXZ')
    face.animate(t,talking,fit?gesture*.71:0,0,expression)
    for(const {arm,elbow,hand,sign,fingers} of limbs){
      const hold=sign===holdingSide&&!outer.userData.fittingRoom?T.MathUtils.smoothstep(u,.45,.94):0
      const slip=Math.sin(Math.PI*T.MathUtils.smoothstep(u,0,sign===holdingSide?1:.83))**2
      arm.rotation.set(.063+sign*.033*shift+slip*.67+hold*.17,sign*.07,
        sign*((fit?.081:.16)+.015*breath+slip*.34+hold*.27))
      elbow.rotation.set(-.34-.064*Math.sin(t*.9+sign)+slip*.12-hold*.07,-sign*(.12+.16*slip),0,'YXZ')
      hand.rotation.set(0,sign*(.25+hold*.64),-sign*(.13+.035*shift+hold*.27))
      handAnatomy(hand,p.effect)
      hand.userData.fabricGrip=hold
      hand.userData.crookedThumb=!!p.effect.crookedThumb
      for(const [i,finger] of fingers.entries()){
        finger.visible=i<4||p.effect.fingers===6
        if(id==='gu')finger.position.z=p.effect.fingers===6?23.5-i*12:21-i*14
        finger.rotation.x=(i-1.55)*.082
        finger.rotation.z=-sign*(.18+.056*i+.044*Math.sin(1.77*t+i*.4)+gesture*.38+hold*.64)
      }
    }
    if(!outer.userData.deferFitting)settle()
  }
  return {root,rig,pose,origin:face.origin,neck:head,limbs,coat:tunic,glanceDown,hairFit,settle}
}
