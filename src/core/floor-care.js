import {cleaningRack} from './house-stations.js'
import {handsBusy} from './drinking.js'
import {depth} from './country-space.js'
import {level} from './room.js'

const nearby=(p,[x,y],reach)=>Math.hypot(p.x-x,(p.y-y)/depth)<=reach
export function chores(s){
  return s.life.housekeeping??={day:s.day,tools:{},finished:[]}
}
export function heldCleaner(life,p){
  const id=p.houseCarry
  return Object.hasOwn(cleaningRack,id)&&life.housekeeping?.tools[id]?.holder===p.id?id:null
}
export function restoreCleaner(life,p){
  const tools=life?.housekeeping?.tools
  const id=Object.keys(cleaningRack).find(key=>tools?.[key]?.holder===p.id)
  if(id&&!p.houseCarry){
    p.houseCarry=id
    p.housework={tool:id}
  }
}

// Resolve again at contact. A member of the household may have reached the
// hook while the player was still walking towards it.
export function rackIssue(life,p,id,take,contact=false){
  if(!Object.hasOwn(cleaningRack,id)||p.private||p.bed||p.absent||p.recovery||p.active)return 'house.away'
  if(take){
    if(handsBusy(p)||life.pantry?.held||Object.values(life.gear??{}).some(item=>item.held))return 'cup.hands'
    if(life.housekeeping?.tools[id])return 'house.away'
  }else if(heldCleaner(life,p)!==id)return 'house.away'
  if(contact&&(p.zone!=='hall'||p.walking||p.seat||p.rising||!nearby(p,cleaningRack[id].stand,24)))return 'yard.away'
}
export function changeCleaner(s,p,id,take){
  const issue=rackIssue(s.life,p,id,take,true)
  if(issue)return issue
  const state=chores(s)
  if(take){
    state.tools[id]={holder:p.id}
    p.houseCarry=id
    p.housework={tool:id}
  }else{
    delete state.tools[id]
    delete p.housework
    delete p.houseCarry
  }
}

const radius=94
// Find a clear sweep in front of the feet. Test the full stroke, including
// both edges of the broom, before turning down an aisle or towards a wall.
export function floorHeading([x,y],tool,preferred){
  const span=tool==='mop'?10:38,length=tool==='mop'?90:76
  for(let i=0;i<16;i++){
    const angle=preferred+Math.ceil(i/2)*(i%2?1:-1)*Math.PI/8
    const dx=Math.cos(angle),dz=Math.sin(angle)
    if([-span,0,span].every(offset=>level.clear([x,y],
      [x+length*dx+offset*dz,y+depth*(length*dz-offset*dx)])))return angle
  }
}
export function alreadyClean(state,id,[x,y]){
  return state.floor?.some(tile=>tile.tool===id&&nearby(tile,[x,y],radius))
}
export function finishFloor(s,p,tool){
  const state=chores(s)
  if(p.zone!=='hall'||p.walking||p.private||p.bed||p.seat||p.recovery||p.absent||
    !Object.hasOwn(cleaningRack,tool)||state.tools[tool]?.holder!==p.id)return false
  const tiles=state.floor??=[]
  const current=tiles.findIndex(tile=>tile.tool===tool&&nearby(p,[tile.x,tile.y],radius))
  if(current>=0)tiles.splice(current,1)
  tiles.push({tool,x:p.x,y:p.y,who:p.id,minute:s.minute})
  if(tiles.length>48)tiles.shift()
  return true
}
