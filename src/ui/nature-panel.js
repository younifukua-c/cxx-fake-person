import {attributes,motives,careers,nameOf} from '../core/nature.js'
import {refreshAge} from '../core/life-years.js'
import {jogCost,sprintCost} from '../core/stamina.js'
import {fatigueOnset,walkAt} from '../core/exertion.js'
import {skills} from '../core/skills.js'
import {bodyControls,setPersonControl} from '../core/person-controls.js'
import {affinity} from '../core/small-talk.js'
import {tasks} from '../core/actions.js'
import {msg} from '../languages.js'
import {relationshipPanel} from './relationship-panel.js'
import {selfRadar} from './self-radar.js'
import {recordChange} from '../core/relationships.js'
import {W,H,clamp} from '../render/lens.js'

const groups=['天赋经历','能力点数','技能生存','关系心情']
const bindings=new WeakMap()
const signed=n=>n>0?'+'+n:n
const family={spouse:'配偶',parent:'父母',child:'子女'}
const term=label=>msg('house.'+label,label)
const fullName=p=>msg('house.name.'+p.profileId,nameOf(p))
const role=p=>msg('person.'+p.profileId,p.name)
const range=(id,title,n,min=0,max=100,explain='')=>`<label class="attribute">
  <span>${title}</span><input aria-label="${title}" type="range" data-field="${id}" min="${min}" max="${max}" value="${n}"><output>${n}</output>
  ${explain?'<small>'+explain+'</small>':''}</label>`

