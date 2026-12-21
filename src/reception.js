import {nextTopics, permitted, prompts, response} from './conversation.js'
import {voices} from './story.js'
import {icon} from './icons.js'
import {createPorch} from './porch.js'
import {fx,speak} from './sound.js'

const $=s=>document.querySelector(s)
const control=(id,content,css='')=>`<button class="${css}" data-act="desk-${id}">${content}</button>`
const labels={head:'看向眼睛',mouth:'留意嘴角',hair:'查看头发',neck:'观察颈侧',coat:'检查衣领',sleeve:'摸一摸衣袖',hand:'检查手指',leg:'检查裤脚',pocket:'摸索外套口袋',boot:'查看鞋底',bandage:'查看上臂',shirt:'检查毛衣',bag:'检查背包',book:'请旅客出示证件并签字',card:'核对证件',price:'介绍收费标准',table:'查看桌面'}
const objectZones=new Set(['table','book','card','price'])
const discoveries={
  lin:{pocket:'一截浸湿的纱布，包着两支没有拆封的针剂。',bag:'背包缝着褪色的十字。袋口系了一道纱布。',boot:'靴缝嵌着尖细的白石子，鞋底还沾着灰浆。',bandage:'绷带外侧渗出一线血迹，纤维上挂着细小的铁锈。',hand:'拇指和食指有细小的裂口。她把手往袖子里缩了缩。'},
  gu:{pocket:'口袋里有部碎了屏的手机。按下侧键，没有任何反应。',bag:'黄铜章上刻着一片松林。背带断过，结打在左侧。',boot:'鞋码比脚大了一截。后跟里塞着一团发硬的旧报纸。',bandage:'袖口残留着一块凝固的褐色污渍。',hand:'指腹的老茧像一层干胶。你碰到他的手，他才低头看了一眼。'},
  lu:{pocket:'耳机线和一小截黄色绝缘胶带。',bag:'天线顶端有一道裂纹，根部用黄胶带缠过。',boot:'白色碎石子被鞋底的水冲落。',bandage:'袖口绕着一圈防水胶带。',hand:'指纹沟里还嵌着黑色机油，闻起来像焊锡。'}
}
const clock=s=>String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')

