import {currentMeal} from './temperature.js'
import {kitchenLayout} from './kitchen-layout.js'
import {feet} from './walk-plane.js'
import {depth} from './country-space.js'
import {spices} from './spice-layout.js'
import {handsBusy} from './drinking.js'

// One physical bottle per slot. Its remaining measures travel with it.
export {spices}
const portions=12
export const jarsLeft=(life,id)=>life.pantry?.left?.[id]??portions
export const rackAt=[741,159]
export function seasonedDish(s){
  const m=currentMeal(s)
  if(m)return m.ready==null&&!m.lift&&m.service?.phase!=='table'?m:null
  return s.day===1&&s.life.simmer!=null?s.life.supper??{}:null
}
export function seasoningIssue(s,p,action,id){
  if(!spices.includes(id)||!['take','return','add'].includes(action))return 'missing'
  const held=s.life.pantry?.held
  if(action==='take'?!!held||!!s.life.placed?.[id]:held!==id)return 'missing'
  if(handsBusy(p)||p.bed||p.private||p.active||p.recovery||p.jump)return 'hands'
  if(action==='add'){
    const m=seasonedDish(s)
    if(!m)return 'cold'
    if(m.seasonings?.includes(id))return 'enough'
  }
  if(action!=='return'&&!jarsLeft(s.life,id))return 'empty'
}
export function season(s,p,action,id){
  const issue=seasoningIssue(s,p,action,id)
  if(issue)return issue
  const [x,y]=action==='add'?kitchenLayout.stir:rackAt
  if(p.zone!=='hall'||p.walking||Math.hypot(p.x-x,(feet(p)-feet({x,y}))/depth)>54)return 'away'
  const state=s.life.pantry??={left:{},held:null}
  if(action==='add'){
    const m=seasonedDish(s)
    if(!currentMeal(s))s.life.supper=m
    const used=m.seasonings??=[]
    used.push(id)
    state.left??={}
    state.left[id]=jarsLeft(s.life,id)-1
  }else state.held=action==='take'?id:null
}
