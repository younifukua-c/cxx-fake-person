import {draw} from './random.js'
import {depth} from './country-space.js'

// Each variety keeps a permanent identity, even when an orchard is replanted
// or a renderer uses a different level of detail. Units are .8 cm before projection.
const varieties=[
  // The bearing framework stays low enough to harvest. Keep it independent
  // of the mature crown so pruning a leader doesn't relocate a saved spur.
  // id, crop, label, ground, picking height/radius, first fork, fruit radius/stem
  ['fuji','apple','富士苹果',-701,1043,359,149,95,5.35,5],
  ['bartlett','pear','巴特利梨',-201,1101,417,122,116,5.2,6],
  ['peach','peach','桃',204,1012,331,147,75,5.1,3],
  ['cherry','cherry','甜樱桃',-734,1519,399,132,109,1.84,9],
  ['golden','apple','金冠苹果',-146,1481,367,155,96,5.35,5],
  ['plum','plum','欧洲李',175,1340,349,128,87,3.58,5]
]

// Mature height and rain interception radius in the same .8 cm units.
// A vase-trained peach, two spreading apples and a taller, narrower pear.
const canopies={
  fuji:[526,221],bartlett:[610,177],peach:[434,213],
  cherry:[686,236],golden:[559,208],plum:[477,175]
}

const {sin,cos,sqrt}=Math
const vertical=sqrt(1-depth*depth)
const offset=([x,y,z],angle,r,h)=>[x+r*sin(angle),y+h,z+r*cos(angle)]
const taper=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t)

// Weight-bearing crotches retained at pruning. A single lower limb can
// support access to several spurs. The centre marks the top of the wood.
const forks={
  fuji:[[-65,83,-12],[61,78,25],[-37,76,-55],[37,114,55]],
  bartlett:[[25,114,61],[-13,79,65],[-1,113,-66],[25,146,-61],[-55,77,37],[-55,145,37],[25,81,-61]],
  peach:[[47,82,47],[-1,78,-66],[-80,80,16]],
  cherry:[[76,115,31],[37,78,55],[-65,116,13],[0,146,66],[-36,81,55],[-61,79,-25],[-13,113,-65]],
  golden:[[55,79,37],[-55,82,-36],[-16,114,80],[66,116,0],[-58,80,58]],
  plum:[[-36,80,55],[-26,81,-61],[61,77,25]]
}

function lowForks(id,trunk,fruit){
  const supports=forks[id].map(([x,h,z],i)=>{
    const yaw=Math.atan2(x,z)+.44*sin(i*2.4)
    const base=trunk[h>110?3:2]
    const center=[x,h-9,z]
    const elbow=offset(taper(base,center,.43),yaw+1.57,9*cos(i*2),-5)
    const path=[base,elbow,offset(center,yaw,-17,-1),center,offset(center,yaw,17,1),
      offset(center,yaw+.35,34,13),offset(center,yaw+.51,49,39)]
    return {path,x,z,h,yaw}
  })
  for(const f of fruit){
    if(f.height<240)continue
    let error=Infinity
    for(const support of supports){
      const d=Math.hypot(support.x-f.dx,support.z-f.dz)
      const y=f.height-support.h
      if(d>67||d<26||y<151||y>225)continue
      const cost=Math.abs(d-48)+Math.abs(y-190)*.5
      if(cost<error){f.support=support;error=cost}
    }
  }
  return supports
}

