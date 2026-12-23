import {W,H,clamp} from '../render/lens.js'
import {icon} from '../icons.js'
import {btn,$} from './controls.js'
import {time,toast} from './paper.js'
import {naturePanel} from './nature-panel.js'
import {heatPanel} from './heat-panel.js'
import {msg} from '../languages.js'
import {liveChanges} from './relationship-panel.js'
import {atGate,gate,door,sites,enterZone,samePlace} from '../core/grounds.js'
import {hurry,requestWash,deodorize,tablePlace,tableSeat,takeMeal} from '../core/daily-life.js'
import {seats} from '../core/furniture.js'
import {audible,remember,chat,agree,agreement,demonstrate,signs} from '../core/recollections.js'
import {runCost} from '../core/nature.js'
import {smallTalk,endTalk,overhear,invitation} from '../core/small-talk.js'
import {feet} from '../core/room.js'
import {height} from '../core/gait.js'

const siteIcons={home:'back',shed:'drop',garden:'leaf',barn:'crate',pen:'feather',gate:'key'}
const position=(el,frame,x,y)=>{
  el.style.left=clamp(100*(x*frame.scale+frame.x)/W,9,91)+'%'
  el.style.top=clamp(100*(y*frame.scale+frame.y)/H,15,82)+'%'
}
const partOfDay=n=>n<450?'清早':n<660?'上午':n<820?'中午':n<1060?'下午':'晚上'
const escapeText=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')

