import {pick,day,title,svg,vitals} from './paper.js'
import {members} from '../core/provisions.js'
import {inventory,roster,expansion,trading} from './operations.js'
import {workPage} from './fieldwork.js'
import {expedition,field,returning} from './travel.js'
import {nightPlan,morning,logbook,ending,evidence} from './reports.js'

export const tabs={
  map:['地图','compass'],warehouse:['仓库','crate'],jobs:['岗位','group'],plots:['拓地','leaf'],
  trade:['交易','scale'],log:['记录','list'],night:['过夜','moon']
}
const nav=(s,selected)=>Object.entries(tabs).map(([key,[name,icon]])=>
  pick('page '+key,name,icon,selected===key?'chosen':key==='trade'&&s.trader?'available':'')).join('')
export function dock(s){
  const bar=document.getElementById('dock')
  const available=String(!!s.trader)
  if(bar.dataset.trader!==available){
    bar.dataset.trader=available
    bar.innerHTML=nav(s)
  }
  bar.querySelector('[data-cmd="page night"]').classList.toggle('storm',!!s.weather&&!s.weather.prepared)
  document.getElementById('vitals').innerHTML=vitals(s.people.zhou)
  document.getElementById('phaseLabel').textContent=day(s)
  document.getElementById('time').hidden=!s.clock
  for(const [id,key,n] of [['food','rice',s.stock.food],['cash','coin',s.stock.cash],['population','group',members(s).length+'/6']]){
    document.getElementById(id).innerHTML=svg(key)+n
  }
}
function pausePage(s,muted,confirm){
  const prompt=confirm?'<p class="warn">重新开始会替换自动存档，收藏册与手动存档保留。</p>'+pick('restart','确认重新开始','refresh','solid')+pick('page pause','取消','back','link'):
    pick('close','继续游戏','play','row')+pick('save','手动保存','save','row')+pick('book','收藏册','book','row')+
    pick('sound',muted?'开启声音':'关闭声音',muted?'mute':'sound','row')+pick('full','切换全屏','expand','row')+pick('confirm','重新开始','refresh','row')+pick('home','保存并回到标题','back','row')
  return '<div class="pageSplit"><div>'+title('PINEVEIL　 /　 '+s.seed,day(s))+prompt+'</div><div>'+title('FIELD GUIDE','生存手记')+
    '<p>点击地面走动。夜里按住 Shift，移动鼠标转向。暗处只能看到近旁的身影。</p><p>点人或按 T 交谈，E 观察，拖动和滚轮看细节。Q 答复来客，放行后可以复查。</p><p>地图 M　仓库 I　岗位 J　收藏册 B</p><p>白天可派队搜索。先让家人吃饱、喝水，再安排守夜。第七天起可以选择撤离。</p><p class="muted">游戏会自动保存进度。读档回到大厅，走动与未结束的动作不续播。</p></div></div>'
}
export function campaignPage(s,view,muted){
  const {page,id,plan,current,report}=view
  const pages={
    map:()=>expedition(s,plan),work:()=>workPage(plan,view.work),field:()=>field(s,plan),return:()=>returning(s,report),
    jobs:()=>roster(s,id),warehouse:()=>inventory(s,id,view.playerId),plots:()=>expansion(s),trade:()=>trading(s),
    night:()=>nightPlan(s),morning:()=>morning(s,current),log:()=>logbook(s),case:()=>evidence(s,current),
    end:()=>ending(s),pause:()=>pausePage(s,muted,false),confirm:()=>pausePage(s,muted,true)
  }
  const modal=['end','pause','confirm','morning','field','work','return'].includes(page)
  return '<section class="folioBody">'+(page==='end'?'':pick('close','','close','closePage'))+
    (modal?'':'<div class="pages"><div class="tabbar">'+nav(s,page==='case'?'log':page)+pick('book','收藏','book')+'</div>')+
    '<div class="content">'+pages[page]()+'</div>'+(modal?'':'</div>')+'</section>'
}
