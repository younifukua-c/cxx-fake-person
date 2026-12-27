import {pick,day,svg,t,m} from './paper.js'
import {updateBodyMeters} from './body-meters.js'
import {msg} from '../languages.js'
import {displaySettings} from './display-settings.js'
import {members} from '../core/provisions.js'
import {sceneClock} from '../core/environment-preview.js'
import {inventory,roster,expansion,trading} from './operations.js'
import {workPage} from './fieldwork.js'
import {expedition,field,returning} from './travel.js'
import {nightPlan,morning,logbook,ending,evidence} from './reports.js'

export const tabs={
  map:['地图','compass','M'],warehouse:['仓库','crate','I'],plots:['拓地','leaf'],
  trade:['交易','scale'],log:['记录','list','L']
}
export const hotkeys=Object.fromEntries(Object.entries(tabs).filter(([,tab])=>tab[2])
  .map(([page,[,,key]])=>['Key'+key,page]))
const nav=(s,selected)=>Object.entries(tabs).map(([key,[name,icon]])=>
  pick('page '+key,t('dock.'+key,name),icon,selected===key?'chosen':key==='trade'&&s.trader?'available':'')).join('')
export function dock(s,hero){
  const bar=document.getElementById('dock')
  const available=String(!!s.trader)
  if(bar.dataset.trader!==available){
    bar.dataset.trader=available
    bar.innerHTML=nav(s)
    for(const item of bar.children){
      const key=tabs[item.dataset.cmd.slice(5)][2]
      if(!key)continue
      item.setAttribute('aria-keyshortcuts',key)
      item.insertAdjacentHTML('beforeend','<kbd aria-hidden="true">'+key+'</kbd>')
    }
  }
  updateBodyMeters(document.getElementById('vitals'),s.people[hero?.id??'zhou'],hero?.wind)
  document.getElementById('phaseLabel').textContent=day(s,sceneClock(s))
  document.getElementById('time').hidden=!s.clock
  for(const [id,key,n] of [['food','rice',s.stock.food],['cash','coin',s.stock.cash],['population','group',members(s).length+'/6']]){
    document.getElementById(id).innerHTML=svg(key)+n
  }
}
function pausePage(s,muted,page){
  const confirm=page==='confirm',settings=page==='settings'
  const prompt=settings?displaySettings(muted)+pick('page pause',msg('front.back'),'back','row'):
    confirm?'<p class="warn">'+m('confirmText','重新开始会替换自动存档，收藏册与手动存档保留。')+'</p>'+pick('restart',m('restartConfirm','确认重新开始'),'refresh','solid')+pick('page pause',m('cancel','取消'),'back','link'):
    pick('close',m('resume','继续游戏'),'play','row')+pick('save',m('save','手动保存'),'save','row')+pick('book',m('album','收藏册'),'book','row')+
    pick('page settings',t('options'),'adjust','row')+pick('confirm',m('restart','重新开始'),'refresh','row')+pick('home',m('home','保存并回到标题'),'back','row')
  const shortcuts=m('keysHelp','地图 M　仓库 I　记录 L　收藏册 B').split('　')
    .map(k=>'<span>'+k.replace(/ ([MILB])$/,' <kbd>$1</kbd>')+'</span>').join('')
  return '<div class="pageSplit pauseLayout"><div class="pauseNav">'+
    '<h2>'+(settings?t('options'):confirm?m('restart','重新开始'):msg('pause'))+'</h2>'+
    '<div class="pauseStamp">'+day(s)+'<span>#'+s.seed+'</span></div>'+prompt+'</div>'+
    '<div class="pauseGuide"><h2>'+m('guide','生存手记')+'</h2>'+
    '<p>'+m('walkHelp','点击地面走动。夜里按住 Shift，移动鼠标转向。暗处只能看到近旁的身影。')+'</p>'+
    '<p>'+m('watchHelp','点人或按 T 交谈，E 观察，拖动和滚轮看细节。Q 答复来客，放行后可以复查。')+'</p>'+
    '<p class="pauseKeys">'+shortcuts+'</p>'+
    '<p>'+m('playHelp')+'</p>'+
    '<p class="muted">'+m('saveHelp','游戏会自动保存进度。读档回到大厅，走动与未结束的动作不续播。')+'</p></div></div>'
}
export function campaignPage(s,view,muted){
  const {page,id,plan,current,report}=view
  const pages={
    map:()=>expedition(s,plan,view.playerId),work:()=>workPage(plan,view.work),field:()=>field(s,plan),return:()=>returning(s,report),
    jobs:()=>roster(s,id,view.playerId),warehouse:()=>inventory(s,id,view.playerId),plots:()=>expansion(s),trade:()=>trading(s),
    night:()=>nightPlan(s,view.night),morning:()=>morning(s,current),log:()=>logbook(s),case:()=>evidence(s,current),
    end:()=>ending(s),pause:()=>pausePage(s,muted,page),confirm:()=>pausePage(s,muted,page),settings:()=>pausePage(s,muted,page)
  }
  const modal=['end','pause','settings','confirm','morning','field','work','return','jobs','night'].includes(page)
  return '<section class="folioBody">'+(page==='end'?'':pick('close','<span>'+msg('place.close')+'</span>','close','closePage'))+
    (modal?'':'<div class="pages"><div class="tabbar">'+nav(s,page==='case'?'log':page)+pick('book',m('book','收藏'),'book')+'</div>')+
    '<div class="content">'+pages[page]()+'</div>'+(modal?'':'</div>')+'</section>'
}
