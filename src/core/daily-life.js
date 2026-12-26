import {draw} from './random.js'
import {initDrinking,stepCups,tidyCups} from './drinking.js'
import {stepGarden} from './garden.js'
import {stepShoal} from './river.js'
import {serveMeal,stopService,pot} from './hot-dishes.js'
import {watchPot,relayMeal,announceMeal,answerMeal,headsToMeal} from './meal-calls.js'
import {foodTemperature,climate} from './temperature.js'
import {flawOf,habit,matters} from './temperament.js'
import {adjust,socialEffect,restOvernight,disposition,shareActivity} from './relationships.js'
import {furniture,seats} from './furniture.js'
import {hearthMarks} from './hearth.js'
import {members,clamp} from './provisions.js'
import {applyNature,nameOf} from './nature.js'
import {exertion} from './exertion.js'
export {hurry} from './exertion.js'
import {affinity,smallTalk,stepTalk,endTalk,inviteNeighbor} from './small-talk.js'
import {door,gate,visitor,sites,moveZone,enterZone,atGate,samePlace} from './grounds.js'
import {sound,chat,quickExchange,witness,remember,sceneFact,distance,updateSigns} from './recollections.js'
import {washroom,requestWash} from './washroom.js'
export {requestWash,deodorize} from './washroom.js'

const seat=furniture.fireside.seat
const kitchen=[765,232],sink=[853,216]
// The only lane to the drying board passes the left side of the basin.
// Stand to either side of the tap so a diner can still leave the kitchen.
const washSide=[884,229],drySide=[793,232]
const washMinutes=19
const diningSeats=Object.keys(furniture.dining.seats).map(id=>'dining-'+id)
const mealNames=['早饭','午饭','晚饭']
const recipes=[
  [{dish:'小米粥和煎蛋',moisture:1},{dish:'葱油面',moisture:.86}],
  [{dish:'土豆炖肉',moisture:.96},{dish:'野菜饺子',moisture:.78}],
  [{dish:'杂粮焖饭',moisture:.64},{dish:'萝卜炖鸡',moisture:1}]
]
const roll=(s,...keys)=>draw(s.seed,'house-life',s.day,...keys)
const residents=(s,world)=>members(s).map(id=>world.people[id].person).filter(p=>!p.absent)
const bySkill=(people,key)=>people.filter(p=>p.nature.skills[key]).sort((a,b)=>b.nature.skills[key]-a.nature.skills[key])[0]
const within=(p,xy,r=3)=>Math.hypot(p.x-xy[0],p.y-xy[1])<r
const areaPoint=(xy,zone='yard')=>({x:xy[0],y:xy[1],zone})

export function dayPlan(s,world){
  const people=residents(s,world),wake={}
  for(const p of people){
    const start=p.nature.age>=55?330:353
    wake[p.id]=start+Math.floor(roll(s,p.id,'rise')*49)
  }
  const meals=mealNames.map((name,i)=>{
    const dish=Math.floor(roll(s,'recipe',i)*2)
    const minutes=Math.min(120,[40,67,58][i]+dish*21+Math.floor(roll(s,'cook',i)*34))
    return {name,...recipes[i][dish],minutes,start:[368,655,995][i]+Math.floor(roll(s,'start',i)*16),ate:[]}
  })
  return {day:s.day,wake,meals,washed:[],queue:[],outing:420+Math.floor(roll(s,'return')*46),
    helped:[],visits:{},breaks:{},airUntil:0}
}

