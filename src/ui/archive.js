import archive from '../stories/archive.json' with {type:'json'}
import {collection} from './library.js'
import {art,pick,svg,t,m} from './paper.js'
import {msg} from '../languages.js'
import {fx} from '../ambience.js'
import {openJournal,turnJournal} from './journal-motion.js'

const book=document.getElementById('album')
const tabs=Object.keys(archive)
let tab='anomaly',focus
export const reading=()=>!book.hidden
export function toggleBook(source){
  book.hidden=!book.hidden
  if(book.hidden){
    book.replaceChildren()
    book.dispatchEvent(new Event('albumclosed'))
    return
  }
  document.getElementById('toast').hidden=true
  focus=null
  book.innerHTML='<section class="journal">'+
    '<div class="binding"><div class="leftLeaf"></div><div class="rightLeaf"></div></div>'+
    '<div class="dividers"></div>'+pick('close','<span>'+msg('place.close')+'</span>','close','closePage')+'</section>'
  render()
  openJournal(book.querySelector('.journal'),source)
  fx('page')
}
function render(){
  const known=collection(),part=archive[tab]
  const ids=Object.keys(part.entries)
  const all=Object.values(archive).flatMap(p=>Object.keys(p.entries))
  const count=keys=>keys.filter(k=>known.has(k)).length+' / '+keys.length
  const id=focus??ids.find(k=>known.has(k))??ids[0]
  focus=id
  const unlocked=known.has(id)
  const [name,detail,image]=part.entries[id]
  const dividers=book.querySelector('.dividers')
  dividers.innerHTML=tabs.map(k=>pick('tab '+k,t('archive.'+k,archive[k].label),archive[k].icon,tab===k?'chosen':'')).join('')
  const entries=ids.map((k,i)=>{
    const title=known.has(k)?t('entry.'+k,part.entries[k][0]):m('locked','未解锁')
    return pick('entry '+k,'<small>'+String(i+1).padStart(2,'0')+'</small><span>'+title+'</span>'+
      (known.has(k)?svg('check'):svg('lock')),'',k===id?'chosen':'')
  }).join('')
  const page=unlocked?art(image)+'<h2>'+t('entry.'+id,name)+'</h2><p>'+t('detail.'+id,detail)+'</p>':
    '<div class="engraving"></div><h2>'+m('locked','未解锁')+'</h2><p>'+
    m('discover','留意谈话、现场与每一晚的结果。只有亲历过的内容才会留在册中。')+'</p>'
  book.querySelector('.leftLeaf').innerHTML='<div class="ledgerLine">'+m('album','收藏册')+
    '<span>'+m('collected','已收录　')+count(all)+'</span></div><h2>'+t('archive.'+tab,part.label)+
    '<small>'+count(ids)+'</small></h2><div class="leaves">'+entries+'</div>'
  book.querySelector('.rightLeaf').innerHTML='<div class="pageArt">'+page+'</div>'+
    '<div class="ledgerLine">'+m('archiveLabel','共生　 ／　 档案 0')+(ids.indexOf(id)+1)+
    '<img src="/symbiosis.svg" alt=""></div>'
  for(const b of book.querySelectorAll('.chosen'))b.setAttribute('aria-current','page')
}
function change(key,value,keyboard=false){
  if((key==='entry'?focus:tab)===value)return
  const ids=key==='entry'?Object.keys(archive[tab].entries):tabs
  const reverse=ids.indexOf(value)<ids.indexOf(key==='entry'?focus:tab)
  if(key==='tab'){tab=value;focus=null}
  else focus=value
  fx('page')
  turnJournal(book.querySelector('.binding'),reverse,render)
  if(keyboard)book.querySelector('[data-cmd="'+key+' '+value+'"]')?.focus({preventScroll:true})
}
book.addEventListener('click',e=>{
  const command=e.target.closest('button')?.dataset.cmd
  if(!command){if(e.target===book)toggleBook();return}
  const [key,value]=command.split(' ')
  if(key==='close')return toggleBook()
  change(key,value,!e.detail)
})
document.addEventListener('keydown',e=>{
  if(!reading()||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return
  e.preventDefault()
  e.stopImmediatePropagation()
  const side=e.key==='ArrowRight'||e.key==='ArrowLeft'
  const options=side?Object.keys(archive[tab].entries):tabs
  const index=options.indexOf(side?focus:tab)
  const step=e.key==='ArrowRight'||e.key==='ArrowDown'?1:-1
  change(side?'entry':'tab',options[(index+options.length+step)%options.length],true)
},true)
