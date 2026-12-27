import {draw} from './random.js'
import {depth} from './country-space.js'
import {hayBarn,byre} from './estate-layout.js'
import {privy} from './outhouse.js'
import {treesIn} from './woodland.js'
import {treeGrowth,treeDistance} from './timber.js'
import {handsBusy} from './drinking.js'
import {holdPlant} from './held-plant.js'
import {flightOf} from './hand-state.js'
import {soakClothes} from './clothing-weather.js'
import {settleLeaves} from './leaf-litter.js'
import {rainfallAt} from './rain-cycle.js'
import {catchRain} from './farm-fixtures.js'
import {fillPenWater} from './pen-water.js'
import {advanceRoots} from './orchard-care.js'
import {flowerState,setFlowerState,wildflowers} from './wildflowers.js'
import {lampReachable} from './lamp-use.js'

import {hooks,pegYaw} from './coat-hooks.js'
import {carriedItem,takeMisplaced} from './house-items.js'
export function coatStand(life){
  if(!life.gear)life.gear={}
  for(const id in hooks){
    const [x,y]=hooks[id]
    const item=life.gear[id]??={id,x,y,zone:'hall',yaw:pegYaw,held:false,hanging:true,on:false}
    if(item.hanging&&(item.yaw!==pegYaw||item.x!==x||item.y!==y)){
      Object.assign(item,{x,y,yaw:pegYaw})
    }
  }
  return life.gear
}

