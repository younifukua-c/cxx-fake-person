import {skinRelief} from './skin-relief.js'

// The scan's phenotype, scars and fingerprint seed belong to the person.
// Only this extra weathering layer follows elapsed time. Keep a long,
// shallow shoulder at the young end and allow change past retirement.
export function skinWear(years){
  const age=Number.isFinite(years)?years:20
  return (Math.max(0,Math.min(1,(age-8)/87)))**1.85
}

const actors=new WeakMap()
const materials=new WeakSet()

function mount(root,wear){
  // A delayed scan replaces the five articulated pads with one mesh.
  // Subscribe at the wrist and the nested palm, not every scene node.
  const added=event=>event.child.traverse(bind)
  function bind(node){
    const attributes=node.geometry?.attributes,mat=node.material
    const wrist=node.userData?.part==='hand'&&!node.isMesh||node.userData?.holdPhone
    if(node===root||wrist)node.addEventListener('childadded',added)
    if(!attributes||!mat||materials.has(mat))return
    const hand=attributes.palmRest||attributes.handRest||mat.userData?.articulatedHand
    const face=attributes.lidCorrection||attributes.landmark||attributes.sides||
      attributes.sideUV&&node.name.startsWith('daily-face-')
    if(!hand&&!face)return
    if(hand)node.parent?.addEventListener('childadded',added)
    materials.add(mat)
    const previous=mat.onBeforeCompile,key=mat.customProgramCacheKey()
    mat.customProgramCacheKey=()=>key+'-skin-years'
    mat.onBeforeCompile=function(shader,renderer){
      shader.uniforms.skinWear=wear
      previous.call(this,shader,renderer)
      // The offline fallback has no normal scan and uses a different
      // landmark space. Align the eye line with that of the fitted head.
      if(attributes.landmark)
        skinRelief(shader,'vec3(feature.x,81.+(.552-feature.y)*250.,90.*cos(feature.z))','0.',true)
      else if(face&&!attributes.sideUV&&!mat.userData.roomSkin)skinRelief(shader,'vHead',mat.normalMap?'hair':'0.')
    }
    mat.needsUpdate=true
  }
  root.traverse(bind)
}

// Called for a single person's root, both in the scene and in close-up.
// New materials get the current value on their first compile, while the
// existing ones keep their program, neutral coordinates and pose intact.
export function setSkinYears(root,years){
  if(!root?.traverse)return
  let wear=actors.get(root)
  if(!wear){
    wear={value:skinWear(years),years}
    actors.set(root,wear)
    mount(root,wear)
  }else if(wear.years!==years){
    wear.years=years
    wear.value=skinWear(years)
  }
}
