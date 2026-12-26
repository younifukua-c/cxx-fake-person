import {answerCall,contacts,dailyCaller,deliver,parcelAction,statusOf} from '../core/neighbours.js'
import {msg} from '../languages.js'
import {stops} from '../core/room.js'
import {toast} from './paper.js'
import {btn,$} from './controls.js'
import {phoneOpinion} from './self-talk.js'
import {contactName,contactLine} from './contact-words.js'

const t=k=>msg('town.'+k)
const button=(k,text)=>btn('life-town-'+k,text,'yardChoice')
const safe=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const gift=n=>t(n.offer)+' +'+(n.offer==='cash'?12:1)
const title=n=>safe(contactName(n.name))+' · '+safe(contactLine(n.job))
export function directory(s,w,hooks){
  const hero=w.player.person
  function list(){
    const people=contacts(s),today=dailyCaller(s)
    const input='<input type="search" id="phoneSearch" autocomplete="off" placeholder="'+t('query')+'" aria-label="'+t('query')+'">'
    hooks.note(t('name'),t('hint'),'<section class="phoneList">'+input+'<nav></nav></section>')
    const search=$('#phoneSearch'),nav=$('.phoneList nav')
    const rows=people.map(n=>{
      const name=contactName(n.name),job=contactLine(n.job),state=statusOf(s,n.id)
      const tag=state!=='new'?t(state):n.id===today.id?t('new'):t(n.need)
      const searchText=[name,job,contactLine(n.request),t(n.need),n.name,n.job,n.request].join('\n').toLowerCase()
      const html=button('dial-'+n.id,'<span>'+safe(name)+'</span><small>'+safe(job)+'</small><em>'+safe(tag)+'</em>')
      return {searchText,html}
    })
    function filter(){
      const q=search.value.trim().toLowerCase()
      nav.innerHTML=rows.filter(row=>row.searchText.includes(q)).map(row=>row.html).join('')||
        '<p role="status">'+t('emptySearch')+'</p>'
      nav.scrollTop=0
    }
    filter();search.oninput=filter
  }
  function detail(id){
    const row=s.life.calls?.[id],n=row?.person||contacts(s).find(p=>p.id===id)
    if(!n)return
    const state=statusOf(s,id)
    const lines=[]
    const back=button('book',t('back'))
    let more=''
    if(state==='received')lines.push(safe(contactLine(n.reply)))
    else{
      lines.push('“'+safe(contactLine(n.request))+'”',t('need')+' · '+t(n.need)+' ×1')
      if(state!=='new')lines.push(t(state))
      if(state==='declined')lines.push(t('decline'+n.flaw))
      if(state==='promised')lines.push(t(n.flaw))
      if(state==='new'||state==='declined'){
        if(s.life.parcel||s.life.plan.sent)lines.push(t('busy'))
        else more+=button('yes-'+id,t('yes'))
        if(state==='new')more+=button('no-'+id,t('no'))
      }else if(state==='promised')more+=button('no-'+id,t('broken'))
    }
    if(state==='received')more+=button('assess-'+id,msg('book.assess'))
    hooks.note(title(n),lines.join('<br>'),more+back)
  }
  function parcel(){
    const action=parcelAction(s,hero)
    if(!action)return ''
    const n=s.life.calls[s.life.parcel].person
    const label=action==='pack'?' · '+t(n.need)+' −1':action==='collect'?' · '+gift(n):''
    return {id:'town-mail-'+n.id,shape:'mail',label:contactName(n.name)+' · '+t(action)+label}
  }
  function handle(key){
    const [op,id]=key.split('-')
    if(op==='mail'){
      const action=parcelAction(s,hero)
      if(!['collect','pack'].includes(action))return toast(t(action||'busy'))
      const day=s.day
      hooks.clear()
      w.player.perform(action==='pack'?'inspect':'search',2,()=>{
        if(day!==s.day||!deliver(s,hero,id,action))return toast(t('busy'))
        const row=s.life.calls[id]
        hooks.save()
        hooks.note(title(row.person),action==='pack'?t('transit'):safe(contactLine(row.person.reply))+'<br>'+gift(row.person))
      })
      return
    }
    if(hero.zone!=='hall'||hero.walking||hero.active||Math.hypot(hero.x-stops.phone[0],hero.y-stops.phone[1])>36)return toast(t('atPhone'))
    if(op==='book')return list()
    if(op==='assess')return phoneOpinion(s,hero,id,key.split('-')[2],hooks)
    if(op==='dial'){
      hooks.clear()
      w.player.perform('phone',1.45,()=>detail(id))
      return
    }
    if(['yes','no'].includes(op)){
      if(!answerCall(s,hero,id,op==='yes'))return toast(t('busy'))
      hooks.save();detail(id)
    }
  }
  return {handle,parcel}
}
