import {loadSlot} from './library.js'
import {toggleBook,reading} from './archive.js'
import {unlockAudio,fx} from '../ambience.js'
import {pick,time,t} from './paper.js'
import {msg} from '../languages.js'
import {displaySettings,isSetting,changeSetting} from './display-settings.js'
import {wordmark,titleArt} from './title-art.js'
import {$} from './controls.js'

const label=id=>msg('front.'+id)
const playable=slot=>slot&&!slot.estate.ending
const stamp=({estate:s})=>label('day').replace('{n}',s.day)+'　'+time(s.minute)
const keys=(key,caption)=>'<span><kbd>'+key+'</kbd>'+label(caption)+'</span>'
const mainKey=id=>id==='survival'?
  pick(id,'<span>'+label('survival')+'</span><small>'+label('coming')+'</small>','','future',label('coming')):
  pick(id,'<span>'+t(({book:'album',settings:'options'})[id]||id)+'</span>')

function continuation(records,last){
  if(!last)return ''
  const alternate=playable(records.manual)&&last!==records.manual
  return '<div class="savedTime">'+(alternate?label('auto')+'　':'')+stamp(last)+
    (alternate?pick('manual',label('manual')+'　'+stamp(records.manual),'save'):'')+'</div>'
}

export function titleScreen(muted=false){
  const cover=$('#cover'),scene=$('#opening')
  const records={auto:loadSlot('auto'),manual:loadSlot('manual')}
  const last=Object.values(records).find(playable)
  let page='main',translating=false
  document.body.dataset.view='title'
  cover.hidden=false
  const ids=[...(last?['continue']:[]),'new','survival','book','settings']
  cover.innerHTML='<div class="coverPanel"></div><div class="entryKeys"></div>'
  cover.style.setProperty('--count',ids.length)
  const panel=cover.querySelector('.coverPanel'),art=titleArt(cover,ids)
  const buttons=()=>[...panel.querySelectorAll('button:enabled,[data-look-speed]')]
  function mark(button,focus=false){
    if(!button||button.disabled||!panel.contains(button))return
    const current=panel.querySelector('[data-selected]')
    if(current!==button){
      if(current)delete current.dataset.selected
      button.dataset.selected=''
      if(page==='main'){
        const id=button.dataset.cmd==='manual'?'continue':button.dataset.cmd
        panel.querySelector('.glowTrack').style.setProperty('--index',ids.indexOf(id))
        art.select(id)
      }
    }
    if(focus)button.focus({preventScroll:true})
  }
  function show(which,selected,keyboard=false){
    page=which
    scene.dataset.shot=cover.dataset.page=which
    const back=pick('back',label('back'),'back','returnRow')
    let content
    if(page==='main'){
      content=wordmark()+'<nav class="mainMenu">'+ids.map(mainKey).join('')+'<i class="glowTrack"></i></nav>'+
        continuation(records,last)
    }else{
      art.select('')
      if(page==='new'){
        content='<div class="moment"><div>'+label('where')+'</div><h2>'+label('chapter')+'</h2>'+
          '<div>'+label('date')+'</div>'+(playable(records.auto)?'<p class="warn">'+label('warning')+'</p>':'')+'</div>'+
          pick('enter','<i></i><span>'+label('go')+'</span>','','gateKey')+back
      }else{
        content='<h2>'+t('options')+'</h2>'+displaySettings(muted)+back
      }
    }
    const change=panel.dataset.menu!==which
    panel.dataset.menu=which
    panel.classList.toggle('subpage',which!=='main')
    panel.innerHTML=content
    if(which==='settings')for(const b of buttons()){
      if(b.querySelector('[data-on]'))b.setAttribute('aria-pressed',b.querySelector('small').dataset.on)
    }
    cover.querySelector('.entryKeys').innerHTML=keys('↑ ↓','select')+keys('Enter','confirm')+(which==='main'?
      '<div class="entryDate">'+label('where')+'<i></i>'+label('date')+'</div>':keys('Esc','back'))
    mark(buttons().find(b=>b.dataset.cmd===selected)??buttons()[0],keyboard)
    if(change&&!document.body.classList.contains('still')&&!matchMedia('(prefers-reduced-motion:reduce)').matches){
      panel.getAnimations().forEach(animation=>animation.cancel())
      panel.animate([{opacity:.3},{opacity:1}],{duration:190,easing:'ease-out'})
    }
  }
  show('main')
  return new Promise(resolve=>{
    const events=new AbortController(),options={signal:events.signal}
    function book(){
      toggleBook(panel.querySelector('[data-cmd=book]'))
      cover.inert=reading()
      if(reading()){$('#album .closePage')?.focus({preventScroll:true});art.select('')}
      else mark(panel.querySelector('[data-cmd=book]'),true)
    }
    function press(e){
      if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing||translating)return
      if(e.target.matches?.('[data-look-speed]')&&['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return
      const keyboard=cover.hasAttribute('data-keyboard')
      if(['ArrowDown','ArrowUp','ArrowLeft','ArrowRight','Home','End','Tab'].includes(e.key))cover.dataset.keyboard=''
      if(reading()){
        if(e.code==='Escape'||e.code==='KeyB'){e.preventDefault();book()}
        return
      }
      const list=buttons()
      const active=list.includes(document.activeElement)&&keyboard?
        document.activeElement:panel.querySelector('[data-selected]')
      const i=list.indexOf(active)
      if(page==='main'&&((active?.dataset.cmd==='continue'&&e.key==='ArrowDown')||
        (active?.dataset.cmd==='manual'&&e.key==='ArrowUp'))){
        const target=list.find(b=>b.dataset.cmd===(e.key==='ArrowDown'?'manual':'continue'))
        if(target){e.preventDefault();mark(target,true);return}
      }
      if(page==='settings'&&['ArrowLeft','ArrowRight'].includes(e.key)&&isSetting(active?.dataset.cmd)){
        e.preventDefault()
        if(!e.repeat)active.click()
        return
      }
      if(e.key==='Escape'&&page!=='main'){e.preventDefault();show('main',page,true)}
      if(e.code==='KeyB'&&!e.repeat){e.preventDefault();book()}
      if(['Enter',' '].includes(e.key)){
        e.preventDefault()
        if(!e.repeat)active?.click()
      }
      if(['ArrowDown','ArrowUp','ArrowLeft','ArrowRight','Home','End'].includes(e.key)){
        e.preventDefault()
        const next=e.key==='Home'?0:e.key==='End'?list.length-1:(i+list.length+(['ArrowUp','ArrowLeft'].includes(e.key)?-1:1))%list.length
        mark(list[next],true)
      }
    }
    document.addEventListener('keydown',press,options)
    $('#album').addEventListener('albumclosed',()=>{
      cover.inert=false
      const cmd=panel.querySelector('[data-selected]')?.dataset.cmd
      if(page==='main')art.select(cmd==='manual'?'continue':cmd)
    },options)
    cover.addEventListener('pointerdown',e=>{
      const button=e.target.closest('button')
      if(!button)return
      mark(button)
      art.press(true)
    },options)
    for(const event of ['pointerup','pointercancel','blur'])window.addEventListener(event,()=>art.press(false),options)
    cover.addEventListener('focusin',e=>mark(e.target.closest('button,[data-look-speed]')),options)
    let hovered,bounds
    for(const event of ['resize','blur'])window.addEventListener(event,()=>{
      hovered=null
      art.point(0,0)
    },options)
    cover.addEventListener('pointerleave',()=>{hovered=null;art.point(0,0);art.press(false)},options)
    cover.addEventListener('pointermove',e=>{
      const button=e.target.closest('button')
      if(!button||button.disabled)return
      const prop=page==='main'&&button.parentElement.classList.contains('mainMenu')
      if(prop&&button!==hovered){
        bounds=button.getBoundingClientRect()
        hovered=button
      }
      if(cover.hasAttribute('data-keyboard'))delete cover.dataset.keyboard
      if(!button.hasAttribute('data-selected'))mark(button)
      if(prop)art.point((e.clientX-bounds.left)/bounds.width-.5,(e.clientY-bounds.top)/bounds.height-.5)
    },options)
    document.addEventListener('fullscreenchange',()=>{if(!translating&&page==='settings')show(page,'full')},options)
    cover.addEventListener('click',async e=>{
      const button=e.target.closest('button')
      if(!button||button.disabled||translating)return
      const id=button.dataset.cmd
      unlockAudio()
      if(isSetting(id)){
        translating=true
        try{
          muted=await changeSetting(id,muted)
          show(page,id,!e.detail)
          fx('tick')
        }finally{translating=false}
        return
      }
      if(['continue','manual','enter'].includes(id)||id==='new'&&!playable(records.auto)){
        const save=id==='enter'||id==='new'?null:id==='continue'?last:records[id]
        events.abort()
        art.dispose()
        cover.inert=true
        cover.dataset.page='depart'
        fx('page')
        resolve({save,muted})
        return
      }
      if(id==='book')return book()
      fx('tick')
      if(id==='back')show('main',page,!e.detail)
      else if(['settings','new'].includes(id))show(id,null,!e.detail)
      else show(page,id,!e.detail)
    },options)
  })
}
