import {msg} from '../languages.js'
import {displayName} from './dialogue.js'
import {portraitRow} from '../render/woodcut-portrait.js'

const word=k=>msg('book.'+k)
const pictures=new WeakMap()
export function forgetPortrait(p){pictures.delete(p)}

// A canvas cannot be in two panels at once. Cache one pass per actor and
// renderer, then copy its pixels to the currently open card.
export function identityCard(p,photo){
  const card=document.createElement('div')
  card.className='identityCard'
  card.innerHTML=`<button class="identityImage" aria-label="${word('photo')}" aria-expanded="false"></button>
    <strong></strong><div class="photoModes">
    <button data-photo="mini">2.5D</button><button data-photo="detail">3D</button>
    <button data-photo="both">${word('compare')}</button></div><output></output>`
  card.querySelector('strong').textContent=displayName(p)
  const frame=card.querySelector('.identityImage'),buttons=card.querySelectorAll('[data-photo]')
  const status=card.querySelector('output')
  const fallback=portraitRow(p.profile.appearance.model)
  if(fallback!=null)frame.style.setProperty('--row',fallback*100/3+'%')
  const cache=pictures.get(p)||new Map()
  pictures.set(p,cache)
  let ticket=0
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
        if(!cache.has(type))cache.set(type,photo(type))
        const shot=await cache.get(type)
        if(rev!==ticket||!card.isConnected)return
        if(!shot&&type==='mini'&&fallback!=null)continue
        if(!shot)throw Error('Missing '+type+' portrait')
        const copy=document.createElement('canvas')
        copy.width=shot.width;copy.height=shot.height
        copy.getContext('2d').drawImage(shot,0,0)
        img.append(copy)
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
    if(mode){
      card.classList.remove('enlarged')
      render(mode)
    }else if(e.target.closest('.identityImage'))card.classList.toggle('enlarged')
    frame.setAttribute('aria-expanded',card.classList.contains('enlarged'))
  })
  render('mini')
  return card
}
