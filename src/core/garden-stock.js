import {draw} from './random.js'

export const seedsPerPacket=24
const dryBedThreshold=25
// The same three stem positions are used in the bed and on the plant mesh.
// Old plants predate sowing numbers and start at generation zero.
const ripeningOrder=[1,0,2]
export function tomatoFruit(b,index,slot=ripeningOrder[b.trusses??0]){
  const order=ripeningOrder.indexOf(slot),picked=b.trusses??0
  if(b.seed!=='tomato'||!b.buried||order<0||order<picked)return null
  return {id:['tomato',index,b.sowing??0,slot].join('/'),ripe:order===picked&&b.growth>=100}
}
// A limit on seeds selected for sowing, not the number inside a fruit.
// Each fruit has one replayable selection. Cold and pest damage reduce it.
function viableSeeds(seed,g,b,id){
  const sample=Math.floor(Math.min(seedsPerPacket,Math.max(0,g.seedSelection)))
  const survival=(b.bitten?.65:1)*(1-.8*Math.min(1,Math.max(0,b.cold??0)))
  const quality=(.45+.5*draw(seed,'seed quality',id))*survival
  let kept=0
  for(let i=0;i<sample;i++)if(draw(seed,'selection',id,i)<quality)kept++
  return kept
}
export const earth=()=>({grains:[],trusses:0,tilled:false,seed:'',buried:false,moisture:0,growth:0,cold:0,weed:false,pest:false,eggs:false,wiped:[]})
export const planted=(seed,growth,weed=false,pest=false)=>({
  ...earth(),tilled:true,seed,buried:true,growth,moisture:78,weed,pest,eggs:pest
})

export function openPacket(s,g,kind){
  if(!(s.stock.seed>=1))return false
  s.stock.seed--
  g.loose[kind]+=seedsPerPacket
  return true
}
export function sow(g,b,kind,x,z){
  if(!(g.loose[kind]>=1))return false
  b.grains.push({kind,x,z})
  b.seed||=kind
  g.loose[kind]--
  return true
}
export function cover(b){
  b.buried=true
  b.sowing=(b.sowing??0)+1
}
export function irrigateBed(s,g,b){
  if(!g.water){
    if(!(s.stock.water>=1))return false
    s.stock.water--;g.water=4
  }
  g.water--;b.moisture=100;b.wiped=[]
  return true
}
export function takeHarvest(s,g,index,fruitId,save){
  const b=g.beds[index]
  let receipt={}
  if(!b.buried||!['greens','tomato'].includes(b.seed)||!(b.growth>=100))return 'unripe'
  if(b.pest)return 'holes'
  if(b.seed==='tomato'){
    const fruit=tomatoFruit(b,index)
    if(!fruit?.ripe||fruit.id!==fruitId)return 'unripe'
    receipt={fruitId}
  }else if(fruitId!=null||save)return 'wrong'
  if(save){
    receipt.saved=viableSeeds(s.seed,g,b,fruitId)
    g.loose.tomato+=receipt.saved
  }else{
    g.basket??=[]
    g.basket.push(b.seed)
    if(g.basket.length>9)g.basket.shift()
    g.harvest++
    s.stock.food++
  }
  // Pick the ripe fruit only. The others ripen in place over time.
  if(b.seed==='tomato'&&(b.trusses||0)<ripeningOrder.length-1){
    b.trusses=(b.trusses||0)+1
    b.growth=b.trusses===1?83:68
  }else Object.assign(b,earth(),{weed:b.weed,bitten:false})
  return receipt
}

export function ripeBed(g){
  return g?.beds.findIndex((b,i)=>b.buried&&!b.pest&&b.growth>=100&&
    (b.seed==='greens'||tomatoFruit(b,i)?.ripe))??-1
}

// One completed duty tends a single real bed. A visit in progress may have
// left uncovered grains on it. Leave that work for its owner.
export function gardenShift(s,id,finish,winter){
  const g=s.life?.garden
  if(!g||g.shift?.day===s.day&&g.shift.workers.includes(id))return
  let index=ripeBed(g),source
  if(index>=0){
    const b=g.beds[index],fruitId=tomatoFruit(b,index)?.id
    const crop=b.seed,sowing=b.sowing??0
    const picked=takeHarvest(s,g,index,fruitId,false)
    if(typeof picked==='string')return
    source={action:'harvest',index,crop,sowing,...picked}
  }else{
    if(winter||!(g.water>=1||s.stock.water>=1))return
    const kind=g.loose.tomato>=1?'tomato':'greens'
    const empty=g.beds.findIndex(b=>!b.buried&&!b.seed&&!b.weed&&!b.grains.length)
    const dry=g.beds.findIndex(b=>b.buried&&b.moisture<dryBedThreshold)
    const before=s.stock.water
    if(dry>=0){
      index=dry
      source={action:'water',index}
    }else{
      if(empty<0||!(g.loose[kind]>=1||openPacket(s,g,kind)))return
      index=empty
      const b=g.beds[index]
      b.tilled=true
      sow(g,b,kind,0,0)
      cover(b)
      source={action:'sow',index,crop:kind,sowing:b.sowing}
    }
    irrigateBed(s,g,g.beds[index])
    source.water=before-s.stock.water
  }
  g.beds[index].tendedAt=(s.day-1)*1440+finish
  if(g.shift?.day!==s.day)g.shift={day:s.day,workers:[]}
  g.shift.workers.push(id)
  return source
}
