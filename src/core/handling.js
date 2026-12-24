import {stops,level,facing,feet} from './room.js'
import {settled,smooth} from './gait.js'
import {rack,takeGear,needsProtection} from './hot-dishes.js'
import {climate,cooling,steamLevel} from './temperature.js'

// The item belongs to exactly one person at a time. Opening an inventory,
// redirecting a walk or cancelling a transfer never commits the transaction.
export function handling(world,signal=()=>{},estate=()=>null){
  const {player,people}=world
  const hero=player.person
  const box={lid:0,taken:false,phase:0}
  const soup={owner:null,delivered:false,blend:0}
  let pass=null,drink=0,search=false
  // The visitor's single bowl has its own clock, separate from family meals.
  const minutes=()=>{
    const s=estate()
    return s?1440*(s.day-1)+s.minute:hero.elapsed*1.5
  }
  function broth(){
    const s=estate()??{day:1,minute:1247}
    const start=s.life?.broth??soup.began
    if(start==null)return 0
    return cooling(s,82,s.minute-Math.min(240,Math.max(0,minutes()-start)),s.minute,20)
  }
  function releaseCloth(p){
    if(!p.serving)p.heatGear=null
  }
  function free(h){
    const p=h.person
    p.reserved=false
    p.transfer=null
    p.holding=false
    releaseCloth(p)
    if(!p.focus)h.resume()
  }
  function served(){
    pass=null;hero.transfer=null;hero.holding=false
    releaseCloth(hero)
    hero.task='idle'
    soup.delivered=true;drink=4.5
    people.gu.person.transfer=null
    people.gu.person.task='drink'
    signal('served')
  }
  function cancel(){
    if(pass&&soup.owner==='gu')served()
    if(pass){
      free(pass.partner)
      hero.transfer=null
      hero.holding=soup.owner==='zhou'
      if(!hero.holding){soup.owner=null;releaseCloth(hero)}
      soup.blend=0
      pass=null
      player.stop()
    }
    if(search){
      search=false;box.phase=0
      player.stop()
    }
  }
  // Settle a completed hand-off before skipping time. An unserved bowl
  // goes back to the kitchen, without spending a second portion.
  function putAway(){
    cancel()
    if(drink>0){
      drink=0;people.gu.person.sip=0
      free(people.gu)
    }
    soup.owner=null;soup.blend=0
    hero.holding=false;hero.transfer=null
    releaseCloth(hero)
  }
  function openBox(){
    cancel()
    if(hero.holding)return
    search=true
    player.go(stops.store,()=>{
      hero.target=facing.store
      if(box.taken){search=false;signal('empty');return}
      player.perform('rummage',3.15,()=>{
        search=false;box.phase=0
        signal('stored')
      })
    })
  }
  function reserve(h){
    const p=h.person
    p.reserved=true
    p.reaction?.cancel('transfer')
    p.reaction=null;p.reactionLabel='';p.focus=null
    h.stop()
  }
  function exchange(partner,pickup){
    const other=partner.person
    reserve(partner)
    pass={partner,pickup,t:0}
    const stance=pickup?[695,346]:other.memory.state.admitted?
      level.nearest([other.x-105,other.y+19]):stops.visitor
    const orient=()=>{
      const theta=Math.atan2((feet(other)-feet(hero))*2.18,other.x-hero.x)
      hero.target=theta
      other.target=theta+Math.PI
    }
    if(pickup){
      pass.preparing=true
      partner.go(rack,()=>{other.target=-1.65})
    }
    player.go(stance,()=>{if(!other.walking)orient()},!pickup)
  }
  function deliver(){
    if(soup.delivered||pass||hero.serving||people.gu.person.serving||people.mom.person.serving||
       hero.cupId||hero.cupMotion||people.mom.person.cupId||people.mom.person.cupMotion)return
    if(soup.began==null){
      const state=estate()?.life
      soup.began=state?.broth??minutes()
      if(state)state.broth=soup.began
    }
    exchange(soup.owner==='zhou'?people.gu:people.mom,soup.owner!=='zhou')
  }
  function updateHandoff(dt){
    const {partner,pickup}=pass
    const other=partner.person
    if(pass.preparing){
      if(hero.walking||other.walking)return
      hero.target=-1.52;other.target=-1.65
      if(!settled(hero)||!settled(other))return
      other.task=hero.task='inspect'
      pass.wait=(pass.wait||0)+dt
      if(pass.wait<.72)return
      const temp=broth()
      if(!takeGear(world,other,temp)||!takeGear(world,hero,temp))return
      pass.preparing=false
      hero.task='idle'
      other.task='serve'
      other.holding=true
      soup.temperature=temp
      soup.owner=other.id
      return
    }
    if(hero.walking||other.walking)return
    const theta=Math.atan2((feet(other)-feet(hero))*2.18,other.x-hero.x)
    hero.target=theta;other.target=theta+Math.PI
    if(!settled(hero)||!settled(other))return
    pass.t+=dt
    const f=pass.t/(pickup?1.65:1.85)
    const giver=pickup?other:hero,recipient=pickup?hero:other
    const donor=smooth(0,.49,f)*(1-smooth(.67,1,f))
    const reach=smooth(.09,.48,f)*(1-smooth(.61,1,f))
    giver.transfer={weight:1-smooth(.65,.97,f),extend:donor}
    recipient.transfer={weight:smooth(.05,.38,f),extend:reach}
    giver.task='offer';recipient.task='receive'
    soup.blend=smooth(.42,.65,f)
    if(f>=.55&&soup.owner!==recipient.id){
      if(!pickup&&needsProtection(broth())&&!takeGear(world,recipient,broth(),true))return
      giver.holding=false;recipient.holding=true
      soup.owner=recipient.id
      signal('clink')
    }
    if(f<1)return
    pass=null;hero.transfer=null;other.transfer=null;soup.blend=0
    if(pickup){
      free(partner)
      exchange(people.gu,false)
    }else served()
  }
  function tick(dt){
    if(soup.owner){
      soup.temperature=broth()
      soup.steam=steamLevel(soup.temperature,climate(estate()??{day:1,minute:1247}))
    }
    if(search&&hero.active?.started){
      const t=hero.phase/hero.active.duration
      box.phase=t
      if(box.lid===0&&t>.21)signal('hinge')
      box.lid=Math.max(box.lid,smooth(.21,.44,t))
      if(t>=.79&&!box.taken){box.taken=true;signal('supply')}
    }
    if(pass)updateHandoff(dt)
    if(drink>0){
      drink-=dt
      people.gu.person.sip=smooth(4.4,3.75,drink)*(1-smooth(1.8,.7,drink))
      if(drink<=0){
        soup.owner=null
        free(people.gu)
      }
    }
  }
  return {tick,openBox,cancel,putAway,deliver,box,soup,get pass(){return pass}}
}