// A pruned, open centre on stone fruit and a taller leader on the pear.
// Branch tips, picking coordinates and the visible stem share one skeleton.
function grow([id,species,label,x,y,height,spread,fork,radius,stem]){
  const variation=(...parts)=>draw(0,'orchard',id,...parts)
  const lean=variation('lean')*6.28
  const open=species==='peach'||species==='plum'
  const base=[0,0,0]
  const trunk=[[0,-10,0],[0,12,0],offset(base,lean,8,fork*.62),offset(base,lean+.6,13,fork)]
  for(let j=1;j<=5;j++){
    trunk.push(offset(base,lean+.66*j,12+j*2,fork+(height-fork)*j*(open?.104:.155)))
  }
  const arms=[],fruit=[]
  for(let i=0;i<10;i++){
    const r=key=>variation('arm',i,key)
    const angle=2.4*i+r('turn')*.38+lean
    const stemPoint=trunk[3+Math.floor(i/2)]
    const fraction=i/9
    const length=spread*(.82+.15*r('reach'))*(1-(open?.23:.56)*fraction**2)
    const top=(fork+69)*(1-fraction)+(height-44)*fraction+13*r('height')
    const tip=offset([0,top,0],angle,length,0)
    const elbow=offset(taper(stemPoint,tip,.35),angle+1.57,12*r('bend')-6,open?21:16)
    const bend=offset(taper(elbow,tip,.58),angle-1.57,8,open?13:-9)
    const path=[stemPoint,elbow,bend,tip]
    const spurs=[]
    // Alternating fruiting spurs on the outside of the canopy. Sweet
    // cherries hang in pairs on separate pedicels from one attachment.
    for(let j=0;j<2;j++){
      const side=j===0?-1:1
      const base=path[j+2]
      const anchor=offset(base,angle+side*1.21,20+16*r('spur'+j),r('rise'+j)*14-11)
      spurs.push({base,anchor})
      const count=species==='cherry'?2:1
      const start=fruit.length
      for(let k=0;k<count;k++){
        const key=i+'-'+j+'-'+k
        const size=radius*(.89+.19*r('size'+key))
        const drop=stem*(.8+.38*r('drop'+key))+size*(species==='pear'?1.37:.79)
        const dx=anchor[0]+(count===2?(k?3:-3):r('sway'+key)*2-1)
        const dz=anchor[2]+r('offset'+key)*2-1
        const phase=[4,6,3,7,5,2,8,6,0,4][(2*i+j+3*k)%10]
        fruit.push({id:id+'-'+key,treeId:id,species,dx,dz,height:anchor[1]-drop,
          size,anchor,phase,turn:r('blush'+key)*6.28})
      }
      // Train a crowded spur slightly higher. Move the shared attachment
      // as well as its fruit, so picking silhouettes never overlap.
      const bunch=fruit.slice(start)
      const crowded=()=>bunch.some(a=>fruit.some((b,n)=>n<start&&Math.hypot(a.dx-b.dx,
        (a.dz-b.dz)*depth-(a.height-b.height)*vertical)<a.size+b.size+2))
      while(crowded()){
        anchor[1]+=3
        for(const f of bunch)f.height+=3
      }
    }
    arms.push({path,spurs,angle})
  }
  const supports=lowForks(id,trunk,fruit)
  const [crownHeight,crownRadius]=canopies[id]
  return {id,species,label,x,y,height:crownHeight,spread:crownRadius,
    bearingHeight:height,bearingRadius:spread,trunk,arms,fruit,supports}
}

export const fruitTrees=varieties.map(grow)
export const treeById=new Map(fruitTrees.map(t=>[t.id,t]))

export function fruitPoint(fruit,growth=1){
  const {x,y}=treeById.get(fruit.treeId)
  return [x+fruit.dx*growth,y+(fruit.dz*depth-fruit.height*vertical)*growth]
}

// Never stand in the trunk collider. The optional fruit biases the approach
// under its branch instead of making every pick play from the same spot.
export function treeStand(tree,fruit){
  if(!fruit)return [tree.x,tree.y+72*depth]
  if(fruit.support)return [tree.x+fruit.support.x,tree.y+fruit.support.z*depth]
  const {dx,dz}=fruit
  const d=Math.hypot(dx,dz)||1
  // Stand obliquely so the fruit is in front of the face rather than
  // inside it. The trunk is on the left for the bracing hand.
  const reach=48,r=Math.max(72,d-reach)
  const c=Math.max(-1,Math.min(1,(d*d+r*r-reach*reach)/(2*d*r)))
  const s=Math.sqrt(1-c*c)
  return [tree.x+(dx*c-dz*s)*r/d,tree.y+(dz*c+dx*s)*r/d*depth]
}
