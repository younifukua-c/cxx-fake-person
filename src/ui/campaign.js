import {dawn,depart,advance,discover,record,decision} from '../core/estate.js'
import {onEstate} from '../core/property-space.js'
import {build,feed,assign,members,transact,price,pursuits,places,plots,jobs,lossEnding} from '../core/provisions.js'
import {prepare,hazards} from '../core/weather.js'
import {practice} from '../core/fieldwork.js'
import {workPage,cursorPosition} from './fieldwork.js'
import {travel,tripIssue} from '../core/expeditions.js'
import {question,inspectSite,compareBoots} from '../core/inquiry.js'
import {syncPeople} from '../core/checkpoint.js'
import {perception} from '../core/senses.js'
import {advanceLife,newMorning,catchUpLife} from '../core/daily-life.js'
import {sleepClock,sleepToNight} from '../core/bedtime-skip.js'
import {samePlace} from '../core/grounds.js'
import {lightLevel} from '../render/sight.js'
import {fx,nightSound,setAmbience} from '../ambience.js'
import {isSetting,changeSetting} from './display-settings.js'
import {msg} from '../languages.js'
import {campaignPage,dock,hotkeys} from './campaign-pages.js'
import {art,toast,pick,who,m} from './paper.js'
import {hear} from './reports.js'
import {toggleBook,reading} from './archive.js'
import {saveSlot,remember} from './library.js'