export function reception({award,notify,decide,voice,phone,weapon,active}){
  let guest,chat,scene,casting=false,cinema=0,cinemaEnd,closeAt=0,leaveAt=0
  let state='',repeatAt=0,queued=null,turn=0,started=false,far=false
  let tipStart=0,tipKey=''
  const remaining=()=>Math.max(0,Math.ceil(240-chat.age))
  function hover(hit,pointer){
    const hint=$('#nearby')
    if(!hint)return
    if(!hit || cinema>0 || !active()){
      hint.hidden=true;tipKey='';return
    }
    if(tipKey!==hit.zone){tipKey=hit.zone;tipStart=performance.now()}
    if(performance.now()-tipStart>2200){hint.hidden=true;return}
    hint.hidden=false
    hint.style.left=clamp(pointer.x+16,12,innerWidth-265)+'px'
    hint.style.top=Math.min(innerHeight-105,pointer.y+20)+'px'
    hint.innerHTML=`<strong>${hit.metres>2.6?'走近一点':labels[hit.zone]}</strong>`+
      (objectZones.has(hit.zone)?'':`<small>右键　${chat.still?'可以动了':'先别动，我得核对身份'}</small>`)
  }
  const clamp=(n,l,h)=>Math.max(l,Math.min(h,n))
  const available=t=>permitted(guest.id,t,chat)===t
  function lead(t){return control('ask-'+t,prompts[t],chat.asked.has(t)?'asked':'')}
  function renderTalk(){
    const list=$('#questions')
    list.innerHTML=''
    const next=nextTopics(guest.id,chat)
    const topics=[...new Set([...next,...chat.discovered])].filter(t=>available(t)&&prompts[t]&&!['agree','deny','undress'].includes(t))
    const show=state==='answer'
    const common=['work','road','family','room','sick']
    $('#thread').innerHTML=next.slice(0,3).map(lead).join('')
    list.hidden=!state
    list.className=state==='talk'?'radial':''
    if(!state)return
    if(state==='talk'){
      list.innerHTML=[
        control('smalltalk','寒暄　…'),control('leads','追问　…'),control('answer','答复入住'),
        lead(chat.still?'release':'stand'),lead(chat.off?'dress':'undress'),control('history','回想对话'),
      ].join('')+control('hide',icon('close'),'dismiss')
      return
    }
    const group=(title,keys)=>keys.length?`<div class="qt">${title}</div>${keys.map(lead).join('')}`:''
    const decisions=`<div class="respond">${lead('agree')}${lead('deny')}</div>`
    list.innerHTML=`<div class="qhead">${chat.known?guest.name:'陌生旅客'} ${control('hide',icon('close'))}</div>`+
      (show?`<p>${chat.signed?'证件已核对':'还没有签字'}　·　${guest.nights} 晚　${guest.rate*guest.nights} 元</p>`+decisions:
        state==='history'?chat.history.map(s=>'<p>'+s+'</p>').reverse().join(''):
        state==='smalltalk'?group('随口聊聊',common):
        group('从刚才的事追问',topics.slice(0,10))||'<p>暂时没什么可追问的。</p>')+
        control('talk','‹　换个话题','answerLink')
  }
  function present(key,question){
    voice(key)
    $('#you').textContent=question?'我　「'+question+'」':''
    $('#reply').textContent=voices[key][1]
    chat.history.push((question?'我　'+question+'<br>':'')+'旅客　'+voices[key][1])
    $('#who').textContent=chat.known?guest.name:'旅客'
    $('#reply').animate([{opacity:0,transform:'translateY(4px)'},{opacity:1,transform:'none'}],320)
    speak(key)
  }
  function ask(topic,spontaneous=false){
    if(leaveAt||cinema)return
    if(!available(topic))return
    if(topic==='agree'||topic==='deny'){
      if(topic==='agree'&&!chat.signed){
        chat.approving=true
        state=''
        ask('sign')
        return
      }
      return decide(topic==='agree')
    }
    if(topic==='dress'||topic==='release'){
      if(topic==='dress'){chat.off=false;scene?.coat(false)}
      else{chat.still=false;scene?.hold(false)}
      state='';renderTalk();notify(prompts[topic]);return
    }
    const g=guest
    const id=g.id
    const repeat=chat.asked.has(topic)
    const question=topic==='price'?`${['标准间','谷仓房','阁楼床位'][['lin','gu','lu'].indexOf(id)]}每晚 ${g.rate} 元，${g.nights} 晚共 ${g.rate*g.nights} 元。`:prompts[topic]
    if(!spontaneous){
      state=''
      $('#found').hidden=true
      started=true
      const procedural=['price','sign','stand','undress'].includes(topic)
      chat.annoyance+=repeat?2.6:procedural?.12:chat.discovered.has(topic)?.4:.95
      if(chat.age-repeatAt<1.1 && turn>0 && !procedural)chat.annoyance+=.5
      repeatAt=chat.age;turn++
      if(chat.annoyance>=17)return leave()
      if(repeat && chat.annoyance>=6 && !procedural)topic='annoyed'
      if(chat.annoyance>12 && !repeat && !chat.discovered.has(topic) && !procedural)topic='annoyed'
    }
    if(topic==='stand') {chat.still=true;scene?.hold(true)}
    if(topic==='undress'){
      chat.off=true;chat.still=true;scene?.hold(true)
      fx('page')
      scene?.coat(true)
      state=''
    }
    if(['sign','work'].includes(topic))chat.known=true
    if(topic==='sign'){
      state=''
      scene?.register(true)
      chat.signed=true
      fx('page')
      if(id==='lin')award('lin3')
      film(id==='lin'?'lin-action':'id',id==='lin'?3.2:2.7,()=>{
        certificate()
        if(chat.approving){state='answer';chat.approving=false;renderTalk()}
      })
    }
    if(topic==='contact'){
      chat.clues.add('black')
      award('gu3')
      state=''
      scene?.phone(5.8)
      film('gu-action',6.4,undefined,850)
    }
    if(topic==='radio'&&id==='lu'){
      state=''
      award('lu3')
      film('lu-action',8,()=>{})
      queued={at:chat.age+4.5,key:'lu-action'}
    }
    if(['bridge','road','water'].includes(topic))award(id+4)
    const ans=response(id,topic,chat.asked)
    chat.leads=ans.leads
    for(const t of ans.leads)if(!['agree','sign','undress'].includes(t))chat.discovered.add(t)
    if(!spontaneous)chat.discovered.delete(topic)
    present(ans.key,spontaneous?'':question)
    renderTalk()
  }
  function certificate(){
    const g=guest
    evidence('临时通行证　·　A0'+(1+['lin','gu','lu'].indexOf(g.id)),
      g.name+'　'+g.age+' 岁　'+g.job+'<br>'+g.from+'　·　'+g.nights+' 晚<br>签字日期　2050.10.'+(g.id==='gu'?'05':'17'),g.id)
    chat.discovered.add('date')
    renderTalk()
  }
  function film(src,duration,after,delay=0){
    cinema=duration
    cinemaEnd=after
    const el=$('#insert')
    $('#nearby').hidden=true
    el.hidden=false
    el.innerHTML=src==='id'?`<div class="papers"><i style="background-image:url('/art/${guest.id}.webp')"></i>雾松庄园　/　临时通行证<h2>${guest.name}</h2>${guest.age} 岁　${guest.job}<br>${guest.from}<br><b>签字　${guest.name}　10 / ${guest.id==='gu'?'05':'17'}</b></div>`:
      `<img src="/art/${src}.webp" alt="旅客正在展示物品">`
    el.innerHTML+=control('skip','返回现场　Esc','skip')
    el.animate([{opacity:0},{opacity:1}],{duration:350,delay,fill:'backwards'})
    scene?.clear()
  }
  function finishFilm(){
    cinema=0
    scene?.phone(0)
    queued=null
    $('#insert').hidden=true
    scene?.clear()
    cinemaEnd?.();cinemaEnd=null
  }
  function evidence(title,note,portrait){
    const el=$('#found')
    const media=portrait?`<div class="photo" style="background-image:url('/art/${portrait}.webp')"></div>`:''
    el.innerHTML=control('clear',icon('close'))+media+'<h3>'+title+'</h3><p>'+note+'</p>'
    el.hidden=false
    closeAt=chat.age+10
  }
  function inspect(hit,right){
    if(!active()||!hit||cinema||leaveAt)return
    started=true
    const z=hit.zone
    if(hit.metres>2.6)return notify('走近一点再看')
    if(right&&!objectZones.has(z))return ask(chat.still?'release':'stand')
    if(z==='book')return chat.signed?certificate():ask('sign')
    if(z==='price')return ask('price')
    if(z==='card')return certificate()
    if(z==='table')return notify('收费牌旁摊开着一本登记簿。')
    state=''
    fx('page')
    const id=guest.id
    const clue=(i)=>{award(id+i);return guest.notes[i]}
    if(z==='head'||z==='mouth'){
      const [title,note]=clue(0)
      notify(note)
      $('#found').hidden=true
      state='talk'
    }else if(['coat','neck','hair','sleeve'].includes(z)){
      const [title,note]=clue(2)
      evidence(title,note+'<br>'+control('ask-undress',prompts.undress,'link'))
    }else if(z==='pocket'&&id==='gu'){
      chat.clues.add('crack')
      chat.discovered.add('screen')
      evidence('口袋里的手机',discoveries.gu.pocket+'<br>'+control('crack','拿近看　↗','link')+'　'+lead('screen'),'gu-action')
    }else{
      const name={boot:'shoe',leg:'shoe',hand:'hand',bandage:id==='lin'?'injury':'hand',bag:'bag',pocket:id==='lu'?'radio':'medicine',shirt:'work'}[z]
      if(z==='hand')clue(1)
      if(z==='bag')clue(2)
      chat.clues.add(z)
      if(name)chat.discovered.add(name)
      if(z==='bag'&&id==='lu')chat.discovered.add('radio')
      evidence(labels[z],(discoveries[id][z]||'湿透的布料贴在身上，闻得到一股潮气。')+(name?'<br>'+lead(name):''))
    }
    renderTalk()
  }
  function leave(){
    if(leaveAt)return
    present(guest.id+'-leave','')
    leaveAt=chat.age+3.8
    state='';renderTalk()
    scene?.leave()
  }
  function action(code){
    if(leaveAt)return
    started=true
    if(code==='skip'){finishFilm();return}
    if(cinema)return
    if(code.startsWith('ask-'))return ask(code.slice(4))
    if(code==='phone')return phone()
    if(code==='gun')return weapon()
    if(code==='clear'){$('#found').hidden=true;return}
    if(code==='crack')return film('gu-action',3.5)
    if(code==='still')return ask(chat.still?'release':'stand')
    if(code==='reset'){scene?.home();return}
    if(code.startsWith('inspect-'))return inspect({zone:code.slice(8),metres:1},false)
    state=code===state||code==='hide'?'':code
    if(state)$('#found').hidden=true
    renderTalk()
  }
  function show(g){
    guest=g
    chat={age:0,annoyance:0,history:[],discovered:new Set(),clues:new Set(),asked:new Set(),leads:[],still:false,off:false,signed:false}
    far=false
    state='';cinema=leaveAt=closeAt=turn=repeatAt=0;queued=null;started=false
    $('main').innerHTML=`<div id="nearby" hidden></div>
      <div id="shift"><div>来访　0${['lin','gu','lu'].indexOf(g.id)+1} / 03</div><small>登记门廊</small></div>
      <div id="timer">${control('answer',icon('moon')+'<strong>04:00</strong>　答复入住　›')}<small id="mood">等候中</small></div>
      <section id="questions" hidden></section><aside id="found" hidden></aside>
      <div id="insert" hidden></div>
      <section class="conversation">
        <div id="you"></div>${control('talk',icon('talk')+'<span id="who">旅客</span> <small>交谈　T</small>','who')}
        <div id="reply"></div><div id="thread"></div>
      </section>
      <div id="controls">WASD 走动　·　滚轮细看　·　拖动看向　·　右键请站定　·　R 回正</div>`
    if(!casting){
      scene=createPorch($('#porch'),hover,inspect)
      casting=true
    }
    if(scene)scene.show(g)
    else {
      $('#porch').style.background='center / cover url(/art/'+g.id+'.webp)'
      $('#controls').innerHTML='无 WebGL　'+['price','book','pocket','bag','hand'].map(t=>control('inspect-'+t,labels[t])).join(' ')
    }
    ask('hello',true)
  }
  function tick(dt){
    if(!chat)return
    scene?.render(dt)
    if(!started)return
    chat.age+=dt
    if(leaveAt){
      if(chat.age>=leaveAt)decide(false)
      return
    }
    if(queued&&chat.age>=queued.at){fx('radio');present(queued.key,'');queued=null}
    if(cinema>0){cinema-=dt;if(cinema<=0)finishFilm()}
    if(closeAt&&chat.age>=closeAt){$('#found').hidden=true;closeAt=0}
    const mood=chat.annoyance+chat.age/35
    $('#mood').textContent=(chat.still?'站定　':'')+(mood>12?'失去耐心':mood>7?'开始烦躁':mood>3?'有些不安':'等候中')
    $('#timer strong').textContent=clock(remaining())
    if(remaining()===0)return leave()
    if(scene && !cinema){
      if(!far && scene.range()>2.78){far=true;ask('gone',true)}
      if(far && scene.range()<2.3)far=false
    }
    if(cinema<=0 && !document.body.classList.contains('speaking') && chat.age-repeatAt>6){
      for(const [at,id] of [[22,'wait'],[49,'rush'],[92,'last']]){
        if(chat.age>at&&!chat.asked.has(id)){ask(id,true);break}
      }
    }
  }
  function key(e){
    started=true
    if(e.key==='Escape'){
      if(cinema>0){finishFilm();return true}
      if(state){action('hide');return true}
      if(!$('#found').hidden){action('clear');return true}
    }
    if(cinema)return true
    if(['KeyW','KeyA','KeyS','KeyD','KeyC','KeyR','ShiftLeft'].includes(e.code)){scene?.move(e.code);return true}
    const actionId={KeyT:'talk',KeyE:'answer',KeyB:'phone',KeyH:'still'}[e.code]
    if(actionId){action(actionId);return true}
    return false
  }
  containerEvents()
  function containerEvents(){
    for(const type of ['pointerdown','wheel'])document.addEventListener(type,()=>{started=true},{passive:true})
  }
  function react(){
    if(!chat||cinema||leaveAt)return
    if(document.body.classList.contains('armed')){
      chat.annoyance+=4
      if(chat.annoyance>=17)return leave()
      ask('threat',true)
    }
  }
  return {show,tick,key,action,react,stop(){scene?.stop();chat=null},clear(){scene?.clear()},get webgl(){return !!scene}}
}