export function initLife(s,world,restored=false){
  const fresh=!s.life
  s.life??={memories:{},cues:[],agreements:{},gate:s.guest==='waiting'&&!world.people.gu.person.memory.state.started}
  const life=s.life
  for(const p of world.all){
    applyNature(p,s.people[p.id])
    const stats=s.people[p.id]
    p.recovery=stats.recovery
    stats.flaw=flawOf(s.seed,p.id,p.profile,p.nature,stats.flaw)
    stats.mood??=55
    stats.strain??=10
    p.zone??='hall'
  }
  if(fresh&&life.gate){
    const guest=world.people.gu
    moveZone(guest,'outside',visitor,-2.28)
    if(!restored)moveZone(world.player,'hall',[1020,674],-2.48)
    guest.person.daily=true
  }
  if(!life.plan)life.plan=dayPlan(s,world)
  initDrinking(s,world)
  if(life.gate&&s.guest==='waiting')world.people.gu.person.daily=true
  return life
}
export function newMorning(s,world){
  const life=s.life
  for(const meal of life.plan.meals)stopService(world,meal)
  life.cues=[]
  if(['leak','flood'].includes(s.weather?.id))life.gardenDry=false
  world.player.person.inviter=null
  world.player.person.idleTime=0
  life.gate=false
  life.plan=dayPlan(s,world)
  for(const h of Object.values(world.people)){
    const p=h.person
    endTalk(world,p)
    restOvernight(s,p)
    delete s.people[p.id].recovery
    delete p.recovery
    delete p.arriving
    p.private=false;p.daily=p!==world.player.person;p.dailyLabel=''
    p.signal=null;p.reaction?.cancel('morning');p.reaction=null
    p.reactionLabel='';p.reserved=false
    const slot=world.all.indexOf(p)
    moveZone(h,'hall',[[988,548],[561,552],[766,235],[744,460]][slot]||[794,465],1.6)
  }
}
export function ring(s,world){
  const life=s.life
  if(!life.gate||s.guest!=='waiting')return
  life.rang=s.minute
  sound(s,world,'bell',areaPoint(gate),'铁门外有人摇铃')
  const home=residents(s,world)
  const guard=home.filter(p=>p!==world.player.person&&p.nature.family>=65&&p.nature.caution>=60)
    .sort((a,b)=>(b.nature.alert+b.nature.family)-(a.nature.alert+a.nature.family))[0]
  if(guard&&!life.guard){
    life.guard=guard.id
    life.checkUntil=s.minute+1.75
  }
}

// Each errand goes through the actual doors. Do not change a route in the
// middle of a player conversation, a serving action, or a seat transition.
function go(w,h,zone,key,point,action,face,label,seatId){
  const p=h.person
  p.daily=true
  if(p.recovery||p.focus||p.reserved||p.rising||p.active||p.signal)return false
  p.dailyLabel=label
  if(p.zone!==zone){
    const origin=p.zone
    if(!door[origin])return false
    // At the single-width threshold the exiting resident has priority.
    // Wait off the approach rather than blocking both directions forever.
    if(zone==='hall'&&w.all.some(q=>q!==p&&!q.absent&&!q.private&&q.zone==='hall'&&
      q.dailyTarget==='door-yard'&&within(q,door.hall,60))){
      h.guide('yield-hall',[489,451],'idle',-2)
      return false
    }
    if(within(p,door[origin],2))enterZone(w,h,zone)
    else h.guide('door-'+zone,door[origin],'idle',0)
    return false
  }
  return h.guide(key,point,action,face,seatId)
}

function noticeFamily(s,w,p,spouse){
  const text=p.nature.talk<40?'你别动，我去看。':'你留在屋里，先别开门。我去看看是谁。'
  if(!quickExchange(s,p,spouse,text))return false
  s.life.warned=true
  sound(s,w,'call',p,text,p.id)
  return true
}
function checkBell(s,w){
  const l=s.life,h=w.people[l.guard]
  if(!h||h.person.absent)return
  const p=h.person
  if(s.minute>l.checkUntil||s.guest!=='waiting'){
    if(p.daily&&!p.rising){p.daily=false;p.dailyLabel='';h.stop();h.resume()}
    return
  }
  const spouse=residents(s,w).find(q=>p.nature.ties[q.id]==='spouse')
  // A warning only needs to reach its listener. Try from here first and
  // keep checking on the way, so a clear call can end the detour early.
  if(!l.warned&&spouse&&!spouse.private&&!spouse.serving&&samePlace(p,spouse)&&s.minute<l.rang+.85){
    if(p.focus||p.exchange||p.active||p.reserved||p.private)return
    if(noticeFamily(s,w,p,spouse))return
    const gap=distance(p,spouse)
    if(gap<=0)return
    const dx=p.x-spouse.x,dy=p.y-spouse.y
    const point=seats[spouse.seat]?.approach??[spouse.x+dx*140/gap,spouse.y+dy*140/gap]
    go(w,h,p.zone,'warn',point,'chat',Math.atan2(-dy*1.65,-dx),'去叮嘱家人')
  }else if(go(w,h,'hall','check',[1191,710],'watch',.23,'去门边查听')&&!l.checked){
    l.checked=true
    sceneFact(s,w,p,'去门边听了听动静。')
  }
}

