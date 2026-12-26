import {actionGroups,choicesFor,orders} from '../core/conversation.js'
import {msg,promptFor} from '../languages.js'
import {displayName} from './dialogue.js'
import {identityCard} from './identity-card.js'
import {icon} from '../icons.js'

export const word=k=>msg('book.'+k)
export const questionKey=row=>'book.'+(row.task?'seen.'+row.task:row.key)
export function label(p,row){
  if(row.topic)return msg('house.prompt.'+p.profileId+'.'+row.topic,promptFor(p,row.topic))
  return msg(questionKey(row))
}
function tokens(p,row){
  const hints=[...row.tags,row.key]
  if(row.topic==='work')hints.push('work')
  if(['radio','tv'].includes(row.key))hints.push('media')
  if(['screen','contact','caught','black','secondPhone'].includes(row.topic))hints.push('phone')
  const aliases=hints.filter(Boolean).map(k=>msg('book.hint.'+k,' ')).join(' ')
  return [label(p,row),...row.tags.map(word),aliases].join(' ').normalize('NFKC').toLowerCase()
}
// Only a row has a game command. Searching, opening a photograph, browsing
// the tabs and reading history never dispatch an interaction.
export function showBook(root,s,hero,p,options,photo){
  const rows=choicesFor(s,hero,p,options)
  const name=displayName(p)
  const groups=(options.actions?actionGroups:orders).filter(g=>rows.some(row=>row.tags.includes(g)))
  const inventory=new Map(rows.map(row=>[row.id,row]))
  const searchLabel=word(options.actions?'findAct':'search')
  root.hidden=false
  root.toggleAttribute('data-actions',!!options.actions)
  root.dataset.book=options.room?'room':'inspect'
  root.innerHTML=`<div class="bookSheet">
    <div class="brassClip"></div>
    <div class="bookHead"><strong></strong><button data-do="notes">${word('history')}</button><button data-do="close" aria-label="${word('close')}">${icon('close')}</button></div>
    <label class="bookSearch"><i></i><input type="search" autocomplete="off" placeholder="${searchLabel}" aria-label="${searchLabel}"><button aria-label="${word('clear')}" hidden>×</button></label>
    <div class="bookTabs"></div><div class="bookList"></div>
    <div class="bookTail"><i></i></div>
  </div>`
  root.querySelector('strong').textContent=name
  const sheet=root.querySelector('.bookSheet')
  root.append(identityCard(p,photo))
  const bar=sheet.querySelector('.bookTabs'),list=sheet.querySelector('.bookList')
  const input=sheet.querySelector('input'),clear=sheet.querySelector('.bookSearch button')
  const words=new Map(rows.map(r=>[r,tokens(p,r)]))
  let group=groups[0]||'all'
  const buttons=new Map()
  function scrollMark(){
    sheet.toggleAttribute('data-below',list.scrollHeight-list.clientHeight-list.scrollTop>3)
  }
  function draw(){
    const q=input.value.normalize('NFKC').trim().toLowerCase()
    clear.hidden=!q
    const terms=q.split(/\s+/)
    const found=q?rows.filter(r=>terms.every(k=>words.get(r).includes(k))):rows
    for(const [k,b] of buttons){
      b.hidden=k==='all'?!q:!found.some(r=>r.tags.includes(k))
      b.setAttribute('aria-pressed',k===group)
    }
    list.replaceChildren()
    for(const row of found){
      if(group!=='all'&&!row.tags.includes(group))continue
      const b=document.createElement('button')
      b.dataset.do=row.id
      b.className='question'+(row.used?' used':'')+(row.lead?' lead':'')
      b.textContent=label(p,row)
      if(options.actions)b.insertAdjacentHTML('afterbegin',icon(({greet:'hand',signal:'eye',care:'heart',agreement:'key',scare:'bolt'})[row.tags[0]]))
      if(row.id==='life-chat')b.onclick=e=>{
        e.stopPropagation()
        input.value=''
        buttons.get('daily').click()
      }
      list.append(b)
    }
    if(!list.children.length)list.textContent=word('noResults')
    list.scrollTop=0
    scrollMark()
  }
  for(const k of ['all',...groups]){
    const b=document.createElement('button')
    b.textContent=word(k);b.dataset.group=k
    if(k==='scare'||rows.some(r=>r.lead&&r.tags.includes(k))&&k!=='recent')b.className='unread'
    b.onclick=()=>{
      group=k
      draw()
      b.scrollIntoView({block:'nearest',inline:'nearest'})
    }
    bar.append(b);buttons.set(k,b)
  }
  function search(){
    group=input.value.trim()?'all':groups[0]
    bar.scrollTop=bar.scrollLeft=0
    draw()
  }
  input.oninput=search
  clear.onclick=()=>{input.value='';search();input.focus()}
  input.onkeydown=e=>{
    if(e.isComposing||e.keyCode===229){e.stopPropagation();return}
    if(e.key==='Escape'&&input.value){e.preventDefault();e.stopPropagation();clear.click()}
    if(e.key==='Enter'||e.key==='ArrowDown'){e.preventDefault();list.querySelector('button')?.focus()}
  }
  bar.onwheel=e=>{if(bar.scrollWidth>bar.clientWidth&&e.deltaY){bar.scrollLeft+=e.deltaY;e.preventDefault()}}
  list.onscroll=scrollMark
  draw()
  return inventory
}
