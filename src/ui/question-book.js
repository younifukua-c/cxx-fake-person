import {choicesFor,orders} from '../core/conversation.js'
import {msg,promptFor} from '../languages.js'
import {displayName} from './dialogue.js'
import {portraitRow} from '../render/woodcut-portrait.js'
import {icon} from '../icons.js'

export const word=k=>msg('book.'+k)
export function label(p,row){
  return row.topic?promptFor(p,row.topic):word(row.task?'seen.'+row.task:row.key)
}
function tokens(p,row){
  const hints=[...row.tags,row.key]
  if(row.topic==='work')hints.push('work')
  if(['radio','tv'].includes(row.key))hints.push('media')
  if(['screen','contact','caught','black','secondPhone'].includes(row.topic))hints.push('phone')
  const aliases=hints.filter(Boolean).map(k=>msg('book.hint.'+k,' ')).join(' ')
  return [label(p,row),...row.tags.map(word),aliases].join(' ').normalize('NFKC').toLowerCase()
}
const pictures=new WeakMap()
function photoCard(card,p,photo){
  const frame=card.querySelector('.identityImage'),buttons=card.querySelectorAll('[data-photo]')
  const status=card.querySelector('output')
  const fallback=portraitRow(p.profile.appearance.model)
  frame.style.setProperty('--row',fallback*100/3+'%')
  let ticket=0
  const cache=pictures.get(p)||new Map()
  pictures.set(p,cache)
  async function render(mode){
    const rev=++ticket
    for(const b of buttons)b.setAttribute('aria-pressed',b.dataset.photo===mode)
    card.dataset.mode=mode
    status.textContent=''
    const types=mode==='both'?['mini','detail']:[mode]
    frame.replaceChildren()
    for(const type of types){
      const img=document.createElement('span')
      img.dataset.type=type==='detail'?'3D':'2.5D'
      frame.append(img)
      if(type==='detail'&&!cache.has(type))status.textContent=word('loading')
      try{
        if(type==='detail'&&!cache.has(type))cache.set(type,photo(type))
        const shot=await (type==='detail'?cache.get(type):photo(type))
        if(rev!==ticket||!card.isConnected)return
        // 版画风格直接显示对应的头像图集行。
        if(!shot&&type==='mini'&&fallback!=null)continue
        if(!shot)throw Error('Missing '+type+' portrait')
        img.append(shot)
        status.textContent=''
      }catch(e){
        cache.delete(type)
        if(rev===ticket)status.textContent=word('failed')
        console.warn(e)
      }
    }
  }
  card.addEventListener('click',e=>{
    const mode=e.target.closest('[data-photo]')?.dataset.photo
    if(mode)render(mode)
    if(e.target.closest('.identityImage'))card.classList.toggle('enlarged')
  })
  render('mini')
}

// Only a row has a game command. Searching, opening a photograph, browsing
// the tabs and reading history never dispatch an interaction.
export function showBook(root,s,hero,p,options,photo){
  const rows=choicesFor(s,hero,p,options)
  const name=displayName(p)
  const groups=orders.filter(g=>rows.some(row=>row.tags.includes(g)))
  const inventory=new Map(rows.map(row=>[row.id,row]))
  root.hidden=false
  root.dataset.book=options.room?'room':'inspect'
  root.innerHTML=`<div class="bookSheet">
    <div class="brassClip"></div>
    <div class="bookHead"><strong></strong><button data-do="notes">${word('history')}</button><button data-do="close" aria-label="${word('close')}">${icon('close')}</button></div>
    <label class="bookSearch"><i></i><input type="search" autocomplete="off" placeholder="${word('search')}" aria-label="${word('search')}"><button aria-label="${word('clear')}" hidden>×</button></label>
    <div class="bookTabs"></div><div class="bookList"></div>
    <div class="bookTail"><i></i></div>
  </div>`
  root.querySelector('strong').textContent=name
  const sheet=root.querySelector('.bookSheet')
  if(options.room){
    const card=document.createElement('div')
    card.className='identityCard'
    card.innerHTML=`<button class="identityImage" aria-label="${word('photo')}"></button><b></b>
      <div class="photoModes"><button data-photo="mini">2.5D</button><button data-photo="detail">3D</button><button data-photo="both">${word('compare')}</button></div><output></output>`
    card.querySelector('b').textContent=name
    root.append(card)
    photoCard(card,p,photo)
  }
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
    if(rows.some(r=>r.lead&&r.tags.includes(k))&&k!=='recent')b.className='unread'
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
