import * as T from '/three/three.module.js'
import {huntingProp} from './hunting-prop.js'
import {stockCloth} from './stock-cloth.js'
import {kitchenTools,placeSoup} from './miniature-kitchen.js'
import {kitchenTextiles} from './kitchen-textiles.js'
import {cupPose,drinkingHand,turnCrank} from './cup-motion.js'
import {movingCups} from './water-models.js'
import {tableFoot} from './cup-positions.js'
import {inspectionGrips} from './inspection-motion-hands.js'
import {wristSeam} from './wrist-seam.js'
import {inspectionToolGrip} from './inspection-tool-grip.js'

// A mitten covers the scan (or all the individual phalanges in the fallback
// mesh). Never restore the five-finger scan over a selected six-finger hand.
function textileSkin(limb){
  const {hand,thumb,fingers}=limb
  const skin=new T.Group()
  const seams=new WeakMap()
  let seam
  hand.add(skin)
  for(const node of [...hand.children]){
    if(node.isMesh||node===thumb||fingers.includes(node))skin.add(node)
  }
  // A replacement hand may be fitted later by the saved character's traits.
  function sync(fitting){
    for(const node of [...hand.children]){
      if(node.isMesh&&node.geometry.attributes.tendon)skin.add(node)
    }
    // Cache the untouched scan before the grip deforms its vertices.
    if(!fitting)return
    const scan=skin.children.find(node=>node.visible&&node.geometry?.attributes.palmRest)
    if(!scan)return
    if(!seams.has(scan))seams.set(scan,wristSeam(scan,limb))
    seam=seams.get(scan)
  }
  function fitCuff(){
    seam?.()
  }
  function release(){
    seam?.restore()
    seam=null
  }
  return {palm:skin,thenar:skin,digits:[],sync,fitCuff,release}
}

export function inspectionProps(rig){
  const {limbs,rifle,knife,ladle,bowl}=rig
  const skins=limbs.map(textileSkin)
  const grips=inspectionGrips(rig,skins)
  const tools=inspectionToolGrip(rig)
  const kitchen=kitchenTools(rig,limbs)
  const cloth=stockCloth(rifle)
  const wear=kitchenTextiles(rig,skins)
  const sip=drinkingHand(rig,limbs[0].thumb)
  const placing=new WeakMap()
  huntingProp(rifle)
  // This is the everyday handset. The interactive screen and its grip are
  // mounted separately by inspectionGesture on the actual phone timeline.
  const device=new T.Mesh(new T.BoxGeometry(55,110,7.8),new T.MeshStandardMaterial({color:0x121619}))
  rig.handset.position.set(0,-47,8)
  rig.handset.add(device)
  for(const obj of [rifle,knife,ladle,bowl,rig.handset]){
    obj.traverse(part=>{
      if(part.isMesh)part.castShadow=part.receiveShadow=true
    })
  }
  function prepare(p,props){
    for(const skin of skins)skin.release()
    kitchen.prepare()
    const cups=movingCups(props?.life?.drinking?.cups,[p],placing,tableFoot())
    rig.cupPose=cupPose(p,cups)
  }
  function finish(p,dt){
    cloth(rifle.visible&&rifle.userData.wipe)
    if(!rifle.visible&&(p.holding||p.transfer)){
      placeSoup([{p,rig}])
      // In the hall this bowl is composited between the two actors. In a
      // one-person view it follows the owner's palms until ownership changes.
      bowl.visible=!!p.holding
    }
    kitchen.fit()
    sip(rig.cupPose,dt,p)
    turnCrank(rig,p)
    const held=knife.visible||ladle.visible||bowl.visible||rifle.visible||rig.cupPose
    const tool=tools.prepare(p,held||p.phonePose||p.transfer||p.houseCarry)
    for(const skin of skins)skin.sync(tool||held)
    grips.fit()
    if(tool)tools.fit(tool)
    for(const skin of skins)skin.fitCuff()
    // The carried soup uses the full serving bowl instead of an empty dish.
    wear(p.holding&&bowl.visible?{...p,serving:'table'}:p)
  }
  function reset(){
    for(const skin of skins)skin.release()
    tools.reset()
    grips.reset()
    for(const tool of Object.values(rig.cleaners??{}))tool.group.visible=false
    for(const obj of [rifle,knife,ladle,bowl,rig.handset])obj.visible=false
    rig.cupPose=null
    kitchen.prepare()
    kitchen.fit()
    sip(null,1,{})
    wear({})
    cloth(null)
    if(rig.harvest){
      rig.harvest.mesh.removeFromParent()
      rig.harvest.mesh.material.dispose()
      rig.harvest=null
    }
  }
  reset()
  return {prepare,finish,reset}
}
