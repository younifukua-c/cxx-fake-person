import {depth} from './country-space.js'
import {rainfallAt} from './rain-cycle.js'
import {treeDistance,treeGrowth} from './timber.js'
import {energyReserve,spendEnergy} from './provisions.js'

// Feet, shoulders and the camera share the same unprojected .8 cm units.
const bark={birch:1.2,pine:1.04,maple:1,cedar:.96,oak:.94,elm:1.08}
const clamp=(n,min=0,max=1)=>Math.min(max,Math.max(min,n))
const handReach=45
export const climbRadius=tree=>(tree.radius??17)+handReach

export function beginClimb(s,p,tree){
  const growth=treeGrowth(s.life,s.day,tree)
  if(growth<.85)return {error:'gone'}
  const radius=treeDistance(p,tree)
  if(p.zone!=='yard'||Math.abs(radius-climbRadius(tree))>10)return {error:'far'}
  const top=tree.trunk?.at(-1)?.[1]??tree.height*(tree.elm!=null?.7:.83)
  const limit=Math.max(0,top*growth-p.height*.87)
  if(!limit)return {error:'unreachable'}
  const angle=Math.atan2((p.y-tree.y)/depth,p.x-tree.x)
  return {treeClimb:{tree,growth,radius,angle,limit,lift:0,up:0,side:0,contact:0,stride:0,load:0}}
}

// Strength helps on wide, smooth bark. Endurance determines how long
// the hands can hold on. Wet bark increases fatigue on the same route.
function traction(stats,c,rain){
  const strength=(stats.strength??50)/100
  const fitness=.5+.55*strength+.35*(stats.endurance??50)/100
  const power=fitness*(.55+.45*clamp(stats.energy/55))
  const girth=1+Math.max(0,c.radius-handReach-25)/90
  return power/((bark[c.tree.kind]??.88)*girth*(1+.64*rain))
}

function around(p,c,distance,area){
  const angle=c.angle-distance/c.radius
  const x=c.tree.x+Math.cos(angle)*c.radius,y=c.tree.y+Math.sin(angle)*c.radius*depth
  if(!area.walkable([x,y]))return 0
  c.angle=angle
  p.x=x;p.y=y
  p.heading=p.target=Math.atan2(-Math.sin(angle),-Math.cos(angle))
  return distance
}

function fall(stats,c,dt){
  c.fallSpeed+=1225*dt
  c.lift=Math.max(0,c.lift-c.fallSpeed*dt)
  c.contact=Math.max(0,c.contact-dt*5)
  if(c.lift>0)return
  const injury=Math.ceil(Math.max(0,c.fellFrom-85)/13)
  stats.health=Math.max(1,stats.health-injury)
  c.landing=.34
}

function advance(stats,p,c,dt,area,rain){
  if(c.landing){
    c.landing=Math.max(0,c.landing-dt)
    if(!c.landing)c.done=true
    return
  }
  if(c.fellFrom)return fall(stats,c,dt)
  if(!c.lift&&c.up<0)c.releasing=true
  c.contact=clamp(c.contact+(c.releasing?-1:1)*dt/.32)
  if(c.releasing){c.done=!c.contact;return}
  if(c.contact<1)return
  const grip=traction(stats,c,rain)
  const speed=clamp(grip,.55,1.18)*(1-.28*c.load)
  const stride=dt*speed/Math.max(1,Math.hypot(c.up,c.side))
  const side=c.side&&around(p,c,c.side*64*stride,area)
  const old=c.lift
  c.lift=clamp(old+c.up*73*stride,0,c.limit)
  const rise=c.lift-old
  if(old&&!c.lift)c.releasing=true
  c.stride+=rise+side
  if(c.lift){
    const work=Math.abs(rise)*(rise>0?1:.4)+Math.abs(side)*.8
    c.load=clamp(c.load+(work+8*dt)/(880*grip))
    spendEnergy(stats,(work+3*dt)/108)
    if(c.load>=1||stats.energy<=energyReserve){c.fellFrom=c.lift;c.fallSpeed=0}
  }
}

// Fixed simulation slices keep the slip and collision thresholds independent
// of frame rate. A held key is never copied to the next intention.
export function advanceClimb(s,p,dt,area){
  const c=p.active?.treeClimb
  if(!c||!p.active.started||s.ending)return
  const rain=rainfallAt(s,s.minute??0)
  while(dt>1e-8&&!c.done){
    const step=Math.min(dt,1/60)
    advance(s.people[p.id],p,c,step,area,rain)
    dt-=step
  }
  return c.done
}
