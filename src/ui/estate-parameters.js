import {editParameter,parameterRows,parameterNote} from '../core/estate-controls.js'
import {dock} from './campaign-pages.js'
import {selfRadar} from './self-radar.js'
import {W,H} from '../render/lens.js'

const tabs={sky:'环境',person:'人物',scene:'景物',stock:'物资'}
const hhmm=n=>[Math.floor(n/60)%24,Math.floor(n%60)].map(v=>String(v).padStart(2,'0')).join(':')
function part(tag,text,cls){
  const el=document.createElement(tag)
  if(text!=null)el.textContent=text
  if(cls)el.className=cls
  return el
}
function selectOptions(el,options){
  el.replaceChildren(...Object.entries(options).map(([key,label])=>new Option(label,key)))
}

function parameterRow(row,change){
  const {key,label,options,min,max,step=1,unit}=row
  const el=part('div',null,'field')
  el.dataset.param=key
  const name=part('label',label)
  const input=part(options?'select':'input')
  input.id='field-'+key
  name.htmlFor=input.id
  const time=key==='minute'
  const meter=options?null:part('input')
  const clear=part('button','↺','restore')
  clear.title='恢复自然 · '+label
  clear.onclick=()=>change(key,null)
  if(options){
    selectOptions(input,options)
    input.onchange=()=>change(key,input.value,true)
  }else{
    Object.assign(meter,{type:'range',min,max,step})
    meter.setAttribute('aria-label',label+'滑杆')
    // Releasing a relationship slider should write one event to the
    // household journal, even if the drag traversed all 100 points.
    meter.oninput=()=>{
      if(!row.logOnCommit)return change(key,meter.value)
      input.value=meter.value
      meter.style.setProperty('--progress',100*(+meter.value-min)/(max-min)+'%')
    }
    meter.onchange=()=>change(key,meter.value,true)
    if(time)input.type='time'
    else Object.assign(input,{type:'number',min,max,step})
    input.onchange=()=>{
      if(input.value===''){input.value=input.dataset.last;return}
      change(key,time?input.valueAsNumber/60000:input.value,true)
    }
    input.onblur=()=>{input.value=input.dataset.last}
    input.onkeydown=e=>{
      if(e.key==='Enter')input.blur()
    }
  }
  el.append(name,input,part('small',time?'':unit),clear)
  if(meter)el.append(meter)
  const sync=f=>{
    if(name.textContent!==f.label)name.textContent=f.label
    const v=time?hhmm(+f.value):String(f.value)
    input.dataset.last=v
    const editing=input===input.getRootNode().activeElement||f.logOnCommit&&meter?.matches(':active')
    if((!editing||options)&&input.value!==v)input.value=v
    if(meter){
      if(meter.max!==String(f.max))meter.max=input.max=f.max
      if(!meter.matches(':active')&&meter.value!==String(f.value))meter.value=f.value
      if(!f.logOnCommit||!editing)meter.style.setProperty('--progress',100*(f.value-min)/Math.max(.01,f.max-min)+'%')
    }
    clear.hidden=!f.pinned
    el.classList.toggle('fixed',!!f.pinned)
    input.disabled=!!f.disabled
    if(meter)meter.disabled=!!f.disabled
  }
  sync(row)
  return {el,sync}
}

