import {inReach} from './interaction-range.js'
import {spendEnergy} from './provisions.js'
import {handsBusy} from './drinking.js'
import {holdPlant} from './held-plant.js'
import {witness,remember} from './recollections.js'
import {adjust,recordChange} from './relationships.js'
import {sites} from './grounds.js'
import {rainfallAt} from './rain-cycle.js'

export const tools=['hoe','greens','tomato','can','tongs']
export const work=['till','seed','cover','water','weed','pest','harvest']
const effort={till:2,seed:.25,cover:.5,water:.5,weed:1,pest:.25,harvest:1}
const now=s=>(s.day-1)*1440+s.minute
export const earth=()=>({grains:[],trusses:0,tilled:false,seed:'',buried:false,moisture:0,growth:0,weed:false,pest:false,eggs:false,wiped:[]})
export const planted=(seed,growth,weed=false,pest=false)=>({
  ...earth(),tilled:true,seed,buried:true,growth,moisture:78,weed,pest,eggs:pest
})
export function gardenState(s){
  if(!s.life.garden){
    const beds=[planted('tomato',100),planted('greens',65,true),planted('tomato',73),planted('greens',81,false,true),
      planted('greens',60,true),earth(),earth(),planted('greens',100),
      earth(),earth(),earth(),earth()]
    if(s.life.plan?.chores?.pick)beds[7]=earth()
    if(s.life.gardenDry)for(const b of beds)b.moisture=0
    s.life.garden={beds,last:now(s),rack:{},jar:false,caught:0,loose:{tomato:0,greens:0},water:0,harvest:0,
      speed:1,delay:45,penalty:3,practice:{},history:[]}
  }
  const g=s.life.garden
  // Old saves rendered the clutch and caterpillar together.
  g.clutches??=0
  for(const bed of g.beds){
    bed.eggs??=bed.pest
    bed.wiped??=[]
  }
  return g
}
export function practice(s,p){
  return gardenState(s).practice[p.id]??=Object.fromEntries(work.map(k=>[k,0]))
}
export function difficulty(s,p,key){
  const learned=practice(s,p)[key]+(p.nature.skills.planting||0)*4
  const rate=1/(1+Math.log1p(learned/10)*.55)
  const factor={seed:0,cover:.56,pest:.29,water:.23,harvest:.44}[key]??1
  return {distance:Math.round(18+88*rate)*factor,cost:Math.ceil(effort[key]*(.35+.65*rate)*4)/4}
}
export const canGarden=(s,p)=>!s.ending&&s.people[p.id]?.alive&&inReach(p,'garden')&&!handsBusy(p)&&!p.rising&&!p.reserved
// Tools on the ground, partial packets and filled cans belong to the plot.
// The transient grip belongs to one visit. Leaving returns held gear to the rack.
export function visitGarden(s,p){
  if(!canGarden(s,p))return null
  const g=gardenState(s),stats=s.people[p.id],xp=practice(s,p)
  let tool='',closed=false,count=0
  function putBack(){
    // Reserve seeds in hand until each one leaves the fingers, including on autosave.
    count=0;tool=''
  }
  const ready=()=>!closed&&canGarden(s,p)
  function grip(item,fromFloor=false){
    if(!ready())return false
    if(item==='jar'){g.jar=!g.jar;return true}
    if(item==='greens'||item==='tomato')return false
    if(item&&(!tools.includes(item)||!!g.rack[item]!==fromFloor))return false
    if(fromFloor)delete g.rack[item]
    const again=item===tool
    putBack()
    if(!again)tool=item
    return true
  }
  function scoop(kind,n){
    if(!ready()||!['tomato','greens'].includes(kind)||!Number.isSafeInteger(n)||n<1||tool&&tool!==kind)return 0
    if(count===g.loose[kind]&&count<16&&s.stock.seed>=1){s.stock.seed--;g.loose[kind]+=24}
    const take=Math.min(16-count,n,g.loose[kind]-count)
    if(take){tool=kind;count+=take}
    return take
  }
  function recover(index,grain){
    const b=g.beds[index],a=b?.grains[grain]
    if(!ready()||!a||b.buried||count>=16||tool&&tool!==a.kind)return false
    tool=a.kind;count++;g.loose[tool]++
    b.grains.splice(grain,1)
    if(!b.grains.length)b.seed=''
    return true
  }
  function drop(x,z){
    if(!tool||count||!ready()||!Number.isFinite(x+z))return false
    g.rack[tool]={x,z,at:now(s),by:p.id,seen:[]}
    tool=''
    return true
  }
  function wipeDew(index,drop){
    const b=g.beds[index]
    if(!ready()||!b?.buried||tool||!Number.isInteger(drop)||drop<0||b.wiped.includes(drop))return false
    b.wiped.push(drop)
    return true
  }
  // A gesture has to finish with the same tool and a valid target. No debit on press.
  function finish(action,index,distance,intoJar=false,x=0,z=0){
    const key=action==='eggs'?'pest':action
    const b=g.beds[index]
    if(!ready()||!b||!work.includes(key))return 'away'
    const {cost,distance:span}=difficulty(s,p,key)
    const tap=key==='pest'&&!intoJar&&distance>=0&&distance<=5
    if(!Number.isFinite(distance)||(!tap&&distance<span))return 'further'
    if(stats.energy<cost)return 'tired'
    if(b.weed&&key!=='weed'&&key!=='pest'&&!b.seed)return 'weeds'
    switch(key){
      case 'till':
        if(tool!=='hoe'||b.tilled||b.seed)return 'wrong'
        b.tilled=true
        break
      case 'seed':
        if(!count||b.buried||!Number.isFinite(x+z)||Math.abs(x)>.4||Math.abs(z)>.36)return 'wrong'
        if(b.seed&&b.seed!==tool)return 'mixed'
        if(b.grains.length>=24)return 'crowded'
        b.grains.push({kind:tool,x,z})
        b.seed||=tool
        g.loose[tool]--
        if(!--count)tool=''
        break
      case 'cover':
        if(tool||!b.seed||b.buried)return 'wrong'
        if(!b.tilled)return 'dig'
        b.buried=true
        break
      case 'water':
        if(tool!=='can'||!b.tilled||b.moisture>=100)return 'wrong'
        if(!g.water){
          if(s.stock.water<1)return 'dry'
          s.stock.water--;g.water=4
        }
        g.water--;b.moisture=100;b.wiped=[]
        break
      case 'weed':
        if(tool||!b.weed||!holdPlant(s,p,{id:'weed:'+index,kind:'weed',height:22}))return 'wrong'
        b.weed=false
        break
      case 'pest':
        if(!b[action]||!['','tongs'].includes(tool)||intoJar&&!g.jar)return 'wrong'
        if(intoJar)g[action==='eggs'?'clutches':'caught']++
        b[action]=false
        b.bitten=true
        break
      case 'harvest':
        if(tool||!b.buried||!b.seed||b.growth<100)return 'unripe'
        if(b.pest)return 'holes'
        g.basket??=[]
        g.basket.push(b.seed)
        if(g.basket.length>9)g.basket.shift()
        // Pick the ripe fruit only. The others ripen in place over time.
        if(b.seed==='tomato'&&(b.trusses||0)<2){
          b.trusses=(b.trusses||0)+1
          b.growth=b.trusses===1?83:68
        }else Object.assign(b,earth(),{weed:b.weed,bitten:false})
        g.harvest++
        s.stock.food++
        break
    }
    const before=stats.energy
    spendEnergy(stats,cost)
    stats.energy=Math.round(stats.energy*100)/100
    xp[key]++
    g.history.unshift({key,index,by:p.id,level:xp[key],cost})
    if(g.history.length>12)g.history.pop()
    recordChange(s,p,'garden',[{key:'energy',from:before,to:stats.energy}])
    return ''
  }
  return {grip,drop,scoop,recover,finish,wipeDew,get tool(){return tool},get count(){return count},close(){closed=true;putBack()}}
}