function mealTime(s,w,team,free){
  const plan=s.life.plan,now=s.minute
  const meal=plan.meals.find(m=>now>=m.start&&!m.done)
  if(!meal)return
  const cooks=team.filter(p=>p!==w.player.person&&p.nature.skills.cooking)
  const cook=cooks.find(p=>p.id===meal.cook)??bySkill(cooks,'cooking')
  if(meal.ready!=null)answerMeal(s,w,meal,free)
  if(meal.service||(meal.finished!=null&&!meal.ready&&cook&&free.includes(cook))){
    const serving=meal.ready==null
    const helper=cook&&relayMeal(s,w,meal,cook,free,go)
    serveMeal(s,w,meal,cook)
    if(serving&&meal.ready!=null)announceMeal(s,w,meal,cook,team,free)
    if(!meal.ready||meal.service){
      const server=w.people[meal.service?.who]?.person
      if(!meal.ready&&cook&&server&&server!==cook&&free.includes(cook)){
        go(w,w.people[cook.id],'hall','clear-'+meal.name,[993,261],'rest',2.6,'腾出灶台')
      }
      return [cook,server,helper].filter(Boolean)
    }
  }
  if(!cook||now>=meal.start+265){meal.done=true;return}
  if(!free.includes(cook))return
  const h=w.people[cook.id]
  if(!meal.ready){
    const progress=meal.began==null?0:(now-meal.began)/meal.minutes
    const cutting=progress<.3
    if(go(w,h,'hall',(cutting?'cut-':'stir-')+meal.name,cutting?kitchen:pot,cutting?'cut':'stir',cutting?1.48:-1.75,'做'+meal.dish)){
      meal.cook=cook.id
      if(meal.began==null){
        meal.began=now
        sceneFact(s,w,cook,'开始做'+meal.dish+'。')
      }
      if(!cutting)watchPot(s,w,meal,cook,team,free)
      if(progress>=1){
        meal.heat={time:now,value:foodTemperature(s,meal)}
        meal.finished=now
        cook.task='rest'
      }
    }
    return [cook,relayMeal(s,w,meal,cook,free,go)].filter(Boolean)
  }
  if(now<meal.ready+52){
    const diners=[]
    for(const p of free){
      if(p.nature.skills.tracking&&meal===plan.meals[0]&&now<plan.outing)continue
      if(!headsToMeal(s,meal,p))continue
      const chair=tableSeat(s,p),place=seats[chair]
      const served=s.people[p.id].rations&&(s.stock.food||plan.portions?.includes(p.id))
      if(go(w,w.people[p.id],'hall','meal-'+meal.name+'-'+chair,place.at,served?'eat':'rest',place.face,
        served?'围桌吃'+meal.name:'到餐桌边坐坐',chair)){
        takeMeal(s,w,p,meal)
      }
      diners.push(p)
    }
    return diners
  }
  if(now<meal.ready+86||now<meal.washUntil||!meal.cleaned&&now<meal.ready+102){
    const workers=[cook]
    // Let the guests leave the narrow end of the table first, then bring
    // the dishes through. The helper follows when the sink is occupied.
    if(now<meal.ready+55)return free.filter(p=>p===cook||p.nature.ties[cook.id])
    if(go(w,h,'hall','dishes-'+meal.name,washSide,'dishes',-2.17,'收拾碗筷')&&!meal.cleaned){
      meal.cleaned=true
      // Walking around a pulled-out chair costs time. Let the second
      // diner reach the drying side before returning to other chores.
      meal.washUntil=Math.min(meal.ready+102,now+washMinutes)
      sceneFact(s,w,cook,'在洗碗。')
    }
    const helper=free.find(p=>p!==cook&&p.nature.ties[cook.id]&&
      roll(s,p.id,meal.name,'help')<clamp(.65*p.nature.family+.25*p.nature.morality+.4*disposition(s,p,cook))/100)
    if(helper){
      workers.push(helper)
      if(!meal.cleaned)return workers
      if(go(w,w.people[helper.id],'hall','help-'+meal.name,drySide,'dishes',-1.08,'帮忙洗碗')&&!meal.helped){
        meal.helped=true
        socialEffect(s,helper,cook,'help')
        sceneFact(s,w,helper,'帮'+nameOf(cook)+'洗碗。')
        chat(s,helper,cook,helper.nature.talk<40?'我来。':'你忙了这么久，锅碗我来洗吧。')
      }
    }
    return workers
  }
  meal.done=true
}
export function takeMeal(s,w,p,meal){
  const stats=s.people[p.id],plan=s.life.plan
  if(!meal?.ready||s.minute<meal.ready||s.minute>=meal.ready+52||meal.ate.includes(p.id)||!stats.rations||
     p.private||p.absent||!stats.home||!stats.alive||p.cupId||p.cupMotion||
     p.zone!=='hall'||!within(p,tablePlace(s,p),12))return false
  // A habitual host waits for someone else to start before eating.
  if(p!==w.player.person&&stats.full>=40&&habit(s,p)==='fuss'&&matters(s,w.player.person,p).resolved!=='share'&&
    !meal.ate.length&&s.minute<meal.ready+9){
    p.task='rest';p.dailyLabel='等大家先动筷'
    return false
  }
  if(!plan.portions)plan.portions=[]
  if(!plan.portions.includes(p.id)){
    if(!s.stock.food)return false
    s.stock.food--;plan.portions.push(p.id)
  }
  for(const id of meal.ate){
    const other=w.people[id]?.person
    if(other&&!other.private&&!other.absent&&other.zone==='hall'&&within(other,tablePlace(s,other),12)){
      shareActivity(s,'dine',p.id,id)
    }
  }
  meal.ate.push(p.id)
  const room=climate(s).hall
  const portions=meal.portions??={}
  portions[p.id]={time:s.minute,value:room+.74*(foodTemperature(s,meal)-room)}
  stats.full=clamp(stats.full+14)
  adjust(s,p,'meal',{mood:3,strain:-2})
  remember(s,p.id,p.id,'我吃了'+meal.dish+'。','self')
  return true
}
// Swap assignments rather than sending the next diner to an occupied chair.
export function tableSeat(s,p){
  const slot=Object.keys(s.people).indexOf(p.id)
  const chosen=diningSeats.indexOf(s.life?.chair)
  if(chosen<0)return diningSeats[slot]
  return diningSeats[slot===0?chosen:slot===chosen?0:slot]
}
export const tablePlace=(s,p)=>seats[tableSeat(s,p)].at