export function lifeUI(s,w,hooks){
  const hero=w.player.person,player=w.player,visitor=w.people.gu.person
  const root=$('#lifeHud'),tools=$('#lifeTools'),sounds=$('#sounds'),places=$('#places')
  const sheet=$('#naturePanel'),panel=naturePanel(sheet,s,w,hooks.save)
  const heat=heatPanel(s,w,hooks.save,hooks.soup)
  const l=s.life
  const bubble=new Map()
  const invite=document.createElement('button')
  invite.className='murmur invite'
  invite.dataset.do='life-invite'
  invite.hidden=true
  root.append(invite)
  const meal=()=>l.plan.meals.find(m=>m.ready&&!m.ate.includes(hero.id)&&s.minute<m.ready+52)
  const gatePending=()=>l.gate&&s.guest==='waiting'
  const addressed=()=>gatePending()&&!atGate(hero)
  const free=()=>!hero.serving&&!hero.private&&!l.plan.queue.includes(hero.id)
  const button=(key,text,shape)=>btn('life-'+key,icon(shape)+text)
  let previous='',cueKey='',delay
  root.hidden=false

  function move(point,done,running=false){
    endTalk(w,hero)
    hooks.clear()
    player.go(point,done)
    if(running&&!hurry(s,hero))toast('精力不足，改为步行')
  }
  function cross(dest,after,running=false){
    if(hero.zone===dest){after?.();return}
    move(door[hero.zone],()=>{
      if(!enterZone(w,player,dest))return toast('门边有人，稍等一下。')
      hooks.cut()
      after?.()
    },running)
  }
  function approachGate(run=false){
    if(!gatePending())return
    if(!free())return toast('先结束洗漱或离开队伍')
    const enough=run&&s.people[hero.id].energy>=runCost(hero)
    if(run&&!enough)toast('精力不足，改为步行')
    const inside=hero.zone==='hall'
    cross('yard',()=>{
      move(gate,()=>{
        hero.running=false
        player.face(visitor)
        hooks.arrive()
      },enough&&!inside)
      // A single sprint crosses two floor plans and is paid for once.
      if(inside&&enough)hero.running=true
    },enough)
  }
  function respond(){
    if(!addressed()||!free()||l.answered||!sounds.querySelector('[data-cue=bell]'))return
    hooks.note('铁门外 · 有人摇铃','「有人吗？雨太大了，能让我避一晚吗？」',
      btn('life-answer','听见了，稍等。')+btn('life-gate','走去铁门')+btn('life-run','跑去铁门　−'+runCost(hero)+' 精力'))
  }
  sounds.addEventListener('click',e=>{
    const event=e.target.closest('[data-cue]')?.dataset.cue
    if(event==='bell'){
      clearTimeout(delay)
      if(e.detail>1)approachGate(true)
      else delay=setTimeout(respond,290)
    }else if(event==='meal')joinMeal()
    else if(event==='flush'&&l.plan.queue[0]===hero.id)deodorize(s,hero.id)
  })
  function joinMeal(){
    const m=meal()
    if(!m||!free())return
    cross('hall',()=>move(tablePlace(s,hero),()=>{
      const chair=tableSeat(s,hero)
      hero.target=seats[chair].face
      if(takeMeal(s,w,hero,m)){
        player.perform('eat',14,null,chair)
        toast(m.dish+'　·　饱食 +14')
        hooks.save()
      }else toast('已用过这一餐，或没有可分配的口粮')
    }))
  }
  function interactSite(key){
    if(key==='gate'&&gatePending()){approachGate();return}
    if(key==='home'){cross('hall');return}
    if(key==='shed'){
      if(gatePending())return toast('今晚先处理铁门外的动静。')
      hooks.clear()
      player.stop()
      requestWash(s,hero.id)
      return
    }
    move(sites[key].at,()=>{
      const info={
        barn:'谷棚里堆着干草和工具。可以在这里清点仓库。',
        garden:s.land.includes('garden')?'菜地已经扩好，安排人浇地才能收获。':'屋边只有一小畦菜。可以扩建菜地。',
        pen:s.land.includes('coop')?'鸡、鸭和牛都在栏里。今天谁负责喂养？':'旧围栏还能挡雨，扩建后可以安排养殖。',
        gate:'铁门闩好了。门外的路通往林场。'
      }
      const page=key==='barn'?'warehouse':key==='gate'?'map':s.land.includes(key==='garden'?'garden':'coop')?'jobs':'plots'
      hooks.note(sites[key].label,info[key],btn('life-open-'+page,{warehouse:'清点仓库',map:'查看地图',jobs:'安排岗位',plots:'扩建'}[page]))
    })
  }
  function social(key,target){
    if(!target||target.absent||target.private||!samePlace(hero,target))return
    const record=agreement(s,hero,target)
    if(key==='idle'){
      if(!smallTalk(s,w,hero,target))return toast('等两个人都停下来，靠近一些再聊。')
      hooks.clear()
      return
    }
    if(key==='news'){
      const rows=(l.memories[target.id]||[]).filter(a=>a.kind==='self'&&a.day===s.day)
      const text=rows[0]?.text||'今天没什么可说的。'
      chat(s,hero,target,'今天在忙什么？')
      chat(s,target,hero,text,true)
      hooks.speak(target,text)
      return
    }
    if(key==='people'){
      const ids=w.all.filter(p=>p!==target&&!p.absent&&s.people[p.id].home)
      hooks.note('问问'+target.name,'想打听谁？',ids.map(p=>btn('life-about-'+p.id,p===hero?'我们俩':p.name)).join('')+
        btn('life-about-heard','还听到过什么？'))
      return
    }
    if(key.startsWith('about-')){
      const id=key.slice(6)
      const rows=(l.memories[target.id]||[]).filter(a=>id==='heard'?a.kind==='heard':a.about===id)
      const lines=rows.slice(0,target.nature.talk<40?4:8).map(a=>'第 '+a.day+' 天 · '+(s.clock?time(a.minute):partOfDay(a.minute))+'　'+escapeText(a.text))
      hooks.note(target.name+' · 回忆',lines.join('<br><br>')||'没留意，不能瞎说。',btn('life-people','再问一个人'))
      return
    }
    if(key==='pledge'){
      const proposer=target.nature.caution>=65?'「稳妥些。咱们先约个见面动作。」':'「行，你来定吧。」'
      hooks.note('谁来做？',proposer,btn('life-by-'+target.id,target.name+'做给我看')+btn('life-by-'+hero.id,'我做给对方看'))
      return
    }
    if(key.startsWith('by-')){
      const id=key.slice(3)
      hooks.note('约定动作','只在当面看清后记录核对结果。',Object.entries(signs).map(([k,v])=>btn('life-promise-'+id+'-'+k,v)).join(''))
      return
    }
    if(key.startsWith('promise-')){
      const [,id,k]=key.split('-')
      if(!agree(s,hero,target,w.people[id].person,k))return toast('需要在身边交谈，至少一方掌握约定核验')
      hooks.save()
      hooks.note('已经说好',w.people[id].person.name+' · '+signs[k],btn('life-test','当面试一次'))
      return
    }
    if(key==='test'&&record){
      if(record.performer===hero.id){
        hooks.note('做给对方看','对方会看你的动作。',Object.entries(signs).map(([k,v])=>btn('life-signal-'+k,v)).join(''))
        return
      }
      key='signal-'+record.sign
    }
    if(key.startsWith('signal-')&&record){
      hooks.clear()
      w.people[target.id].attend(hero,5);player.face(target)
      if(!demonstrate(s,w,w.people[record.performer].person,w.people[record.witness].person,key.slice(7)))toast('等双方站稳后，重新约定或核对')
    }
  }

  function command(key,target){
    if(heat.command(key))return
    if(key==='nature'){panel.toggle();return}
    if(key==='cancel'){l.plan.queue=l.plan.queue.filter(id=>id!==hero.id);player.stop();return}
    if(key==='spray'){deodorize(s,hero.id);return}
    if(!free())return
    if(key==='invite'){
      const npc=invitation(s,w)
      if(npc&&smallTalk(s,w,npc,hero)){
        hooks.clear()
        hooks.select(npc.id)
      }
      return
    }
    if(key==='answer'&&addressed()&&!l.answered&&sounds.querySelector('[data-cue=bell]')){
      l.answered=true
      hooks.note('铁门外','你应了一声。门外的人停下了摇铃，等你过去。',btn('life-gate','去铁门'))
      remember(s,hero.id,null,'我应了铁门外的铃声。','self')
      return
    }
    if(key==='eat'){joinMeal();return}
    if(key==='run'){approachGate(true);return}
    if(key==='yard'){cross('yard');return}
    if(Object.hasOwn(sites,key)){interactSite(key);return}
    if(key.startsWith('open-')){hooks.clear();hooks.open(key.slice(5));return}
    social(key,target)
  }

  function update(frame,t){
    heat.update()
    const outside=hero.zone==='yard'
    document.body.dataset.zone=hero.zone
    const m=meal()
    const key=[hero.zone,free(),hero.serving,hero.private,!!m,l.plan.airUntil>s.minute,atGate(hero),gatePending(),l.answered].join()
    if(key!==previous){
      previous=key
      tools.innerHTML=button('nature','人物 <kbd>P</kbd>','adjust')+
        (free()?button(outside?'home':'yard',outside?'回大厅':'去院子',outside?'back':'walk')+
          (l.answered&&addressed()&&!outside?button('gate','去铁门','key'):'')+
          (m?button('eat',msg('heat.eat'),'rice'):''):
          hero.serving?'<span>'+msg('heat.'+({pot:'lift',table:'carry'}[hero.serving]||hero.serving))+'</span>':
          hero.private?'<span>洗漱中…</span>':button('cancel','离开队伍','back')+
          (l.plan.airUntil>s.minute?button('spray','喷除臭剂','drop'):''))
      places.innerHTML=outside&&free()?Object.entries(sites).map(([id,v])=>
        '<button data-site="'+id+'" data-do="life-'+id+'">'+icon(siteIcons[id])+v.label+'</button>').join(''):''
    }
    for(const el of places.children){
      const [x,y]=sites[el.dataset.site].at
      const u=x*frame.scale+frame.x,v=y*frame.scale+frame.y
      el.hidden=u<0||u>W||v<80||v>H||el.dataset.site==='gate'&&atGate(hero)&&gatePending()
      position(el,frame,x+(el.dataset.site==='pen'?130:0),el.dataset.site==='pen'?y-115:y+27)
    }
    const latest=l.cues.findLast(c=>c.type!=='bell'&&(!c.heard||c.heard.includes(hero.id))&&
      s.minute-c.at<(s.day===1?.32:9)&&audible(hero,c)>.025)
    const cues=latest?[latest]:[]
    const bell=l.cues.findLast(c=>c.type==='bell')
    if(bell&&addressed()&&!l.answered&&audible(hero,bell)>.025)cues.unshift(bell)
    const next=cues.map(c=>c.type+c.at).join('/')
    if(next!==cueKey){
      cueKey=next
      sounds.innerHTML=cues.map(c=>'<button data-cue="'+c.type+'" '+(c.type==='bell'?'title="单击回应，双击跑过去"':'')+'><i></i>'+
        escapeText(c.text)+(c.type==='bell'?'<small>单击回应　双击跑去</small>':'')+'</button>').join('')
    }
    Array.from(sounds.children).forEach((el,i)=>{
      const c=cues[i]
      const [x,y]=c.zone===hero.zone?[c.x,c.y]:door[hero.zone]
      position(el,frame,x-64,y-143-i*84)
      el.style.setProperty('--gain',Math.max(.52,Math.sqrt(audible(hero,c))))
    })
    const npc=invitation(s,w)
    invite.hidden=!npc||npc.visibility<.42
    if(!invite.hidden){
      const words=npc.name+'想和你聊聊'
      if(invite.textContent!==words)invite.textContent=words
      position(invite,frame,npc.x,feet(npc)-height(npc)-34)
    }
    for(const p of w.all){
      const talk=p.exchange
      const speaking=talk&&(talk.phase===1?talk.b:talk.a)===p
      let el=bubble.get(p)
      if(!speaking||hero.zone!==p.zone||hero!==p&&hero.exchange!==talk&&p.visibility<.42){
        if(el)el.hidden=true
        continue
      }
      if(!el){
        el=document.createElement('span')
        el.className='murmur'
        root.append(el)
        bubble.set(p,el)
      }
      el.hidden=false
      const clear=talk.phase>=0&&(hero.exchange===talk||overhear(hero,p))
      const words=clear?talk.lines[talk.phase]:'•••'
      if(el.textContent!==words)el.textContent=words
      el.classList.toggle('muted',!clear)
      position(el,frame,p.x,feet(p)-height(p)-25)
    }
    panel.update(frame,t)
  }
  return {update,command,panel,free,gatePending,addressed,joinMeal,respond,showChanges:liveChanges($('#changeFeed'),s,w)}
}