const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const el=id=>document.getElementById(id)
export function campaign(s,world,saveData,hooks,muted){
  const folio=el('folio')
  const plan={region:null,task:null,mode:'assist',crew:[world.player.person.id]}
  const ui={page:'',id:world.player.person.id,playerId:world.player.person.id,plan,current:null,report:null}
  const attempts=new Map()
  let saving=0,refresh=0,busy=false
  document.body.dataset.run='true'
  el('tools').insertAdjacentHTML('afterbegin',pick('book','','book','archiveKey'))
  el('tools').querySelector('.archiveKey').title=m('archiveKey','收藏册 · B')
  el('time').insertAdjacentHTML('afterend','<div id="phaseLabel"></div>')
  el('time').firstChild.textContent='◷ '
  el('dock').hidden=el('vitals').hidden=false

  function save(slot='auto'){
    const done=remember(s)&&saveSlot(slot,saveData())
    if(!done)toast(m('saveError','保存失败，请检查浏览器是否允许本地存储'))
    saving=10
    return done
  }
  function sync(){
    syncPeople(s,world)
    dock(s)
    refresh=1
  }
  function close(){
    ui.page=''
    delete folio.dataset.page
    folio.hidden=true
    folio.innerHTML=''
    sync()
  }
  function show(page=ui.page,id){
    if(s.ending)page='end'
    if((page==='jobs'||page==='night')&&!id&&page!==ui.page)return
    if(page==='jobs'&&id&&!members(s).includes(id))return
    if(page==='jobs'&&id)ui.id=id
    if(!members(s).includes(ui.id))ui.id='zhou'
    if(page==='map')plan.crew=plan.crew.filter(id=>members(s).includes(id)&&s.people[id].job!=='isolate')
    if(page==='trade'&&s.trader?.id===0)discover(s,'merchant')
    ui.page=page
    if(folio.hidden)el('toast').hidden=true
    folio.hidden=false
    folio.classList.remove('black','vigil')
    const same=folio.dataset.page===page
    folio.dataset.page=page
    const scrolled=same?[...folio.querySelectorAll('.content,.pageSplit>div,.feature>div,.routePanel')].map(node=>node.scrollTop):[]
    folio.classList.toggle('refresh',same)
    folio.innerHTML=campaignPage(s,ui,muted)
    if(same)folio.querySelectorAll('.content,.pageSplit>div,.feature>div,.routePanel').forEach((node,i)=>node.scrollTop=scrolled[i]||0)
    if(page==='trade')remember(s)
  }
  function changed(message){
    sync();save()
    if(ui.page)show()
    if(message)toast(message)
  }
  function finish(){
    if(!s.ending)return
    discover(s,s.ending)
    save();show('end')
  }
  function step(dt){
    advance(s,world.player.person.bed?dt*sleepClock(s):s.day>1||world.player.person.exchange&&s.guest!=='waiting'?dt*1.5:dt/18)
    // Only live cues created during this tick. Saves and time skips contain history.
    const cues=s.life.cues,last=cues.at(-1)
    const reply=advanceLife(s,world,dt)
    if(last!==cues.at(-1))for(const cue of cues.slice(cues.lastIndexOf(last)+1)){
      const hero=world.player.person
      if(cue.type==='flush'&&cue.source===hero.id)save()
    }
    if(reply){toast(reply);save()}
    const dark=lightLevel(s)
    const observer=world.player.person
    for(const p of world.all){
      if(p.private&&!p.bed||p.absent){p.visibility=0;continue}
      const [x,y]=onEstate(p.zone,p.x,p.y),[u,v]=onEstate(observer.zone,observer.x,observer.y)
      const d=Math.hypot(x-u,y-v)
      const open=samePlace(observer,p)||p.zone==='outside'&&observer.zone==='yard'
      const light=perception(observer,{x:observer.x+x-u,y:observer.y+y-v},true)
      // Distant silhouettes do not unlock facts, conversation or names.
      p.visibility=open?Math.max(light,(1-dark)*.42,d<430?.46:0):
        p.zone==='outside'&&s.life.gate ? .4 : Math.max(.19,Math.min(.40,light))
    }
    if(!s.people.zhou.alive){s.ending=lossEnding(s.people.zhou);finish();return}
    refresh-=dt;saving-=dt
    if(refresh<=0)sync()
    if(saving<=0)save()
  }
  async function night(){
    if(busy||s.ending)return
    hooks.pack()
    busy=true
    const asleep=s.people.zhou.job==='rest'
    attempts.clear()
    const c=dawn(s)
    syncPeople(s,world)
    newMorning(s,world)
    ui.current=c
    if(s.ending)discover(s,s.ending)
    hooks.morning()
    sync();save()
    el('toast').hidden=true
    folio.classList.add('black')
    folio.classList.toggle('vigil',!asleep)
    folio.innerHTML=asleep?'':'<div class="whisper">'+m('awake','你还醒着。灯芯在风里跳动。')+'</div>'
    setAmbience('sleep')
    await wait(920)
    for(const e of c.heard){
      nightSound(e.type,e.gain)
      folio.innerHTML='<div class="whisper">'+hear(e)+(e.type==='help'?m('help','　「救命！」'):'')+'</div>'
      await wait(1440)
    }
    await wait(1460)
    busy=false
    setAmbience('room')
    if(s.ending)finish()
    else show('morning')
  }
  async function gather(choice){
    const {region,task,crew,mode}=plan
    hooks.pack()
    const start=s.minute
    const result=travel(s,region,task,crew,mode,choice,ui.page==='work'?ui.work:null)
    if(!result)return
    busy=true
    catchUpLife(s,world,start,result)
    ui.report=result
    discover(s,'trail')
    if(crew.length>1)discover(s,'partner')
    if(task==='hunt'&&crew.some(id=>s.people[id].armed))discover(s,'firearms')
    record(s,{kind:'trip',region,task,amount:result.amount})
    if(!s.people.zhou.alive)s.ending=lossEnding(s.people.zhou)
    save()
    folio.innerHTML='<div class="working">'+art(places[region].image)+'<strong>'+m('busy.'+task,pursuits[task].verb+'中…')+'</strong><i></i></div>'
    if(task==='hunt'){if(ui.page!=='work'||!ui.work.reward())nightSound('gun',.35)}
    else {fx(task==='chop'?'knock':'page');setTimeout(()=>fx(task==='chop'?'knock':'page'),480)}
    await wait(1380)
    busy=false
    hooks.returned();sync()
    if(s.ending)finish()
    else show('return')
  }
  async function returnToTitle(restart=false){
    // Return only after the last frame has reached the player's camera card.
    await hooks.finishCapture?.()
    const next=new URL('/',location.origin)
    const current=new URLSearchParams(location.search)
    for(const name of ['style','figures','lang','stats','resolution'])if(current.has(name))next.searchParams.set(name,current.get(name))
    if(restart)next.searchParams.set('new','1')
    location.assign(next)
  }
  async function handle(command){
    if(!command||busy||reading())return
    const [key,k]=command.split(' ')
    if(world.player.person.bed&&key==='page'&&k!=='pause'&&k!=='settings')return
    if(!ui.page&&key==='page'&&(world.player.person.private||world.player.person.serving||s.life.plan.queue.includes(world.player.person.id)||s.life.plan.indoorQueue?.includes(world.player.person.id))){
      toast(msg('yard.finishFirst'))
      return
    }
    if(key==='book'){remember(s);toggleBook();return}
    if(key==='home'){if(save())returnToTitle();return}
    if(s.ending)return
    fx('tick')
    if(key==='close'){if(ui.page==='settings')show('pause');else close();return}
    if(key==='page'){show(k);return}
    if(key==='confirm'){show('confirm');return}
    if(key==='restart'){returnToTitle(true);return}
    if(key==='save'){if(save('manual'))toast(m('saved','进度已写入手动存档'));return}
    if(ui.page==='settings'&&isSetting(key)){
      busy=true
      try{
        muted=await changeSetting(key,muted,true)
        dock(s);show()
        folio.querySelector('[data-cmd="'+key+'"]')?.focus({preventScroll:true})
      }finally{busy=false}
      return
    }
    if(key==='person'&&ui.page==='warehouse'&&members(s).includes(k)){ui.id=k;show();return}
    if(key==='release'&&ui.page==='jobs'&&ui.id===ui.playerId&&s.people[k]?.job==='isolate'&&assign(s,k,'rest')){changed();hooks.roster();return}
    if(key==='install'&&s.stock.clock&&!s.clock){s.stock.clock--;s.clock=true;changed(m('clockWound','座钟已经上弦'));return}
    if((key==='feed'||key==='sell')&&k==='food')hooks.pack()
    if(key==='cup'){close();hooks.showCup();return}
    if(key==='feed'&&!(k==='water'&&ui.id===world.player.person.id)&&feed(s,ui.id,k)){changed(m('given','已为{name}补给').replace('{name}',who(s,ui.id)));return}
    if(key==='ration'){
      const p=s.people[ui.id];p.rations=!p.rations;changed();return
    }
    if(key==='job'&&ui.page==='jobs'){
      if(k==='isolate')hooks.pack()
      if(!assign(s,ui.id,k))return
      changed(who(s,ui.id)+'　·　'+m('job.'+k,jobs[k].name))
      hooks.roster()
      return
    }
    if(key==='watch'&&['bed','hall','store'].includes(k)){s.watch=k;changed();return}
    if(key==='build'&&build(s,k)){
      fx('accept');record(s,{kind:'build',plot:k})
      if(jobs[plots[k].post].skill)discover(s,jobs[plots[k].post].skill)
      changed(m('plot.'+k+'.name',plots[k].name)+m('built','已经建好，记得安排岗位'));return
    }
    if(key==='buy'||key==='sell'){
      const buy=key==='buy'
      if(!transact(s,k,buy))return
      record(s,{kind:'deal',amount:{[k]:buy?1:-1,cash:price(s,k,buy)*(buy?-1:1)}})
      discover(s,'deal');changed(buy?m('stored','已收入仓库'):m('soldItem','商人收下了货物'));return
    }
    if(key==='area'){plan.region=k;show();return}
    if(key==='focus'){plan.task=k;show();return}
    if(key==='mode'){plan.mode=k;show();return}
    if(key==='join'){
      if(plan.crew.includes(k))plan.crew=plan.crew.filter(id=>id!==k)
      else if(plan.crew.length<3)plan.crew.push(k)
      else toast(m('maxTeam','一队最多三人'))
      show();return
    }
    if(key==='venture'){
      if(!tripIssue(s,plan.region,plan.task,plan.crew,plan.mode))show('field')
      return
    }
    if(key==='practice'&&ui.page==='field'){
      const activity=plan.region+':'+plan.task
      const trial=attempts.get(activity)||practice(s,plan)
      if(!trial)return
      attempts.set(activity,trial)
      ui.work=trial
      show('work');return
    }
    if(key==='mark'&&ui.page==='work'){
      const trial=ui.work
      if(!trial.mark(k!==undefined?Number(k):cursorPosition(folio)))return
      if(trial.task==='hunt')nightSound('gun',.32)
      else fx(trial.task==='chop'?'knock':'page')
      folio.querySelector('.content').innerHTML=workPage(plan,trial)
      return
    }
    if(key==='gather'&&['field','work'].includes(ui.page)){gather(k);return}
    if(key==='evening'&&ui.page==='night'&&s.minute<1200){
      const start=s.minute
      hooks.pack();advance(s,1200-start)
      catchUpLife(s,world,start)
      hooks.returned()
      if(!s.people.zhou.alive){s.ending=lossEnding(s.people.zhou);finish();return}
      close();changed(m('nightHint','入夜了，按住 Shift 移动鼠标查看四周'));return
    }
    if(key==='prepare'&&prepare(s)){
      const hazard=s.weather.id
      const amount=Object.fromEntries(Object.entries(hazards[hazard].cost).map(([k,n])=>[k,-n]))
      record(s,{kind:'prepare',hazard,amount});changed(m('prepared','已经做好防备'));return
    }
    if(key==='sleep'&&ui.page==='night'){night();return}
    if(key==='depart'&&ui.page==='night'&&depart(s)){finish();return}
    if(key==='case'){ui.current=s.cases.find(c=>c.day===Number(k));show('case');return}
    if(key==='question'&&ui.current&&question(s,ui.current.day,k)){
      const a=ui.current.accounts[k]
      if(a.asked>=2&&a.place!==a.repeat)discover(s,'deceit')
      changed();return
    }
    if(key==='inspectScene'&&inspectSite(ui.current))changed()
    if(key==='compare'&&compareBoots(s,ui.current,k))changed()
  }
  document.addEventListener('click',e=>{
    const command=e.target.closest('[data-cmd]')?.dataset.cmd
    if(e.target===folio)handle('close')
    else if(command&&!e.composedPath().includes(el('album'))&&!e.composedPath().includes(el('cover')))handle(command)
  })
  document.addEventListener('keydown',e=>{
    if(e.target.closest?.('.bookSearch')&&!ui.page&&!reading())return
    if(e.repeat)return
    if(!reading()&&!busy&&!ui.page&&!hotkeys[e.code]&&e.code!=='KeyB')return
    if(!['Tab','Enter'].includes(e.key))e.preventDefault()
    e.stopImmediatePropagation()
    if(busy){e.preventDefault();return}
    if(reading()){
      if(e.code==='KeyB'||e.code==='Escape')toggleBook()
    }else if(e.code==='KeyB')handle('book')
    else if(e.code==='Escape'||e.code==='Space'&&ui.page==='pause')handle('close')
    else if(hotkeys[e.code]&&document.body.dataset.view==='room')handle('page '+hotkeys[e.code])
  },true)
  window.addEventListener('pagehide',()=>save())
  sync();save()
  function sleepAtBed(){
    if(busy||!sleepToNight(s,world))return
    folio.hidden=false
    night()
  }
  return {show,save,step,changed,sleepAtBed,openCase(c,id){
    ui.current=c
    show('case')
    handle('question '+id)
  },blocked:()=>busy||reading()||!!ui.page,
    resolve(result){
      if(decision(s,result))changed(result==='admit'?m('income','房费已入账　+90'):m('leftGate','门已关上，来客离开了'))
    }}
}