function distance(p,item){
  return p.zone!==item.zone?Infinity:Math.hypot(p.x-item.x,(p.y-item.y)/depth)
}
const porch={x:446,y:355,yaw:.43}
function underneath(p,roof,half,back,front,left=-half){
  const x=p.x-roof.x,z=(p.y-roof.y)/depth
  const c=Math.cos(roof.yaw),s=Math.sin(roof.yaw)
  const localZ=x*s+z*c
  const localX=x*c-z*s
  return localX>=left&&localX<=half&&localZ>=-back&&localZ<=front
}
export function covered(p){
  // Leave shoulder room at the drip line. The low bay starts behind
  // the barn door, so the open loading area in front still gets wet.
  const half=hayBarn.width/2
  return p.zone==='hall'||underneath(p,porch,140,122,122)||underneath(p,privy,privy.width/2+6,privy.length+6,6)||
    underneath(p,hayBarn,half+15,hayBarn.length+15,15)||underneath(p,byre,287,294,-12)||
    underneath(p,hayBarn,half+hayBarn.bay+11,hayBarn.length+13,13-hayBarn.setback,half)
}
// One bounded neighbourhood per person. Felling and regrowth change
// interception immediately, even when the resident stands still.
const nearbyCrowns=new WeakMap()
function throughLeaves(s,p){
  let cell=nearbyCrowns.get(p)
  if(!cell||Math.abs(p.x-cell.x)>96||Math.abs(p.y-cell.y)>96*depth){
    const {x,y}=p
    cell={x,y,trees:treesIn(x-520,y-520*depth,x+520,y+520*depth)}
    nearbyCrowns.set(p,cell)
  }
  let through=1
  for(const tree of cell.trees){
    const growth=treeGrowth(s.life,s.day,tree)
    if(tree.height*growth<(p.height??220))continue
    const needle=tree.kind==='pine'||tree.kind==='cedar'
    const radius=(tree.spread??tree.height*(needle?.24:.42))*growth
    const d=treeDistance(p,tree)/radius
    if(d<1)through*=1-(needle?.53:.4)*growth*(1-d*d)
  }
  return Math.max(.24,through)
}
function tendFlowers(s,rain){
  const life=s.life
  if(life.bloomDay!==s.day){
    for(const [id,until] of Object.entries(life.regrow??{})){
      if(s.day>=until){
        delete life.wildflowers[id]
        delete life.regrow[id]
      }
    }
    life.bloomDay=s.day
  }
  if(rain<.78||life.stormDay===s.day)return
  life.stormDay=s.day
  for(const flower of wildflowers){
    if(flowerState(life,flower.id)!=='fresh'||draw(s.seed,'stem',s.day,flower.id)>.34)continue
    setFlowerState(life,s.day,flower.id,'broken')
  }
}
export function homeWeather(s,people,dt){
  if(!s?.life)return 1
  const {life}=s,gear=coatStand(life),rain=rainfallAt(s)
  catchRain(life,rain,dt)
  fillPenWater(life,rain,dt)
  advanceRoots(life,s.day,rain,dt)
  const overnight=life.bloomDay!=null&&life.bloomDay!==s.day
  const water=overnight?0:life.soilWater??rain
  const saturation=Math.min(1,rain*1.55)
  life.soilWater=water+(saturation-water)*(-Math.expm1(-dt/(water>saturation?80:12)))
  // Surface water outlasts a shower. A saturated blade sheds excess
  // water immediately, while the remaining beads evaporate over time.
  const retained=overnight?0:life.leafWater??0
  const film=Math.min(1,rain*1.34)
  life.leafWater=retained+(film-retained)*(-Math.expm1(-dt/(retained>film?52:6)))
  if(life.leafWater<.001&&!rain)life.leafWater=0
  const press=overnight?0:life.leafPressure??0
  life.leafPressure=press+(rain*rain-press)*(-Math.expm1(-dt/1.28))
  const storm=rain>.8&&life.leafWater>.75
  life.sheetRain=storm?(overnight?0:life.sheetRain??0)+dt*(rain-.8)*5:0
  // Only sustained downpours loosen additional foliage. Existing seasonal
  // rank and flight paths govern which blades come off and where they land.
  if(life.sheetRain>6){
    const loss=life.washedLeaves??={season:life.season,loss:0}
    if(loss.season!==life.season){loss.season=life.season;loss.loss=0}
    loss.loss=Math.min(.045,loss.loss+Math.min(dt,life.sheetRain-6)*(rain-.8)*.006)
  }
  tendFlowers(s,rain)
  if(Number.isFinite(s.day)&&Number.isFinite(s.minute))settleLeaves(s,dt)
  for(const p of people){
    const stats=s.people[p.id]
    if(!stats)continue
    const hero=p.id==='zhou'
    if(hero){
      if(handsBusy(p)||p.active||p.zone==='hall')gear.umbrella.on=false
      if(handsBusy(p)||p.active)gear.flashlight.on=false
    }
    const umbrella=hero&&gear.umbrella.held&&gear.umbrella.on
    const coat=hero&&gear.raincoat.held&&gear.raincoat.on
    const exposed=rain>0&&!covered(p)&&!p.absent&&!p.private
    const shelter=exposed?1-throughLeaves(s,p)*(umbrella&&coat?.005:umbrella?.07:coat?.16:1):1
    if(overnight)soakClothes(p,480,0,1,stats)
    soakClothes(p,dt,rain,shelter,stats)
  }
  return rain
}
export function takeHomeItem(s,p,item){
  if(!item||p.active||p.private)return false
  const {life}=s
  const usingLighter=item.candle&&item.kind==='light'&&carriedItem(life,p)==='lighter'
  if(handsBusy(p)&&!usingLighter)return false
  if(item.kind==='loose')return !life.pantry?.held&&!life.gear?.flashlight?.on&&!life.gear?.umbrella?.on&&
    takeMisplaced(life,item.id,p)
  if(item.kind==='flower'){
    const flower=wildflowers.find(f=>f.id===item.id)
    if(!flower||p.zone!=='yard'||Math.hypot(p.x-flower.x,(p.y-flower.y)/depth)>104||
      flowerState(life,item.id)!=='fresh')return false
    if(!holdPlant(s,p,{...flower,kind:'flower',bloom:flower.kind}))return false
    setFlowerState(life,s.day,item.id,'picked')
    const bunch=life.cutFlowers??={}
    bunch[flower.kind]=(bunch[flower.kind]??0)+1
  }else if(item.kind==='light'){
    if(!lampReachable(item,p))return false
    if(usingLighter)life.houseItems.lighter.on=false
    life.switches??={}
    life.switches[item.id]=!(life.switches[item.id]??item.on)
  }else{
    const gear=coatStand(life)[item.id]
    if(!gear||flightOf(gear)||gear.held||gear.carrier||gear.storedIn||distance(p,gear)>111)return false
    gear.held=true
    gear.hanging=false
    gear.on=gear.id==='raincoat'
  }
  return true
}
export function handleGear(life,p,id,drop,ground){
  const gear=coatStand(life),item=gear[id]
  if(!item?.held||p.active||p.private||p.seat||handsBusy(p))return false
  if(drop){
    if(!ground||distance(p,{x:ground[0],y:ground[1],zone:p.zone})>110)return false
    Object.assign(item,{x:ground[0],y:ground[1],zone:p.zone,yaw:-p.heading,held:false,on:false})
  }else{
    if(id==='umbrella'&&p.zone==='hall')return false
    item.on=!item.on
    if(id!=='raincoat'&&item.on)gear[id==='umbrella'?'flashlight':'umbrella'].on=false
  }
  return true
}