function downtime(s,w,p,free){
  const h=w.people[p.id],now=s.minute,l=s.life,plan=l.plan
  const spouse=free.find(q=>p.nature.ties[q.id]==='spouse')
  const period=Math.floor((now-330)/140)
  const visiting=spouse&&now>=505&&roll(s,'visit',period)<(Math.max(p.nature.family,spouse.nature.family)+affinity(s,p,spouse)*.22)/130
  const key=period+':'+[p.id,spouse?.id].sort().join('-')
  if(visiting&&!plan.visits[key]&&now-330-period*140<54){
    const first=p.id<spouse.id?p:spouse,second=first===p?spouse:p
    const interest=a=>a.nature.family*2+a.nature.talk
    const lead=p===(roll(s,'lead',key)*(interest(first)+interest(second))<interest(first)?first:second)
    const [a,b]=period%3===1?[[1123,678],[1039,614]]:[[961,701],[877,668]]
    const point=lead?a:b
    if(go(w,h,'hall','tea-'+key,point,'chat',lead?-2.5:.64,'找家人说话')&&lead&&
       within(spouse,b,10)&&!spouse.focus){
      if(smallTalk(s,w,p,spouse)){
        plan.visits[key]=true
        if(witness(w.player.person,p))remember(s,w.player.person.id,p.id,nameOf(p)+'主动找'+nameOf(spouse)+'聊天。')
      }
    }
    return
  }
  const job=s.people[p.id].job
  if(p.nature.skills.tracking&&now<plan.outing||job==='raise'||job==='grow'||job==='pump'){
    const site=job==='grow'?'garden':job==='raise'?'pen':job==='pump'?'well':'gate'
    const at=site==='gate'?[1129,434]:sites[site].at
    if(go(w,h,'yard',site,at,site==='pen'?'tend':'watch',sites[site].face??-.6,site==='gate'?'沿铁栏巡看':'照看'+sites[site].label)&&!plan.breaks[site+p.id]){
      plan.breaks[site+p.id]=true
      sceneFact(s,w,p,'去过'+sites[site].label+'。')
    }
  }else if(p.nature.skills.firearms&&p.profile.equipment?.includes('rifle')){
    const doubleCheck=habit(s,p)==='protect'&&now>=1110&&matters(s,w.player.person,p).resolved!=='share'
    if(doubleCheck)go(w,h,'hall','double-check',[1195,715],'watch',-.5,'又去查了一遍门闩')
    else if(period%2===0)go(w,h,'hall','clean',seat.at,'clean',seat.face,'在炉边擦枪','fireside')
    else go(w,h,'hall','watch',[1195,715],'watch',-.5,'检查门闩')
  }else if(p.nature.skills.cooking){
    if(period%2)go(w,h,'hall','prep',[719,351],'inspect',-1.44,'收拾厨房')
    else go(w,h,'hall','break',[862,704],'rest',-2.24,'歇口气')
  }else if(period%3===1)go(w,h,'hall','fire',hearthMarks.tend.at,'warm',hearthMarks.tend.face,'烤火')
  else if(period%3===2)go(w,h,'hall','lookout',[1264,595],'look',.15,'看窗外')
  else go(w,h,'hall','rest',[735,467],'rest',-1.6,'歇脚')
}