export function stepGarden(s,w){
  const g=s.life.garden
  if(!g)return
  const t=now(s),dt=t-g.last
  if(dt>=1){
    const rain=rainfallAt(s)
    for(const [index,b] of g.beds.entries()){
      if(!b.tilled)continue
      const wet=rain?dt:Math.min(dt,b.moisture*28)
      b.moisture=rain?Math.min(100,b.moisture+dt*rain):Math.max(0,b.moisture-dt/28)
      if(!b.buried||b.growth>=100)continue
      const prior=b.growth
      const spacing=1/(1+.09*Math.max(0,b.grains.length-3))
      b.growth=Math.min(100,prior+wet*g.speed*spacing/(b.seed==='tomato'?26:17)*(b.weed?.63:1)*(b.pest?.75:1))
      // Independent of visitor draws. Thresholds are crossed once per planting.
      if(prior<25&&b.growth>=25&&index%3===0)b.weed=true
      if(prior<55&&b.growth>=55&&index%3===1)b.pest=b.eggs=true
    }
    g.last=t
  }
  for(const item of Object.values(g.rack)){
    if(t-item.at<g.delay)continue
    const [x,y]=sites.garden.at
    for(const relative of w.all){
      if(relative.nature.ties[item.by]!=='child'||item.seen.includes(relative.id)||
        !s.people[relative.id].alive||!witness(relative,{zone:'yard',x:x+item.x*36,y:y+item.z*19}))continue
      item.seen.push(relative.id)
      adjust(s,relative,'gardenMess',{mood:-g.penalty})
      remember(s,relative.id,null,'菜地边的东西用完了，也不知道收好。')
    }
  }
}
