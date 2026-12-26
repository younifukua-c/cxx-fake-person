import {adjust,affinity,opinion} from '../core/relationships.js'
import {msg} from '../languages.js'
import {contactName} from './contact-words.js'

const word=k=>msg('book.'+k)
const general=new Set(['mood','strain'])
const value=(s,p,b,key)=>general.has(key)?s.people[p.id][key]:
  key==='affinity'?affinity(s,p,b):opinion(s,p,b)[key]
const role=p=>p?msg('person.'+p.profileId,p.name):''
const label=(w,id)=>role(w.people[id]?.person)
const signed=n=>n>0?'+'+n:String(n)

function logRow(w,entry,changes=entry.changes){
  const node=document.createElement('article')
  const heading=document.createElement('strong')
  const cause=word('event.'+entry.reason)
  const direction=changes.every(c=>c.key==='affinity')?' ↔ ':' → '
  heading.textContent=label(w,entry.who)+(entry.other?direction+label(w,entry.other):'')+' · '+cause
  const stamp=document.createElement('small')
  stamp.className='changeTime'
  const t=entry.minute
  stamp.textContent='D'+entry.day+' '+String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0')
  heading.append(stamp)
  node.append(heading)
  for(const {key,from,to} of changes){
    const line=document.createElement('span'),delta=document.createElement('b')
    line.textContent=word(key)+'　'+from+' → '+to+' '
    delta.textContent=signed(to-from)
    delta.className=(to>from)!==['strain','resentment'].includes(key)?'rise':'fall'
    line.append(delta)
    node.append(line)
  }
  return node
}

export function relationshipPanel(root,s,w,p,range,save){
  const others=w.all.filter(a=>a!==p&&!a.absent)
  const choice=document.createElement('select')
  const hero=w.player.person
  let b=others.find(o=>o===hero)??others[0]
  for(const other of others)choice.add(new Option(role(other),other.id,false,other===b))
  const row=key=>range('social-'+key,word(key),value(s,p,b,key))
  root.innerHTML='<div class="moralValue"></div>'+row('mood')+row('strain')+(b?
    '<label class="career">'+word('relation')+'</label>'+row('affinity')+row('trust')+row('resentment')+
    (save?'<p class="reverse"></p><small>'+word('feelNote')+'</small>':''):'')+
    '<h4>'+word('measures')+'</h4><div class="socialHistory"></div>'
  if(b)root.querySelector('.career').append(choice)
  if(save&&p===hero&&s.life.calls){
    const title=document.createElement('h4')
    title.textContent=msg('town.name')
    root.append(title)
    for(const row of Object.values(s.life.calls)){
      const line=document.createElement('p')
      line.textContent=contactName(row.person.name)+' · '+msg('town.trust')+' '+row.trust+'　'+msg('town.resent')+' '+row.resentment
      root.append(line)
    }
  }
  const reverse=root.querySelector('.reverse'),log=root.querySelector('.socialHistory')
  const flaw=word('flaw.'+s.people[p.id].flaw)
  root.querySelector('.moralValue').textContent=save?word('morality')+' '+p.nature.morality+'　·　'+flaw:flaw
  const sliders=root.querySelectorAll('[data-field^="social-"]')
  let serial=-1
  function sync(){
    for(const input of sliders){
      if(input.matches(':active'))continue
      const n=value(s,p,b,input.dataset.field.slice(7))
      input.value=n
      input.nextElementSibling.textContent=n
    }
    if(b&&reverse){
      const {trust,resentment}=opinion(s,b,p)
      reverse.textContent=role(b)+' → '+role(p)+'　'+word('trust')+' '+trust+'　'+word('resentment')+' '+resentment
    }
    if(serial===(s.life.serial||0))return
    serial=s.life.serial||0
    log.replaceChildren()
    for(const entry of s.life.changes||[]){
      if(entry.who===p.id){
        const relevant=entry.changes.filter(c=>(save||c.key!=='morality')&&
          (!entry.other||entry.other===b?.id||general.has(c.key)))
        if(relevant.length)log.append(logRow(w,entry,relevant))
      }
      else if(entry.other===p.id){
        if(entry.who!==b?.id)continue
        const shared=entry.changes.filter(c=>c.key==='affinity')
        if(shared.length)log.append(logRow(w,entry,shared))
      }
    }
    if(!log.children.length)log.textContent=word('noChange')
  }
  choice.oninput=e=>{
    e.stopPropagation()
    b=w.people[choice.value].person
    serial=-1
    sync()
  }
  choice.onchange=e=>e.stopPropagation()
  for(const input of sliders){
    if(!save){input.disabled=true;continue}
    input.oninput=e=>{e.stopPropagation();input.nextElementSibling.textContent=input.value}
    input.onchange=e=>{
      e.stopPropagation()
      const key=input.dataset.field.slice(7)
      adjust(s,p,'tuned',{[key]:Number(input.value)-value(s,p,b,key)},general.has(key)?undefined:b)
      sync()
      save()
    }
  }
  sync()
  return sync
}
