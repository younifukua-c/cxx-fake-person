import {depth} from './gait.js'

// 同一条通道在脚下投影与逻辑地图之间往返。灶台和柜台的校正区不相交。
const clamp=t=>Math.max(0,Math.min(1,t))
function project(x,y,zone,inverse){
  if(zone&&zone!=='hall')return y
  const stove=x<=1004
  const lift=stove?59*clamp((1004-x)/150):35*clamp((x-1014)/153)*clamp((1394-x)/119)
  if(!lift)return y
  const end=stove?345:654,span=stove?117:113
  // 压缩区在脚下平面上的高度是原来的跨度减去最大抬升量。
  return inverse?y-lift*clamp((end-y)/(span-lift)):y+lift*clamp((end-y)/span)
}

export function feet(p){
  return project(p.x,p.y,p.zone,false)
}

export function walkY(x,footY,zone){
  return project(x,footY,zone,true)
}

// 只看脚下即将发生的位移。远处的下一道弯不能改变此刻的前后方向。
export function stepHeading(p,[x,y]){
  const dx=x-p.x,dy=y-p.y
  const length=Math.hypot(dx,dy/depth)
  if(length<=.012)return p.heading
  const t=Math.min(1,3/length)
  const z=project(p.x+t*dx,p.y+t*dy,p.zone,false)-feet(p)
  return Math.atan2(z/depth,t*dx)
}
