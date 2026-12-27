// Stable save identifiers stay with the birds when their positions change.
// Each arc of scattered kernels is reached by one bird. Centres are in
// unprojected pen units. Keep a lane clear for the cow and the water tub.
export const flock=[
  {id:'hen1',x:28,z:24,h:45,yaw:-1.1,dx:11,dz:78,face:.16,start:1.62,pace:.58,count:15},
  {id:'hen2',x:62,z:-16,h:40,yaw:.48,dx:49,dz:41,face:-.08,start:1.47,pace:.61,count:13},
  {id:'hen3',x:102,z:23,h:41,yaw:-1.64,dx:77,dz:90,face:-.22,start:2.1,pace:.48,count:16},
  {id:'duck1',x:174,z:54,h:35,yaw:-1.13,dx:126,dz:54,face:-.59,start:1.36,pace:.66,count:12,duck:true},
  {id:'duck2',x:212,z:105,h:34,yaw:.6,dx:165,dz:105,face:-1.16,start:1.88,pace:.55,count:14,duck:true}
]

export const herd=[
  {id:'cow',name:'奶牛',water:15,kind:'hay'},
  ...flock.map(b=>({id:b.id,name:(b.duck?'鸭':'鸡')+' '+b.id.slice(-1),water:b.duck?.75:.5,kind:'grain'}))
]
export const overnightUse=herd.reduce((sum,a)=>sum+a.water,0)
const initial=Object.freeze({hunger:32,thirst:0,health:100})
export const animal=(life,id)=>life?.animals?.[id]??initial
export const alive=(life,id)=>animal(life,id).health>0
export const canFeed=(life,kind)=>herd.some(a=>a.kind===kind&&alive(life,a.id))
export const hasHens=life=>flock.some(b=>!b.duck&&alive(life,b.id))
function mutable(life,id){
  return (life.animals??={})[id]??={...initial}
}
export function setAnimal(life,id,key,value){
  if(!herd.some(a=>a.id===id)||!Object.hasOwn(initial,key)||!Number.isFinite(value))return false
  mutable(life,id)[key]=Math.max(0,Math.min(100,value))
  return true
}

export function swallow(life,id,portion){
  if(!alive(life,id))return
  const a=mutable(life,id)
  a.hunger=Math.max(0,a.hunger-portion*40)
}

// One full day without water adds 50 thirst. A shared shortage is
// prorated to each animal's remaining deficit, independent of list order.
export function waterShares(life,tub){
  if(tub<=0||!life.animals)return
  let total=0
  for(const a of herd)if(alive(life,a.id))total+=animal(life,a.id).thirst*a.water/50
  if(total<1e-8)return
  const ratio=Math.min(1,tub/total),shares={}
  for(const {id} of herd){
    const need=animal(life,id).thirst
    if(need>0&&alive(life,id))shares[id]=need*ratio
  }
  return {shares,litres:Math.min(tub,total)}
}
export function drink(life,tub){
  const round=waterShares(life,tub)
  if(!round)return tub
  for(const [id,share] of Object.entries(round.shares))mutable(life,id).thirst-=share
  return tub-round.litres
}

export function useReserves(life,tub,quarters){
  if(!quarters)return tub
  for(const {id} of herd){
    const a=mutable(life,id)
    if(a.health<=0)continue
    a.hunger=Math.min(100,a.hunger+8*quarters)
    a.thirst=Math.min(100,a.thirst+12.5*quarters)
  }
  return drink(life,tub)
}
export function overnightCare(life,tub,nights){
  for(let i=0;i<nights;i++){
    if(!herd.some(a=>alive(life,a.id)))break
    tub=useReserves(life,tub,4-(life.penRound??0))
    life.penRound=0
    for(const {id} of herd){
      const a=animal(life,id)
      if(a.health<=0)continue
      const loss=Math.max(0,(a.hunger-72)*.65)+Math.max(0,(a.thirst-48)*.72)
      const gain=a.hunger<=55&&a.thirst<=10?9:0
      a.health=Math.max(0,Math.min(100,a.health-loss+gain))
    }
  }
  return tub
}
