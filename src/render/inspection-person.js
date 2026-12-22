import * as T from '/three/three.module.js'
import {actorRig} from './actor-rig.js'
import {form,joint,oval,seam} from './sculpt.js'
import {wardrobe} from './miniature-fabric.js'
import {legClothes,sleeves,dress} from './miniature-costume.js'
import {inspectionHead} from './inspection-head.js'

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
          vec3 light=vec3(.82,.66,.56)*(.67+.33*center+.14*local.x/45.);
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
    const garment=form(parent,cloth,lines,.032,64)
    const pos=garment.geometry.getAttribute('position')
    const uv=[]
    for(let i=0;i<pos.count;i++)uv.push((pos.getX(i)+pos.getZ(i)*.31)/192,pos.getY(i)/192)
    garment.geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    parts.push(garment)
    return garment
  }
  const body=shirtPart(spine,[[-62,132,101],[-53,133,107],[45,116,89],[65,119,94],[78,116,97,0,0,9,-8],
    [111,119,94],[217,123,98],[290,137,94],[327,148,78],[349,106,67],[383,64,56],[394,54,52]])
  body.userData.part='shirt'
  for(let i=0;i<6;i++){
    const stud=oval(body,0x36291c,0,30+56*i,103,6,6,2)
    stud.position.z=i===5?89:99
  }
  for(const s of [-1,1])seam(body,0x222428,6,[[s*58,372,13],[s*49,347,68],[s*16,315,92],[s*4,290,96]])
  for(const {arm,elbow,sign:s} of limbs){
    shirtPart(arm,[[-197,41,47,0,s*20],[-170,45,52,0,s*19],[-91,44,48,0,s*10],[-35,49,56],[7,46,50],[21,37,34,0,-s*14],[30,22,21,0,-s*22]])
    shirtPart(elbow,[[-181,34,38,4,7*s],[-161,37,36,5,6*s],[-158,40,44,5,5*s],[-113,38,44],[-62,42,46],[-15,43,45],[10,40,41],[28,27,25]])
  }
  return parts
}

export async function inspectionPerson(id,amber){
  const root=new T.Group()
  const {spine,pelvis,limbs,head}=actorRig(root,id)
  const [face,outfits]=await Promise.all([inspectionHead(head,id),wardrobe([id],amber)])
  const w=outfits[id]
  const outer=joint(spine)
  outer.userData.part='coat'
  dress(outer,pelvis,id,w)
  const pack=outer.children.find(o=>o.userData.part==='pack')
  // Leave the neck on the body, independent from the removable garment.
  if(pack&&w.amber){
    // Recessed, tarnished brass reads more naturally in the raking porch light.
    for(const buckle of pack.children.filter(c=>c.isMesh&&c.geometry.type==='ExtrudeGeometry')){
      buckle.material=new T.MeshStandardMaterial({color:0x886445,metalness:.58,roughness:.48})
      const inset=joint(buckle,0,0,5)
      form(inset,0x31241d,[[-7,12,2],[7,12,2]])
    }
  }
  const throat=outer.children.find(o=>o.isMesh&&!o.material.map)
  if(throat)outer.remove(throat)
  const tunic=outer.children[0].children[0]
  const pos=tunic.geometry.attributes.position
  // Cut a natural scoop in the collar. Exclude the old collar photograph's
  // fragment of chin and let the new continuous neck show through.
  const tex=tunic.geometry.attributes.uv
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i),y=pos.getY(i)
    const inner=T.MathUtils.smoothstep(y,285,395)*T.MathUtils.smoothstep(z,0,44)
      *(1-T.MathUtils.smoothstep(Math.abs(x),22,64))
    pos.setY(i,y-inner*28)
    pos.setZ(i,z-inner*9)
    if(id==='gu')tex.setY(i,tex.getY(i)-.024*inner)
  }
  tunic.geometry.computeVertexNormals()
  neckline(tunic,face,id)
  const cuffs=[]
  for(const limb of limbs){
    legClothes(limb,w)
    limb.boot.userData.part='shoe'
    limb.hand.userData.part='hand'
    const jacketArm=joint(limb.arm),jacketElbow=joint(limb.elbow)
    for(const o of [jacketArm,jacketElbow]){o.userData.part='coat';cuffs.push(o)}
    sleeves({...limb,arm:jacketArm,elbow:jacketElbow},id,w)
    for(const o of [...jacketElbow.children])if(o.isMesh&&!o.material.map)limb.elbow.add(o)
    limb.thigh.rotation.x=-.065;limb.shin.rotation.x=.134
    limb.thigh.rotation.z=.048*limb.sign
    limb.boot.rotation.y=.12*limb.sign
  }
  const shirt=id==='mom'?[]:innerShirt(id,spine,limbs)
  const pose=(p,t,talking,removed,progress,attention)=>{
    const tired=Math.min(1,p.memory.state.seconds/100+p.memory.state.patience*.07)
    const breath=Math.sin(t*1.84)+.31*Math.sin(t*3.3)
    const shift=Math.sin(t*.51+.6)
    const gesture=Math.sin(Math.PI*progress)**2
    const change=T.MathUtils.smoothstep(progress,.27,.73)
    const slide=removed?1-change:change
    const bare=slide>=.54
    outer.visible=!bare
    outer.position.set(0,-96*slide,-39*slide)
    if(pack)pack.visible=slide<.33
    for(const piece of cuffs){piece.visible=!bare;piece.position.y=-28*slide}
    for(const piece of shirt)piece.visible=slide>.15
    pelvis.position.set(shift*5,648+breath*1.4,0)
    spine.rotation.x=.024+.008*breath+gesture*.105
    spine.rotation.z=.016*shift+.016*gesture
    spine.rotation.y=.025*Math.sin(t*.92)
    const glance=Math.sin(t*.94+1)+.44*Math.sin(t*.44)
    head.rotation.set(.012+.019*Math.sin(t*1.18)+gesture*.28+.08*tired+.026*talking,
      .087*glance+.09*tired*shift+attention*.18,.03*Math.sin(.7*t)+.018*talking,'YXZ')
    face.animate(t,talking)
    for(const {arm,elbow,hand,sign,fingers} of limbs){
      arm.rotation.set(.063+sign*.033*shift+gesture*(id==='mom'?-.52:.64),sign*.07,sign*(.16+.015*breath+gesture*.32))
      elbow.rotation.set(-.34-.064*Math.sin(t*.9+sign)-gesture*.79,-sign*(.12+.16*gesture),0,'YXZ')
      hand.rotation.y=sign*.25
      hand.rotation.z=-sign*(.13+.035*shift)
      for(const [i,finger] of fingers.entries()){
        finger.visible=i<4||p.effect.fingers===6
        finger.rotation.x=(i-1.55)*.082
        finger.rotation.z=-sign*(.18+.056*i+.044*Math.sin(1.77*t+i*.4)+gesture*.38)
      }
    }
  }
  return {root,pose}
}