export function naturePanel(root,s,w,save,canEdit=false){
  // A second game can reuse the sheet. Retire the old save and edit callbacks.
  bindings.get(root)?.abort()
  const binding=new AbortController()
  bindings.set(root,binding)
  const on=(type,handler)=>root.addEventListener(type,handler,{signal:binding.signal})
  const owner=w.player.person
  const present=p=>!p.absent&&s.people[p.id]?.alive!==false
  const available=()=>!binding.signal.aborted&&!!owner.nature&&present(owner)
  root.setAttribute('aria-label',msg('house.character','人物参数'))
  root.hidden=true
  root.replaceChildren()
  root.toggleAttribute('data-readonly',!canEdit)
  let tab=canEdit?0:2,id=owner.id,drag,anchored=false,syncRelations,morality,chart
  const subject=()=>w.people[id].person
  const editable=()=>canEdit&&!root.hidden&&present(subject())
  function header(){
    const n=subject().nature
    root.querySelector('.natureSummary').textContent=term(n.stage)+' · '+n.age+msg('house.years',' 岁')+'　'+term(careers[n.career].label)
  }
  function values(){
    const p=subject(),n=p.nature,stats=s.people[id]
    const body=tab===2?new Map(bodyControls(s,p).map(row=>[row.key,row])):null
    header()
    if(chart){
      const updated=selfRadar(s,p,canEdit)
      if(updated!==chart){root.querySelector('.selfRadar').innerHTML=updated;chart=updated}
    }
    if(tab===0)root.querySelector('.career select').value=n.career
    syncRelations?.()
    for(const slider of root.querySelectorAll('[data-field]')){
      const key=slider.dataset.field
      if(slider.matches(':active'))continue
      if(attributes[key]){
        const {years,training,temperament,offset}=n.parts[key]
        const base=n[key]-offset
        slider.min=-base
        slider.max=100-base
        slider.value=offset
        slider.nextElementSibling.textContent=n[key]
        slider.parentElement.querySelector('small').textContent=
          term('基础')+' 50　'+term('年龄')+' '+signed(years)+'　'+term('经历')+' '+signed(training)+
          (temperament?'　'+term('性格')+' '+signed(temperament):'')+'　'+term('微调')+' '+signed(offset)
      }else if(!key.startsWith('social-')){
        const row=body?.get(key)
        if(row)slider.max=row.max
        const v=key.startsWith('skill-')?n.skills[key.slice(6)]||0:row?.value??n[key]
        slider.value=v
        slider.nextElementSibling.textContent=slider.value
      }
    }
    const condition=canEdit?msg('house.running')
      .replace('{jog}',jogCost).replace('{sprint}',sprintCost).replace('{fatigue}',Math.round(stats.fatigue??(p.fatigue||0)*100))
      .replace('{onset}',fatigueOnset(p,stats)).replace('{walk}',walkAt(p,stats)):msg('stats.self')
    root.querySelector('.natureReadout').textContent=condition+'　·　'+term(stats.armed?'能持枪值守':n.skills.firearms?'会用枪，未装备':'未掌握枪械')+
      (p===w.player.person?'':'　·　'+term('与我亲近')+' '+affinity(s,w.player.person,p))
  }
  function paint(){
    const p=subject(),stats=s.people[id],n=p.nature
    const who=canEdit?w.all.filter(present):[owner]
    const options=Object.entries(careers).map(([k,c])=>'<option value="'+k+'" '+(k===n.career?'selected':'')+'>'+term(c.label)+'</option>').join('')
    const kin=Object.entries(n.ties).map(([k,v])=>term(family[v])+' · '+fullName(w.people[k].person))
    const likes=p.profile.personality.likes.map(k=>msg('action.'+k,tasks[k])).join(msg('house.separator','、'))
    chart=tab===1||tab===2?selfRadar(s,p,canEdit):''
    const field=tab===3?'':tab===0?`<label class="career">${term('职业经历')}<select aria-label="${term('职业经历')}">${options}</select></label>
      ${range('age',term('年龄'),n.age,8,95)}
      ${canEdit?Object.entries(motives).map(([k,label])=>range(k,term(label),n[k])).join(''):''}
      <small>${msg('book.moralHelp')}</small>
      <p>${term('偏好')}　${likes||term('无')}</p><p>${kin.join('　')||term('没有同住亲属')}</p>
      <p class="habit">${msg(p.profile.life?.fixedFlaw?'book.fixed':'book.drawn')}　${msg('book.flaw.'+stats.flaw)}</p>
      <small>${msg('house.traitsHelp','重视家人影响主动照应和帮忙。谨慎提高警觉，学会核验后可以约定动作。健谈影响措辞。')}</small>`:
      tab===1&&!canEdit?'<p>'+msg('self.practise')+'</p>':
      tab===1?range('iq',msg('self.axis.iq'),n.iq,50,150)+range('looks',msg('self.axis.looks'),n.looks)+
        range('tread',msg('hearing.tread'),n.tread,0,100,msg('hearing.treadHint'))+
        Object.entries(attributes).map(([k,label])=>{
          const offset=n.parts[k].offset,base=n[k]-offset
          return range(k,term(label),offset,-base,100-base,' ')
        }).join(''):
      '<p>'+term('当前身体状态')+'</p>'+bodyControls(s,p).filter(row=>canEdit||row.key!=='endurance')
        .map(row=>range(row.key,term(row.label),row.value,row.min,row.max)).join('')+
      '<p>'+term('技能生存')+'</p>'+Object.entries(skills).map(([k,item])=>range('skill-'+k,term(item.label),n.skills[k]||0,0,5)).join('')
    root.innerHTML=`<div class="natureTop"><b>${id==='gu'&&s.guest==='waiting'?role(p):fullName(p)}</b><button data-sheet="close" title="${msg('place.close')}">×</button></div>
      <div class="natureSummary"></div><div class="natureWho">${who.map(a=>'<button data-actor="'+a.id+'" aria-pressed="'+(a.id===id)+'">'+role(a)+'</button>').join('')}</div>
      <div class="natureTabs">${groups.map((g,i)=>'<button data-tab="'+i+'" aria-pressed="'+(tab===i)+'">'+(i===3?msg('book.feelings'):term(g))+'</button>').join('')}</div>
      <div class="natureFields">${chart?'<div class="selfRadar">'+chart+'</div>':''}${field}</div><div class="natureReadout"></div>
      <div class="natureFoot">${canEdit?'<small>'+term('仅本局 · 生存值另计')+'</small><button data-sheet="reset">'+term('还原人物设定')+'</button>':'<small>'+msg('stats.ownOnly')+'</small>'}</div>`
    morality=n.morality
    if(!canEdit)for(const el of root.querySelectorAll('input,select'))el.disabled=true
    syncRelations=tab===3?relationshipPanel(root.querySelector('.natureFields'),s,w,p,range,canEdit?save:null):null
    values()
  }
  on('input',e=>{
    if(!editable())return
    const p=subject(),key=e.target.tagName==='SELECT'?'career':e.target.dataset.field
    let value=e.target.value
    if(Object.hasOwn(attributes,key))value=Number(value)+p.nature[key]-p.nature.parts[key].offset
    if(!setPersonControl(s,p,key,value))return
    if(e.target.dataset.field)e.target.nextElementSibling.textContent=value
    values()
  })
  on('change',()=>{
    if(!editable())return
    const p=subject(),next=p.nature.morality
    if(morality!==next)recordChange(s,p,'tuned',[{key:'morality',from:morality,to:next}])
    morality=next
    save()
  })
  on('click',e=>{
    const b=e.target.closest('button')
    if(!b)return
    if(b.dataset.sheet==='close'){root.hidden=true;return}
    if(canEdit&&Object.hasOwn(w.people,b.dataset.actor)&&present(w.people[b.dataset.actor].person)){
      id=b.dataset.actor;drag=null;anchored=false
    }
    if(!present(subject())){root.hidden=true;return}
    if(b.dataset.tab)tab=Number(b.dataset.tab)
    if(editable()&&b.dataset.sheet==='reset'){
      delete s.people[id].tuning
      refreshAge(s,subject())
      save()
    }
    paint()
  })
  on('pointerdown',e=>{
    if(!e.target.closest('.natureTop')||e.target.closest('button'))return
    const r=root.getBoundingClientRect()
    drag={dx:e.clientX-r.x,dy:e.clientY-r.y,x:root.offsetLeft,y:root.offsetTop}
    root.setPointerCapture(e.pointerId)
  })
  on('pointermove',e=>{
    if(!drag||!root.hasPointerCapture(e.pointerId))return
    const r=root.parentElement.getBoundingClientRect()
    drag.x=e.clientX-r.x-drag.dx;drag.y=e.clientY-r.y-drag.dy
  })
  let next=0
  function update(frame,t){
    if(binding.signal.aborted||root.hidden)return
    if(!available()||!present(subject())){root.hidden=true;root.replaceChildren();return}
    const p=subject(),width=root.parentElement.clientWidth,height=root.parentElement.clientHeight
    if(t>next){values();next=t+.4}
    if(anchored&&!drag)return
    const here=p.zone===w.player.person.zone&&!p.private&&p.visibility>.35
    const x=here?width*(frame.x+p.x*frame.scale)/W:width*.5
    const y=here?height*(frame.y+(p.y-125)*frame.scale)/H:height*.5
    root.style.left=clamp(drag?.x??(x>width*.52?x-root.offsetWidth-56:x+56),10,width-root.offsetWidth-10)+'px'
    root.style.top=clamp(drag?.y??(y-root.offsetHeight*.43),12,height-root.offsetHeight-12)+'px'
    anchored=true
  }
  function toggle(target){
    if(!available())return
    if(!root.hidden&&!target){root.hidden=true;return}
    if(canEdit&&Object.hasOwn(w.people,target))id=target
    if(!present(subject()))id=owner.id
    root.hidden=false;drag=null;anchored=false;paint()
  }
  const observer=new ResizeObserver(()=>{anchored=false})
  observer.observe(root)
  binding.signal.onabort=()=>observer.disconnect()
  return {toggle,update,available}
}
