import {depth} from './country-space.js'
import {walkY,feet} from './walk-plane.js'
import {handsBusy} from './drinking.js'

// Along and offset are measured on the wall's local X and Z axes. The
// front elevation faces outwards, so its inside is on the negative Z side.
const front=[150,938,1236,729]
const elevations={
  westWindow:[[53,788,67,611],206,91,275,195,[316,28,132],[316,97],2],
  familyWindow:[[20,217,504,150],237,132,275,196,[350,67,138],[353,140],2],
  twinWindow:[[920,121,1380,57],195,126,275,198,[212,66,137],[195,137],2],
  kitchenWindow:[[504,150,947,92],321,129,275,144,[360,150,139],[355,217]],
  eastWindow:[[1380,57,1559,389],422,95,275,165,[441,33,130],[441,98]],
  // Clerestory above the 210-unit hall stand. Both pulls hang to its left.
  landingWindow:[[1171,483,1494,600],295,222,273,118,[238,33,131],[234,102]],
  storeWindow:[front,164,73,245,113,[189,-28,122],[197,-96]],
  loungeWindow:[front,551,73,245,191,[558,-28,122],[558,-97],2],
  entryWindow:[front,950,73,245,134,[960,-28,122],[960,-97]]
}
function opening(id,[wall,x,low,high,width,handle,station,count=1]){
  const [a,b,u,v]=wall,yaw=-Math.atan2((v-b)/depth,u-a)
  const c=Math.cos(yaw),s=Math.sin(yaw)
  const foot=(along,out)=>[a+along*c+out*s,b+depth*(out*c-along*s)]
  const [x1,y1]=foot(...station),[x2,y2]=foot(...handle)
  return {id,wall,x,low,high,width,count,point:foot(x,0),at:[x1,walkY(x1,y1,'hall')],
    handle,control:{x:x2,y:y2,h:handle[2]},curtain:true,facade:wall===front}
}
export const homeWindows=Object.fromEntries(Object.entries(elevations).map(([id,data])=>[id,opening(id,data)]))

const defaults=Object.freeze({sash:true,curtain:true})
export function windowState(life,id){
  const saved=life?.windows?.[id]
  return saved?{sash:saved.sash!==false,curtain:saved.curtain!==false}:defaults
}

export function setWindow(life,id,part,open){
  if(!life||!Object.hasOwn(homeWindows,id)||!Object.hasOwn(defaults,part)||typeof open!=='boolean')return false
  if(windowState(life,id)[part]===open)return false
  life.windows??={}
  life.windows[id]={...windowState(life,id),[part]:open}
  return true
}

export function windowIssue(life,p,id,part,open,near=true){
  const window=homeWindows[id]
  if(!window||!Object.hasOwn(defaults,part)||open===windowState(life,id)[part])return 'changed'
  if(handsBusy(p)||life.pantry?.held||p.active||p.recovery||p.private||p.absent||p.bed)return 'freeHands'
  if(!near)return
  const [x,y]=window.at
  if(p.walking||p.rising||p.seat||p.zone!=='hall'||
    Math.hypot(p.x-x,(feet(p)-feet({x,y,zone:'hall'}))/depth)>26)return 'outOfReach'
}