export function advanceLife(s,w,dt){
  const l=s.life,plan=l.plan,home=residents(s,w),hero=w.player.person
  for(const p of home)exertion(s,w,p,dt)
  const team=home.filter(p=>!p.absent&&!p.recovery)
  stepShoal(plan.chores?.spear,dt)
  stepCups(s,w,team)
  stepGarden(s,w)
  if(s.day===1){
    if(team.some(p=>p.task==='stir'&&!p.walking&&within(p,pot,27)))l.simmer=s.minute
    if(l.gate&&s.guest==='waiting'&&!atGate(hero)&&l.rang==null)ring(s,w)
    checkBell(s,w)
    washroom(s,w,team,go,dt)
    for(const p of team)if(p!==hero&&!p.private&&!plan.queue.includes(p.id)&&!plan.indoorQueue?.includes(p.id))tidyCups(s,w,p,go,sink)
  }else{
    const free=[]
    for(const p of team){
      if(p===hero)continue
      p.daily=true
      if(s.minute<plan.wake[p.id]){p.private=true;p.dailyLabel='还在睡';continue}
      if(p.private&&plan.using?.id!==p.id){
        p.private=false
        sceneFact(s,w,p,'起床了。')
      }
      if(!plan.washed.includes(p.id)&&plan.using?.id!==p.id)requestWash(s,p.id)
      if(plan.washed.includes(p.id)&&!plan.queue.includes(p.id)&&plan.using?.id!==p.id)free.push(p)
    }
    washroom(s,w,team,go,dt)
    const available=free.filter(p=>!p.cupId||!tidyCups(s,w,p,go,sink))
    const busy=mealTime(s,w,team,available)||[]
    const idle=available.filter(p=>!busy.includes(p)&&!tidyCups(s,w,p,go,sink))
    for(const p of idle)downtime(s,w,p,idle)
  }
  const conversation=stepTalk(s,w,dt)
  inviteNeighbor(s,w,dt)
  return updateSigns(s,w,dt)||conversation
}

// Run the same routines while time passes on the map. Keep the travelling
// party out of the house and hold back supplies until they return.
export function catchUpLife(s,w,start,trip){
  if(s.day===1||!s.life||s.minute<=start)return
  const until=s.minute
  const crew=(trip?.crew||[]).map(id=>w.people[id].person)
  const food=trip?.amount.food||0
  const plan=s.life.plan
  w.player.stop()
  for(const p of crew){
    endTalk(w,p)
    if(p.focus)w.people[p.id].resume()
    p.absent=true
    if(plan.using?.id===p.id)plan.using=null
    if(plan.indoor?.id===p.id)plan.indoor=null
  }
  s.stock.food-=food
  try{
    s.minute=start
    while(s.minute<until){
      const step=Math.min(.6,until-s.minute)
      s.minute+=step
      advanceLife(s,w,step/1.5)
      w.tick(step/1.5)
    }
  }finally{
    s.minute=until
    s.stock.food+=food
    for(const p of crew){
      p.absent=false
      p.private=false
      remember(s,p.id,p.id,'我从外面回来了。','self')
    }
  }
}
