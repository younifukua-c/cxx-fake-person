import {m} from './paper.js'
import {discover} from '../core/estate.js'

export function learn(s,p,topic){
  if(topic==='sign'||topic==='work')discover(s,p.profileId)
  if(p.id!=='gu'){
    discover(s,p.profileId)
    if(topic==='duty'||topic==='hand'){
      discover(s,...Object.keys(p.profile.skills||{}))
      if(p.profile.personality.drives.protect>.7)discover(s,'brave')
      if(p.profile.personality.drives.focus>.7)discover(s,'steady')
    }
  }
  if(topic==='contact'&&p.memory.state.clues.has('black'))discover(s,'phone','confusion')
  if(p.effect.stutter)discover(s,'stutter')
  if(p.id==='gu'&&p.memory.state.patience>=6)discover(s,'uneasy')
}
export function lookAt(s,p,topic,shot,grippingThumb=false){
  if(topic!=='hand'||!shot||shot!==p.profile.appearance.hands)return
  if(p.effect.fingers===6)discover(s,'six')
  if(p.effect.swappedHands)discover(s,'swappedHands')
  if(grippingThumb&&p.effect.crookedThumb)discover(s,'crookedThumb')
}
export function examineScene(c){
  if(c.outcome==='damage')return m('sceneDamage','货架没倒，绳子从屋内一侧被割断。门外的泥地没有新脚印。')
  if(c.noise==='gun')return m('sceneGun','角落里有一枚弹壳，旁边的泥点被蹭开了。')
  if(c.heard.some(e=>e.type==='help'))return m('sceneHelp','捡到了一颗扯落的纽扣。有人在这里挣扎过。')
  return m('sceneNeedles','角落里散落着一把松针，还有几块半干的泥。')
}