// Only the local development server has a persistent entry. The standalone
// client also uses loopback, so the host name by itself is not sufficient.
export function installParameters(url,read){
  if(!['127.0.0.1','localhost','[::1]'].includes(url.hostname))return
  const mode=url.searchParams.get('stats')
  if(mode==='off'||(url.port!=='2050'&&mode!=='edit'))return
  const host=part('aside')
  host.id='estateParameters'
  host.setAttribute('aria-label','开发参数')
  const root=host.attachShadow({mode:'open'})
  root.innerHTML=`
    <link rel="stylesheet" href="/estate-parameters.css">
    <button class="trigger" aria-controls="drawer" aria-expanded="false" title="打开参数面板">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 6h4m4 0h12M2 12h12m4 0h4M2 18h6m4 0h10"/>
      <circle cx="8" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="10" cy="18" r="2"/></svg>参数
    </button>
    <section id="drawer" hidden>
      <header><strong>庄园参数</strong><span id="date"></span><button class="close" aria-label="收起参数面板">×</button></header>
      <nav></nav>
      <select id="who" aria-label="选择人物" hidden></select>
      <div class="filter"><input type="search" placeholder="搜索当前分类" aria-label="搜索参数"><select id="group" aria-label="参数分组"></select></div>
      <div class="hint"></div>
      <div id="list"></div>
      <footer><button class="reset">恢复自然</button><span role="status"></span></footer>
    </section>`
  const get=q=>root.querySelector(q)
  const list=get('#list'),drawer=get('#drawer'),trigger=get('.trigger'),who=get('#who')
  const filter=get('input[type=search]'),group=get('#group'),reset=get('.reset')
  const radar=part('div','','traitRadar')
  let chart=''
  let tab='sky',bound,signature='',rows=[],notice='',timer
  function switchView(){
    filter.value=''
    group.value=''
    signature=''
    list.scrollTop=0
    refresh()
  }
  function edit(key,value,commit=false){
    const {run,world,fixtures,save,redraw}=read()
    if(run!==bound)return switchView()
    const p=world.people[who.value]?.person
    const ok=editParameter(run,p,fixtures??[],tab,key,value)
    notice=ok?'':tab==='scene'?'暂不能修改，请检查占用情况。':'该值当前不可修改。'
    if(ok&&tab!=='sky'&&commit)save()
    if(ok){
      if(key==='minute'||key==='reset'||commit&&['person','stock'].includes(tab))dock(run)
      redraw()
    }
    refresh()
  }
  function refresh(){
    if(drawer.hidden)return
    const {run,world,fixtures}=read()
    if(!run?.life)return
    if(bound!==run){
      bound=run
      selectOptions(who,Object.fromEntries(world.all.map(p=>[p.id,p.profile.identity.name])))
      who.value=world.player.person.id
      signature=''
    }
    const actor=world.people[who.value].person
    const fields=parameterRows(run,actor,fixtures??[],tab)
    const groups=[...new Set(fields.map(f=>f.group))]
    if(group.dataset.items!==groups.join('|')){
      group.dataset.items=groups.join('|')
      selectOptions(group,{'':'全部分组',...Object.fromEntries(groups.map(g=>[g,g]))})
    }
    const q=filter.value.trim().toLowerCase()
    const shown=fields.filter(f=>(!group.value||group.value===f.group)&&
      (!q||(f.group+' '+f.label+' '+f.key).toLowerCase().includes(q)))
    const key=[tab,who.value,...shown.map(f=>f.key)].join('|')
    if(key!==signature){
      signature=key
      const content=document.createDocumentFragment()
      if(tab==='person'&&!q&&!group.value)content.append(radar)
      let heading
      rows=shown.map(f=>{
        if(heading!==f.group){
          content.append(part('h3',f.group))
          heading=f.group
        }
        const field=parameterRow(f,edit)
        content.append(field.el)
        return field
      })
      if(!shown.length)content.append(part('p','没有匹配的参数'))
      const offset=list.scrollTop
      list.replaceChildren(content)
      list.scrollTop=offset
    }else rows.forEach((r,i)=>r.sync(shown[i]))
    who.hidden=tab!=='person'
    if(radar.isConnected){
      const next=selfRadar(run,actor,true)
      if(next!==chart){radar.innerHTML=next;chart=next}
    }
    reset.hidden=tab!=='sky'
    reset.disabled=!fields.some(f=>f.pinned)
    get('.hint').textContent=parameterNote(run,actor,tab,fields)
    get('#date').textContent='第 '+run.day+' 天 · 剧情 '+hhmm(run.minute)
    get('[role=status]').textContent=notice||(tab==='sky'?'金色为手动值。恢复自然会保留已发生的影响。':'实时修改当前游戏，随进度保存。')
    for(const btn of get('nav').children)btn.setAttribute('aria-pressed',btn.dataset.tab===tab)
  }
  function toggle(open){
    drawer.hidden=!open
    trigger.hidden=open
    trigger.setAttribute('aria-expanded',open)
    clearInterval(timer)
    if(open){
      notice=''
      refresh()
      timer=setInterval(refresh,300)
    }else root.activeElement?.blur()
  }
  for(const [key,name] of Object.entries(tabs)){
    const btn=part('button',name)
    btn.dataset.tab=key
    btn.onclick=()=>{tab=key;notice='';switchView()}
    get('nav').append(btn)
  }
  trigger.onclick=()=>toggle(true)
  get('.close').onclick=()=>toggle(false)
  reset.onclick=()=>edit('reset',null)
  who.onchange=()=>{notice='';signature='';list.scrollTop=0;refresh()}
  filter.oninput=()=>{group.value='';list.scrollTop=0;refresh()}
  group.onchange=()=>{filter.value='';list.scrollTop=0;refresh()}
  root.addEventListener('keydown',event=>{
    if(!drawer.hidden&&event.key==='Escape'){toggle(false);event.stopPropagation();return}
    if(!event.target.matches('input,select')&&!['Enter',' '].includes(event.key))return
    event.stopPropagation()
  })
  root.addEventListener('wheel',event=>event.stopPropagation(),{passive:true})
  root.addEventListener('click',event=>event.stopPropagation())
  const size=()=>host.style.setProperty('--fit',Math.max(1,Math.min(innerWidth/W,innerHeight/H)))
  size()
  window.addEventListener('resize',size)
  document.body.append(host)
}
