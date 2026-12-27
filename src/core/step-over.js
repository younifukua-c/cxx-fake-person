import {depth} from './country-space.js'

// Loose objects stay in the same position as their world meshes. The map
// holds a reference to this household only, never a copy of its contents.
const homes=new WeakMap()
export function shareFooting(p,life){homes.set(p,life)}

// The lounge window opens above this low pot. Keep the centre on the
// boot plane and reserve the whole canopy, including the upper leaves.
export const sillPlant=Object.freeze({zone:'hall',x:719,y:801,radius:13,height:26,soilHeight:15.6})

// Half spans and top of the closed items, in unprojected floor units.
// Grounded raincoats are soft. A tall fixture is never a step target.
const shapes={
  flashlight:[6,17,12],umbrella:[10,57,18],
  firstAid:[16,11,21],fieldGuide:[6,10,5],recipeBook:[6,10,5],lighter:[3,4,2]
}
const ids=[...Object.keys(shapes),'sillPlant']
const {sin,cos,abs}=Math

// Test the leading shoe rather than the actor centre. Reserve some space
// beyond the obstruction for the heel, or shorten the approach step before
// it. The opposite foot keeps its support until its own swing begins.
export function clearBoot(p,from,aim,swing={},dt=1){
  const life=homes.get(p)
  if(!life||p.onLoft)return 0
  const dx=aim.x-from.x,dz=(aim.y-from.y)/depth
  const length=Math.hypot(dx,dz)
  if(length<8)return 0
  const c=dx/length,s=dz/length
  let rise=0,offset=0,items
  for(const id of ids){
    const item=id==='sillPlant'?sillPlant:life.gear?.[id]??life.houseItems?.[id]
    if(!item||item.zone!==p.zone||item.held||item.hanging||item.carrier||item.storedIn)continue
    const x=item.x-from.x,z=(item.y-from.y)/depth
    let across,along,h
    if(item===sillPlant){
      along=across=item.radius
      h=item.height
    }else{
      const [w,l,height]=shapes[id]
      if(abs(x)>length+w+l+26||abs(z)>length+w+l+26)continue
      const yaw=item.yaw??0,a=abs(c*cos(yaw)-s*sin(yaw)),b=abs(c*sin(yaw)+s*cos(yaw))
      across=w*b+l*a
      along=w*a+l*b
      h=height
    }
    if(abs(z*c-x*s)>across+8)continue
    const ahead=c*x+s*z
    const before=ahead-along-30,after=ahead+along+23
    if(after<0||before>length+38)continue
    items??=[]
    items.push({before,after,h})
  }
  if(items){
    // Find an actual landing between adjacent items. A later entry in
    // the inventory must not place the foot back onto an earlier one.
    items.sort((a,b)=>a.before-b.before)
    let short=length,long=length
    for(const box of items)if(box.before<long&&box.after>long)long=box.after
    for(let i=items.length-1;i>=0;i--){
      const box=items[i]
      if(box.before<short&&box.after>short)short=box.before
    }
    if(long>short&&!swing.side)swing.side=short>20&&length-short<long-length?-1:1
    const takeShort=short>20&&length-short<=54&&(swing.side<0||long-length>48)
    offset=Math.min(38,Math.max(-43,(takeShort?short:long)-length))
    for(const box of items)if(length+offset>box.before+.1)rise=Math.max(rise,box.h+6)
  }
  const current=swing.adjustment||0,limit=dt*190
  const shift=swing.adjustment=current+Math.max(-limit,Math.min(limit,offset-current))
  aim.x+=c*shift
  aim.y+=s*shift*depth
  return rise
}
