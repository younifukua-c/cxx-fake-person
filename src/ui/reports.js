import {nightChoices,nightSummary} from './night-routine.js'
import {warning,impact} from './weather.js'
import {hazards} from '../core/weather.js'
import {examineScene} from './findings.js'
import {members,rooms,jobs,goods,places,pursuits,rationShortfall} from '../core/provisions.js'
import archive from '../stories/archive.json' with {type:'json'}
import {art,title,pick,sum,who,time,svg,m,t} from './paper.js'

const soles={block:'方块纹',wave:'波浪纹',unknown:'磨损的鞋纹'}
const noises={help:'一声急促的呼救',steps:'脚步声',glass:'玻璃碎裂声',gun:'一声枪响',crash:'重物倒地的闷响'}
const summary={quiet:'无人失踪',damage:'仓库遭到破坏',counter:'有人开枪反击',missing:'有人没有回来',hurt:'有人遇袭受伤'}
const place=k=>m('room.'+k,rooms[k][0])
const sound=k=>m('noise.'+k,noises[k])
const outcome=k=>m('outcome.'+k,summary[k])
const tread=k=>m('sole.'+k,soles[k])
const duty=k=>m('job.'+k,jobs[k].name)
const night=n=>m('nightNo','第 {n} 夜').replace('{n}',n)
export const hear=e=>(e.gain<.2?m('far','很远处，'):e.gain<.52?m('behindWall','隔着墙，'):m('near','近处，'))+sound(e.type)
export function nightPlan(s,order){
  const shortage=rationShortfall(s,order)
  const warningLine=Object.keys(shortage).length?
    '<p class="warn" data-ration-gap>'+m('rationGap')+' '+sum(shortage)+'</p>':''
  const roster=members(s).map(id=>'<div class="goodsRow">'+who(s,id)+'<small>'+duty(s.people[id].job)+'　·　'+(s.people[id].rations?m('fed','配给开启'):m('unfed','无配给'))+'</small></div>').join('')
  const watch=s.people.zhou.job==='watch'?'<p>'+m('watchHelpNight','今晚守在哪里？守住卧室可以及时救援，守住仓库能保全物资。')+'</p><div class="crew">'+
    ['bed','store','hall'].map(k=>pick('watch '+k,place(k),'eye',k===s.watch?'chosen':'')).join('')+'</div>':''
  return '<div class="feature">'+art('veil')+'<div>'+title(m('heading.night').replace('{day}',s.day),m('nightfall','夜幕降临'),sum({food:s.stock.food,water:s.stock.water,ammo:s.stock.ammo}))+roster+
    nightChoices(s,order)+
    warningLine+warning(s)+watch+pick('sleep',m('sleep','度过这一夜'),'moon','solid')+
    (s.minute<1200?pick('evening',m('evening','等到入夜，回屋走动'),'clock','link'):'')+(s.day>=7?pick('depart',m('depart','搭上撤离车，结束旅程'),'flag','action'):'')+'</div></div>'
}
function finding(s,c){
  const note=c.outcome==='damage'?(c.amount===0?m('savedGoods','值守的人及时赶到，物资都还在。'):c.loss?m('loss','少了 {n} 份{item}。').replace('{n}',c.amount).replace('{item}',m('item.'+c.loss,goods[c.loss].name)):m('emptyStore','仓库原本已经空了。')):
    c.dead?who(s,c.dead)+m('silent','不再回应点名。'):c.victim?who(s,c.victim)+m('injured','受了伤。'):m('allHere','屋里的人都还在。')
  return '<h3>'+outcome(c.outcome)+'</h3><p>'+note+(c.outcome==='quiet'?'':m('traces',' {room}里留下了痕迹。').replace('{room}',place(c.place)))+'</p>'
}
export function morning(s,c){
  const made=c.lines.map(row=>'<p>'+who(s,row.id)+'　'+(row.starved?m('starved','因饥渴倒下'):row.missed?m('missedWork','缺少材料或体力，未完成工作'):duty(row.job)+'　'+sum(row.amount))+'</p>').join('')
  const balance=Object.keys(c.delta||{}).length?'<div class="balance">'+m('balance','净收支　')+sum(c.delta,true)+'</div>':''
  const scene=c.outcome==='quiet'&&s.land.includes('well')?'well':'interior'
  return '<div class="pageSplit morning"><div>'+art(scene,'daybreak')+title(m('heading.morning').replace('{day}',s.day),m('morning','雨后的清晨'),m('rollCall','第 {n} 天　·　{count} 人应答').replace('{n}',s.day).replace('{count}',members(s).length))+finding(s,c)+
    '<p class="muted">'+(c.heard.map(hear).join(m('stop','。'))||m('noSound','你没有听见异响。'))+'</p><div class="morningActions">'+(c.outcome==='quiet'?'':pick('case '+c.day,m('review','核对当晚口供'),'list','action'))+pick('close',m('newDay','开始新的一天'),'walk','solid')+'</div></div><div>'+
    title(m('heading.inventory'),m('stocks','清晨库存'),sum({food:s.stock.food,water:s.stock.water,wood:s.stock.wood}))+balance+nightSummary(c.routine)+(made||'<p>'+m('noOutput','没有额外产出。')+'</p>')+impact(c.weather)+warning(s)+
    '<p>'+(s.trader?m('arrived','门廊传来车轮声。商人到了。'):m('noTrade','雨水淹了山路，今天没有商队。'))+'</p><p>'+(s.day>=7?m('busHere','山口撤离车已抵达，可在过夜前撤离。'):m('busSoon','山口撤离车还有 {n} 天到达。').replace('{n}',7-s.day))+'</p></div></div>'
}
function statement(s,c,id,a){
  if(!a.asked)return '<small>'+m('noRecord','未记录')+'</small>'
  const seen=a.seen.map(k=>who(s,k)).join(m('comma','、'))
  const tone=s.people[id].courage>.7?m('clear','我记得很清楚。'):s.people[id].courage<.25?m('thunder','我还以为是打雷，'):''
  const first='“'+m('wasAt','我当时在{room}。').replace('{room}',place(a.place))+
    (seen?m('alsoSaw','我还看到了{seen}。').replace('{seen}',seen):'')+
    (a.sound?tone+m('heard','我听见了{sound}。').replace('{sound}',sound(a.sound)):m('quiet','没听到别的。'))+'”'
  const repeat=(a.repeat===a.place?m('repeat','我说了，我就在{room}。'):m('recall','不对，我想起来了，我是在{room}。')).replace('{room}',place(a.repeat))
  const shoe=!c.examined?'':a.tread?'<div class="sample">'+svg('eye')+m('soleLabel',' 鞋底　·　')+tread(a.tread)+'</div>':
    members(s).includes(id)?pick('compare '+id,m('compare','核对鞋底纹路'),'eye','link'):''
  return '<p>'+first+'</p>'+shoe+(a.asked>=2?'<p>“'+repeat+'”</p>':'')+(a.asked>2?'<small>'+m('enough','对方已经不愿再回答。')+'</small>':'')
}
export function evidence(s,c){
  if(!c)return title(m('heading.inquiry'),m('noCase','尚无事件'),m('caseHelp','发生异常后，可在这里分别询问幸存者。'))
  const testimony=Object.entries(c.accounts).map(([id,a])=>'<div class="statement"><b>'+who(s,id)+'</b>'+statement(s,c,id,a)+(a.asked<3&&members(s).includes(id)?pick('question '+id,a.asked?m('again','再问一次'):m('where','当时你在哪儿？'),'talk','link'):'')+'</div>').join('')
  return '<div class="pageSplit"><div>'+title(m('heading.case').replace('{day}',c.day),night(c.day),c.clock?time(c.time):m('lateTime','凌晨　·　没有准确记录'))+finding(s,c)+
    c.heard.map(e=>'<p class="muted">'+hear(e)+'</p>').join('')+(c.examined?
      '<div class="trace"><b>'+m('site','现场　／　')+place(c.place)+'</b><p>'+examineScene(c)+'</p><p>'+m('prints','地上有一行新鲜的{sole}脚印。').replace('{sole}',tread(c.track))+(c.traces>1?m('morePrints','旁边还叠着别人的脚印。'):'')+'</p></div>':
      pick('inspectScene',m('inspect','检查')+place(c.place),'eye','action'))+'<hr>'+pick('page log',m('allLogs','查看所有记录'),'list','link')+'</div><div>'+title(m('heading.statements'),m('statements','分别询问'))+(testimony||'<p>'+m('nobody','暂时没有可以询问的人。')+'</p>')+'</div></div>'
}
export function logbook(s){
  const text={refuse:'拒绝留宿',admit:'旅客入住　+90 钱币',supply:'在木箱里找到口粮',deal:'与商队交易',build:'开拓地块'}
  // Departures belong to the simulation. Only the keeper's own decisions go in the logbook.
  const entries=s.journal.filter(r=>r.kind!=='leave')
  const journal=entries.map(r=>'<div class="goodsRow"><small>'+m('dayNo','第 {n} 天').replace('{n}',r.day)+'</small>'+(r.kind==='prepare'?m('preparedFor','应对')+m('hazard.'+r.hazard,hazards[r.hazard].name):r.kind==='night'?outcome(r.outcome)+nightSummary(s.cases.find(c=>c.day===r.day)?.routine):r.kind==='trip'?m('place.'+r.region,places[r.region].name)+' · '+m('task.'+r.task,pursuits[r.task].name):m('log.'+r.kind,text[r.kind]))+(r.amount?sum(r.amount,true):'')+'</div>').join('')
  return '<div class="pageSplit"><div>'+title(m('heading.logbook'),m('journal','庄园日志'))+(journal||m('emptyLog','雨还没停。第一笔记录要从哪里开始？'))+'</div><div>'+title(m('heading.inquiries'),m('cases','夜间事件'),m('caseTip','分别询问当晚在场者，留意时间和地点。'))+
    (s.cases.filter(c=>c.outcome!=='quiet').map(c=>pick('case '+c.day,night(c.day)+'　·　'+outcome(c.outcome),'eye','row')).join('')||m('noCases','暂无异常事件'))+'</div></div>'
}
export function ending(s){
  const [label,text,image]=archive.endings.entries[s.ending]
  return '<div class="feature">'+art(image)+'<div>'+title(m('heading.epilogue').replace('{day}',s.day),t('entry.'+s.ending,label),t('detail.'+s.ending,text))+
    Object.entries(s.people).filter(([,p])=>p.home).map(([id,p])=>'<p>'+who(s,id)+'　·　'+(p.traits.map(k=>archive.anomaly.entries[k]&&t('entry.'+k,archive.anomaly.entries[k][0])).join(m('comma','、'))||m('human','普通人'))+'</p>').join('')+
    pick('book',m('openBook','打开收藏册'),'book','action')+pick('home',m('goTitle','回到标题'),'back','solid')+'</div></div>'
}
