import archive from '../stories/archive.json' with {type:'json'}
import {collection} from './library.js'
import {art,pick,svg,t} from './paper.js'
import {fx} from '../ambience.js'

const book=document.getElementById('album')
let tab='anomaly',focus
export const reading=()=>!book.hidden
export function toggleBook(){
  book.hidden=!book.hidden
  if(!book.hidden){
    document.getElementById('toast').hidden=true
    focus=null;render();fx('page')
  }
}
function render(){
  const known=collection(),part=archive[tab]
  const ids=Object.keys(part.entries)
  const all=Object.values(archive).flatMap(p=>Object.keys(p.entries))
  const count=keys=>keys.filter(k=>known.has(k)).length+' / '+keys.length
  const id=focus??ids.find(k=>known.has(k))??ids[0]
  const unlocked=known.has(id)
  const [name,detail,image]=part.entries[id]
  const categories=Object.entries(archive).map(([k,p])=>pick('tab '+k,t('archive.'+k,p.label)+'<small>'+count(Object.keys(p.entries))+'</small>',p.icon,tab===k?'chosen':'')).join('')
  const entries=ids.map((k,i)=>pick('entry '+k,'<small>0'+(i+1)+'</small>'+(known.has(k)?t('entry.'+k,part.entries[k][0]):'未解锁'),known.has(k)?'':'lock',k===id?'chosen':'')).join('')
  const page=unlocked?art(image)+'<h2>'+t('entry.'+id,name)+'</h2><p>'+t('detail.'+id,detail)+'</p>':
    '<div class="blank">'+svg('lock')+'</div><h2>未解锁</h2><p>留意谈话、现场与每一晚的结果。只有亲历过的内容才会留在册中。</p>'
  book.innerHTML='<section class="folioBody book"><div class="bookTabs"><div class="eyebrow">PINEVEIL　 /　 ARCHIVE</div><h2>收藏册</h2><p>已收录　'+count(all)+'</p>'+categories+'</div><div class="index"><h3>'+part.label+'</h3>'+entries+'</div><div class="sheet">'+page+'<small>雾松庄园　 ／　 档案 0'+(ids.indexOf(id)+1)+'</small></div>'+pick('close','', 'close','closePage')+'</section>'
}
book.addEventListener('click',e=>{
  const command=e.target.closest('button')?.dataset.cmd
  if(!command){if(e.target===book)toggleBook();return}
  const [key,value]=command.split(' ')
  if(key==='close')return toggleBook()
  if(key==='tab'){tab=value;focus=null}
  if(key==='entry')focus=value
  fx('page');render()
})
