import {applyNature,attributes,motives,careers,nameOf,runCost} from '../core/nature.js'
import {fatigueOnset,walkAt} from '../core/exertion.js'
import {canReadStats,skills} from '../core/skills.js'
import {affinity} from '../core/small-talk.js'
import {tasks} from '../core/actions.js'
import {msg} from '../languages.js'
import {relationshipPanel} from './relationship-panel.js'
import {recordChange} from '../core/relationships.js'
import {W,H,clamp} from '../render/lens.js'

const groups=['天赋经历','能力点数','技能生存','关系心情']
const signed=n=>n>0?'+'+n:n
const family={spouse:'配偶',parent:'父母',child:'子女'}
const range=(id,title,n,min=0,max=100,explain='')=>`<label class="attribute">
  <span>${title}</span><input aria-label="${title}" type="range" data-field="${id}" min="${min}" max="${max}" value="${n}"><output>${n}</output>
  ${explain?'<small>'+explain+'</small>':''}</label>`
const vital={health:'生命',energy:'精力',full:'饱食',water:'水分'}

export function naturePanel(root,s,w,save,canEdit=false){
  const available=()=>canEdit||canReadStats(w.player.person)
  root.hidden=true
  root.replaceChildren()
  root.toggleAttribute('data-readonly',!canEdit)
  let tab=0,id=w.player.person.id,drag,anchored=false,syncRelations,morality
  const subject=()=>w.people[id].person
  function header(){
    const n=subject().nature
    root.querySelector('.natureSummary').textContent=n.stage+' · '+n.age+' 岁　'+careers[n.career].label
  }
  function values(){
    const p=subject(),n=p.nature,stats=s.people[id]
    header()
    syncRelations?.()
    for(const slider of root.querySelectorAll('[data-field]')){
      const key=slider.dataset.field
      if(attributes[key]){
        const {years,training,temperament,offset}=n.parts[key]
        slider.nextElementSibling.textContent=n[key]
        slider.parentElement.querySelector('small').textContent=
          '基础 50　年龄 '+signed(years)+'　经历 '+signed(training)+(temperament?'　性格 '+signed(temperament):'')+'　微调 '+signed(offset)
      }else if(vital[key]){
        slider.nextElementSibling.textContent=Math.round(stats[key])
        if(!slider.matches(':active'))slider.value=Math.round(stats[key])
      }else slider.nextElementSibling.textContent=slider.value
    }
    root.querySelector('.natureReadout').textContent='跑步每 10 米 −'+runCost(p)+' 精力　·　疲惫 '+Math.round((p.fatigue||0)*100)+'%　·　'+fatigueOnset(p,stats)+'% 放缓　·　'+walkAt(p,stats)+'% 停跑　·　'+(stats.armed?'能持枪值守':n.skills.firearms?'会用枪，未装备':'未掌握枪械')+
      (p===w.player.person?'':'　·　与我亲近 '+affinity(s,w.player.person,p))
  }
  function paint(){
    const p=subject(),stats=s.people[id],n=p.nature
    const options=Object.entries(careers).map(([k,c])=>'<option value="'+k+'" '+(k===n.career?'selected':'')+'>'+c.label+'</option>').join('')
    const kin=Object.entries(n.ties).map(([k,v])=>family[v]+' · '+nameOf(w.people[k].person))
    const likes=p.profile.personality.likes.map(k=>tasks[k]).join('、')
    const field=tab===3?'':tab===0?`<label class="career">职业经历<select aria-label="职业经历">${options}</select></label>
      ${range('age','年龄',n.age,8,95)}
      ${Object.entries(motives).map(([k,label])=>range(k,label,n[k])).join('')}
      <small>${msg('book.moralHelp')}</small>
      <p>偏好　${likes||'无'}</p><p>${kin.join('　')||'没有同住亲属'}</p>
      <p class="habit">${msg(p.profile.life?.fixedFlaw?'book.fixed':'book.drawn')}　${msg('book.flaw.'+stats.flaw)}</p>
      <small>重视家人影响主动照应和帮忙。谨慎提高警觉，学会核验后可以约定动作。健谈影响措辞。</small>`:
      tab===1?range('tread',msg('hearing.tread'),n.tread,0,100,msg('hearing.treadHint'))+
        Object.entries(attributes).map(([k,label])=>range(k,label,n.parts[k].offset,-50,50,' ')).join(''):
      Object.entries(skills).map(([k,item])=>range('skill-'+k,item.label,n.skills[k]||0,0,5)).join('')+
      '<p>当前身体状态</p>'+Object.entries(vital).map(([k,label])=>range(k,label,Math.round(stats[k]),k==='health'||k==='energy'?1:0)).join('')
    root.innerHTML=`<div class="natureTop"><b>${id==='gu'&&s.guest==='waiting'?p.name:nameOf(p)}</b><button data-sheet="close" title="关闭">×</button></div>
      <div class="natureSummary"></div><div class="natureWho">${w.all.filter(a=>!a.absent).map(a=>'<button data-actor="'+a.id+'" aria-pressed="'+(a.id===id)+'">'+a.name+'</button>').join('')}</div>
      <div class="natureTabs">${groups.map((g,i)=>'<button data-tab="'+i+'" aria-pressed="'+(tab===i)+'">'+(i===3?msg('book.feelings'):g)+'</button>').join('')}</div>
      <div class="natureFields">${field}</div><div class="natureReadout"></div>
      <div class="natureFoot">${canEdit?'<small>仅本局 · 生存值另计</small><button data-sheet="reset">还原人物设定</button>':'<small>'+msg('stats.readOnly')+'</small>'}</div>`
    morality=n.morality
    if(!canEdit)for(const el of root.querySelectorAll('input,select'))el.disabled=true
    syncRelations=tab===3?relationshipPanel(root.querySelector('.natureFields'),s,w,p,range,canEdit?save:null):null
    values()
  }
  root.addEventListener('input',e=>{
    if(!canEdit||root.hidden)return
    const p=subject(),stats=s.people[id],key=e.target.dataset.field,n=Number(e.target.value)
    const edit=stats.tuning??={}
    if(e.target.tagName==='SELECT'){
      edit.career=e.target.value
      // Explicit per-skill choices take precedence over a new career.
    }else if(!key)return
    else if(vital[key])stats[key]=n
    else if(key.startsWith('skill-'))(edit.skills??={})[key.slice(6)]=n
    else edit[key]=n
    applyNature(p,stats)
    values()
  })
  root.addEventListener('change',()=>{
    if(!canEdit||root.hidden)return
    const p=subject(),next=p.nature.morality
    if(morality!==next)recordChange(s,p,'tuned',[{key:'morality',from:morality,to:next}])
    morality=next
    save()
  })
  root.addEventListener('click',e=>{
    const b=e.target.closest('button')
    if(!b)return
    if(b.dataset.sheet==='close'){root.hidden=true;return}
    if(b.dataset.actor){id=b.dataset.actor;drag=null;anchored=false}
    if(b.dataset.tab)tab=Number(b.dataset.tab)
    if(canEdit&&b.dataset.sheet==='reset'){
      delete s.people[id].tuning
      applyNature(subject(),s.people[id])
      save()
    }
    paint()
  })
  root.addEventListener('pointerdown',e=>{
    if(!e.target.closest('.natureTop')||e.target.closest('button'))return
    const r=root.getBoundingClientRect()
    drag={dx:e.clientX-r.x,dy:e.clientY-r.y,x:root.offsetLeft,y:root.offsetTop}
    root.setPointerCapture(e.pointerId)
  })
  root.addEventListener('pointermove',e=>{
    if(!drag||!root.hasPointerCapture(e.pointerId))return
    const r=root.parentElement.getBoundingClientRect()
    drag.x=e.clientX-r.x-drag.dx;drag.y=e.clientY-r.y-drag.dy
  })
  let next=0
  function update(frame,t){
    if(root.hidden)return
    if(!available()){root.hidden=true;root.replaceChildren();return}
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
    if(target&&w.people[target])id=target
    if(subject().absent)id=w.player.person.id
    root.hidden=false;drag=null;anchored=false;paint()
  }
  new ResizeObserver(()=>{anchored=false}).observe(root)
  return {toggle,update,available}
}
