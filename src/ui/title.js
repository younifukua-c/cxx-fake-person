import {loadSlot} from './library.js'
import {toggleBook,reading} from './archive.js'
import {unlockAudio,toggleMute,fx} from '../ambience.js'
import {pick,day,title,t} from './paper.js'

export function titleScreen(){
  const cover=document.getElementById('cover')
  cover.hidden=false
  document.getElementById('opening').hidden=true
  document.body.dataset.view='title'
  const auto=loadSlot('auto'),manual=loadSlot('manual')
  const last=auto&&!auto.estate.ending?auto:manual&&!manual.estate.ending?manual:null
  let muted=false,page='main'
  cover.innerHTML='<div class="rainfield"></div><div class="light"></div><div class="coverPanel"></div><div class="edition"><span>雾松林区　 /　 北桥封锁带</span>　　2050　·　10</div>'
  const panel=cover.querySelector('.coverPanel')
  function show(which){
    page=which
    const back=pick('back','返回','back')
    let content
    if(page==='main'){
      const start=last?pick('continue',t('continue','继续游戏')+'<small>'+day(last.estate)+'</small>','play','primaryCover'):''
      content='<div class="crest"><img src="/mark.svg" alt=""></div><h1>雾松庄园</h1><div class="roman">PINEVEIL MANOR</div><div class="mainMenu">'+start+
        pick('new',t('new','新的故事'),last?'refresh':'play',last?'':'primaryCover')+
        pick('load',t('saves','游戏记录'),'save')+pick('book',t('album','收藏册'),'book')+
        pick('settings',t('options','游戏设置'),'adjust')+'</div>'
    }else if(page==='load'){
      content=title('FIELD LOG','游戏记录')+[['auto','自动存档',auto],['manual','手动存档',manual]].map(([slot,label,data])=>
        pick(slot,label+'<small>'+(data?day(data.estate)+(data.estate.ending?'　已结束':''):'空白')+'</small>','save','',data&&!data.estate.ending?'':'没有可读取的记录')).join('')+back
    }else if(page==='new'){
      content=title('OCTOBER　 /　 2050','断桥之夜')+'<p>病毒暴发后的第九十天。<br>洪水冲垮了北桥，山口的撤离车第七天才到。<br>父亲在擦枪，母亲还在厨房。门外又响起了敲门声。</p><p>你是周野。谁能进来，得由你决定。</p>'+
        (auto&&!auto.estate.ending?'<p class="warn">开始会覆盖自动存档，手动存档和收藏保留。</p>':'')+pick('enter','走向门廊','walk','primaryCover')+back
    }else{
      content=title('OPTIONS','游戏设置')+pick('sound',muted?'开启环境音':'关闭环境音',muted?'mute':'sound')+
        pick('full',document.fullscreenElement?'退出全屏':'进入全屏','expand')+pick('motion',document.body.classList.contains('still')?'开启界面动效':'减少界面动效','adjust')+back
    }
    panel.classList.toggle('subpage',which!=='main')
    panel.innerHTML=content
  }
  show('main')
  return new Promise(resolve=>{
    function press(e){
      if(reading()){
        if(['Escape','KeyB'].includes(e.code))toggleBook()
        return
      }
      const list=[...panel.querySelectorAll('button:enabled')]
      const i=list.indexOf(document.activeElement)
      if(e.key==='Escape')show('main')
      if(e.code==='KeyB')toggleBook()
      if(e.key==='Enter'&&i<0){e.preventDefault();list[0]?.click()}
      if(['ArrowDown','ArrowUp'].includes(e.key)){
        e.preventDefault();list[(i+list.length+(e.key==='ArrowUp'?-1:1))%list.length].focus()
      }
    }
    document.addEventListener('keydown',press)
    cover.onclick=e=>{
      const id=e.target.closest('button')?.dataset.cmd
      if(!id)return
      unlockAudio()
      if(['continue','auto','manual','enter'].includes(id)){
        document.removeEventListener('keydown',press);cover.onclick=null
        panel.innerHTML=title('PINEVEIL MANOR','雨幕渐起')+'<p>正在点亮门灯……</p>'
        fx('page');resolve({save:id==='enter'?null:id==='continue'?last:loadSlot(id),muted});return
      }
      if(id==='book')return toggleBook()
      fx('tick')
      if(id==='sound')muted=toggleMute()
      if(id==='full'){
        const p=document.fullscreenElement?document.exitFullscreen():document.getElementById('game').requestFullscreen()
        p.then(()=>show(page)).catch(()=>{});return
      }
      if(id==='motion')document.body.classList.toggle('still')
      show(id==='back'?'main':['settings','new','load'].includes(id)?id:page)
    }
  })
}
