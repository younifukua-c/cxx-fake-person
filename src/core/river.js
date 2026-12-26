import {riverX} from './valley-space.js'
import {depth} from './gait.js'
import {draw} from './random.js'

export const fishLevel=-14.5
const vertical=Math.sqrt(1-depth*depth)
export const immersion=.28
export const shaftLength=273
export const gripRange=shaftLength-6
const grasp={x:-34,follow:.09,height:133,z:-50}
export const rearGrip=dx=>[grasp.x+dx*grasp.follow,grasp.height,grasp.z]
const restY=937
const restZ=(restY+fishLevel*vertical-997)/depth-grasp.z

// Clip a ray from the resting aim point. The shallow bank curves inward
// on the right. The sloping limit follows the edge of the submerged shelf.
// Use the same stance, hand travel and available grip length as the rig.
export function limitAim(aim){
  const origin=riverX(2772)
  if(!Number.isFinite(aim?.[0])||!Number.isFinite(aim?.[1]))return [origin,restY]
  const dx=aim[0]-origin,dy=aim[1]-restY
  let f=1
  if(Math.abs(dx)>110)f=110/Math.abs(dx)
  if(dy>14)f=Math.min(f,14/dy)
  const shore=dy+.295*dx
  if(shore>17)f=Math.min(f,17/shore)
  // Intersect the remaining ray with the actual shaft reach at fish level.
  const u=(1-grasp.follow)*dx,v=dy/depth
  const drop=grasp.height-fishLevel
  if(Math.hypot(u*f-grasp.x,drop,v*f+restZ)>gripRange){
    const a=u*u+v*v,b=restZ*v-grasp.x*u
    const c=restZ*restZ+grasp.x**2+drop**2-gripRange**2
    f=(Math.sqrt(b*b-a*c)-b)/a
  }
  return [origin+f*dx,restY+f*dy]
}

// All coordinates here are local to the yard. Animation and picking share
// the fish trajectory and time, independent of the render frame rate.
export function troutAt(t,disturbance=null){
  // Vary the stroke speed and the ends of each run independently. No
  // random draws on render frames, so a delayed strike has a stable target.
  const phase=.69*t+.41*Math.sin(.93*t)+.29*Math.sin(.47*t)
  const span=75+9*Math.sin(.23*t+.94)
  const x=span*Math.sin(phase)
  const y=8*Math.sin(phase*2+.46)+5*Math.sin(.63*t+1.3)
  const fish=[riverX(2775+x),915+y]
  const startle=diveAt(t,disturbance)
  if(!startle)return fish
  const cover=riverX(2775+disturbance.direction*86)
  return limitAim([fish[0]+(cover-fish[0])*startle*.54,fish[1]-startle*6])
}

// The trout breaks for the opposite bank, then eases back into its run.
// A miss to one side sends it the other way. The wake dies while it dives.
export function diveAt(time,disturbance){
  if(!disturbance)return 0
  const age=time-disturbance.time
  if(age<=0||age>=2.35)return 0
  return (1-Math.exp(-age*5.8))*(.5+.5*Math.cos(Math.PI*age/2.35))
}
// Use the tangent of the same swim path for the flank and the hit volume.
export function troutHeading(time,disturbance){
  const [x,y]=troutAt(time,disturbance)
  const [u,v]=troutAt(time+.025,disturbance)
  return Math.atan2((v-y)/depth,u-x)
}
// Rest the pool in simulation seconds. Keep the catch in the daily
// record even after the next fish arrives, including across a save.
export function nextRun(seed,day,last){
  const count=(last?.count??0)+1
  const quiet=18+Math.min(5,count)*4+18*draw(seed,'creek',day,count)
  return {count,quiet}
}
export function stepShoal(last,dt){
  if(last?.quiet>0&&dt>0)last.quiet=Math.max(0,last.quiet-dt)
}
export function spearImpact(job,time,previous,last){
  if(job.contact!=null)return previous
  const fish=troutAt(time,previous)
  job.contact=time
  job.run=last?.count??0
  job.heading=troutHeading(time,previous)
  job.caught=!(last?.quiet>0)&&diveAt(time,previous)<.32&&strikeFish(job.tool,job.hit,fish,job.pull,job.heading)
  if(job.caught)return null
  return {time,direction:job.hit[0]<fish[0]?1:-1}
}

// Width is the span of the actual points in world units, not the handle.
// A sharpened improvised tool defaults to one point like a whittled stick.
export const spearTools={
  branch:{pointed:true,width:2,minPull:.54},
  spear:{pointed:true,width:18,minPull:.32}
}
function pointProfile(tool){
  if(typeof tool==='string')return Object.hasOwn(spearTools,tool)?spearTools[tool]:null
  if(tool?.pointed!==true)return null
  const {width=spearTools.branch.width,minPull=spearTools.branch.minPull}=tool
  if(!Number.isFinite(width)||width<=0||!Number.isFinite(minPull)||minPull<=0||minPull>1)return null
  return {width,minPull}
}
export const canSpear=tool=>!!pointProfile(tool)

export function strikeFish(tool,tip,fish,pull,heading=0){
  const profile=pointProfile(tool)
  if(!profile||!Number.isFinite(pull)||pull<profile.minPull||pull>1)return false
  if(![tip?.[0],tip?.[1],fish?.[0],fish?.[1]].every(Number.isFinite))return false
  // Undo foreshortening on the river plane. Only the fish's central
  // body can hold the point. A weak glancing blow slides off the flank.
  const reach=Math.min(18,profile.width*.5)
  const bite=.58+.42*pull
  const x=tip[0]-fish[0],z=(tip[1]-fish[1])/depth
  const dx=(x*Math.cos(heading)+z*Math.sin(heading))/(17*bite+reach)
  const dz=(z*Math.cos(heading)-x*Math.sin(heading))/(10*bite+reach)
  return dx*dx+dz*dz<=1
}

export const riverTools={
  draw:{face:-1.57,icon:'drop'},
  spear:{face:-1.57,icon:'fish'},
  split:{face:0,icon:'axe'}
}
export function toolHit(id,start,end){
  if(id!=='draw'&&id!=='split')return false
  const [x,y]=start
  if(id==='draw')return Math.hypot(x-riverX(2508),y-955)<56&&y-end[1]>=35
  return Math.abs(x-riverX(2180))<76&&y>1010&&y<1230&&end[1]-y>=45
}
