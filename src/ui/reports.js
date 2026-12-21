import {warning,impact} from './weather.js'
import {hazards} from '../core/weather.js'
import {examineScene} from './findings.js'
import {members,rooms,jobs,goods,places,pursuits} from '../core/provisions.js'
import archive from '../stories/archive.json' with {type:'json'}
import {art,title,pick,sum,who,time,svg} from './paper.js'

const soles={block:'方块纹',wave:'波浪纹',unknown:'磨损的鞋纹'}
const noises={help:'一声急促的呼救',steps:'脚步声',glass:'玻璃碎裂声',gun:'一声枪响',crash:'重物倒地的闷响'}
const summary={quiet:'无人失踪',damage:'仓库遭到破坏',counter:'有人开枪反击',missing:'有人没有回来',hurt:'有人遇袭受伤'}
export const hear=e=>(e.gain<.2?'很远处，':e.gain<.52?'隔着墙，':'近处，')+noises[e.type]
export function nightPlan(s){
  const roster=members(s).map(id=>'<div class="goodsRow">'+who(s,id)+'<small>'+jobs[s.people[id].job].name+'　·　'+(s.people[id].rations?'配给开启':'无配给')+'</small></div>').join('')
  const waiting=s.guest==='waiting'
  const watch=s.people.zhou.job==='watch'?'<p>今晚守在哪里？守住卧室可以及时救援，守住仓库能保全物资。</p><div class="crew">'+
    ['bed','store','hall'].map(k=>pick('watch '+k,rooms[k][0],'eye',k===s.watch?'chosen':'')).join('')+'</div>':''
  return '<div class="feature">'+art('veil')+'<div>'+title('NIGHT　 /　 '+s.day,'夜幕降临',sum({food:s.stock.food,water:s.stock.water,ammo:s.stock.ammo}))+roster+
    '<p>'+(waiting?'门外的旅客还在等答复。':s.people.zhou.job==='rest'?'睡着后只能听见附近的动静。留一个人守夜，也许能救下同伴。':'你今晚有值守任务，无法充分休息。夜间活动会消耗补给。')+'</p>'+
    warning(s)+watch+(waiting?pick('decide','回到门廊答复','key','solid'):pick('sleep','度过这一夜','moon','solid'))+
    (!waiting&&s.minute<1200?pick('evening','等到入夜，回屋走动','clock','link'):'')+pick('page jobs','调整岗位','group','link')+(s.day>=7?pick('depart','搭上撤离车，结束旅程','flag','action'):'')+'</div></div>'
}
function finding(s,c){
  const note=c.outcome==='damage'?(c.amount===0?'值守的人及时赶到，物资都还在。':c.loss?'少了 '+c.amount+' 份'+goods[c.loss].name+'。':'仓库原本已经空了。'):
    c.dead?who(s,c.dead)+'不再回应点名。':c.victim?who(s,c.victim)+'受了伤。':'屋里的人都还在。'
  return '<h3>'+summary[c.outcome]+'</h3><p>'+note+(c.outcome==='quiet'?'':' '+rooms[c.place][0]+'里留下了痕迹。')+'</p>'
}
export function morning(s,c){
  const made=c.lines.map(row=>'<p>'+who(s,row.id)+'　'+(row.starved?'因饥渴倒下':row.missed?'缺少材料或体力，未完成工作':jobs[row.job].name+'　'+sum(row.amount))+'</p>').join('')
  const balance=Object.keys(c.delta||{}).length?'<div class="balance">净收支　'+sum(c.delta,true)+'</div>':''
  const scene=c.outcome==='quiet'&&s.land.includes('well')?'well':'interior'
  return '<div class="pageSplit morning"><div>'+art(scene,'daybreak')+title('MORNING　 /　 DAY '+s.day,'雨后的清晨','第 '+s.day+' 天　·　'+members(s).length+' 人应答')+finding(s,c)+
    '<p class="muted">'+(c.heard.map(hear).join('。')||'你没有听见异响。')+'</p><div class="morningActions">'+(c.outcome==='quiet'?'':pick('case '+c.day,'核对当晚口供','list','action'))+pick('close','开始新的一天','walk','solid')+'</div></div><div>'+
    title('INVENTORY','清晨库存',sum({food:s.stock.food,water:s.stock.water,wood:s.stock.wood}))+balance+(made||'<p>没有额外产出。</p>')+impact(c.weather)+warning(s)+
    '<p>'+(s.trader?'门廊传来车轮声。商人到了。':'雨水淹了山路，今天没有商队。')+'</p><p>山口撤离车'+(s.day>=7?'已抵达，可在过夜前撤离。':'还有 '+(7-s.day)+' 天到达。')+'</p></div></div>'
}
function statement(s,c,id,a){
  const place=k=>rooms[k][0]
  if(!a.asked)return '<small>未记录</small>'
  const seen=a.seen.map(k=>who(s,k)).join('、')
  const tone=s.people[id].courage>.7?'我记得很清楚。':s.people[id].courage<.25?'我还以为是打雷，':''
  const first='“我当时在'+place(a.place)+'。'+(seen?'我还看到了'+seen+'。':'')+(a.sound?tone+'我听见了'+noises[a.sound]+'。':'没听到别的。')+'”'
  const repeat=a.repeat===a.place?'我说了，我就在'+place(a.repeat)+'。':'不对，我想起来了，我是在'+place(a.repeat)+'。'
  const shoe=!c.examined?'':a.tread?'<div class="sample">'+svg('eye')+' 鞋底　·　'+soles[a.tread]+'</div>':
    members(s).includes(id)?pick('compare '+id,'核对鞋底纹路','eye','link'):''
  return '<p>'+first+'</p>'+shoe+(a.asked>=2?'<p>“'+repeat+'”</p>':'')+(a.asked>2?'<small>对方已经不愿再回答。</small>':'')
}
export function evidence(s,c){
  if(!c)return title('INQUIRY','尚无事件','发生异常后，可在这里分别询问幸存者。')
  const testimony=Object.entries(c.accounts).map(([id,a])=>'<div class="statement"><b>'+who(s,id)+'</b>'+statement(s,c,id,a)+(a.asked<3&&members(s).includes(id)?pick('question '+id,a.asked?'再问一次':'当时你在哪儿？','talk','link'):'')+'</div>').join('')
  return '<div class="pageSplit"><div>'+title('CASE　 /　 '+c.day,'第 '+c.day+' 夜',c.clock?time(c.time):'凌晨　·　没有准确记录')+finding(s,c)+
    c.heard.map(e=>'<p class="muted">'+hear(e)+'</p>').join('')+(c.examined?
      '<div class="trace"><b>现场　／　'+rooms[c.place][0]+'</b><p>'+examineScene(c)+'</p><p>地上有一行新鲜的'+soles[c.track]+'脚印。'+(c.traces>1?'旁边还叠着别人的脚印。':'')+'</p></div>':
      pick('inspectScene','检查'+rooms[c.place][0],'eye','action'))+'<hr>'+pick('page jobs','安排守夜或单独留置','lock','link')+pick('page log','查看所有记录','list','link')+'</div><div>'+title('STATEMENTS','分别询问')+(testimony||'<p>暂时没有可以询问的人。</p>')+'</div></div>'
}
export function logbook(s){
  const text={leave:'来客离开了',refuse:'拒绝留宿',admit:'旅客入住　+90 钱币',supply:'在木箱里找到口粮',deal:'与商队交易',build:'开拓地块'}
  const journal=s.journal.map(r=>'<div class="goodsRow"><small>第 '+r.day+' 天</small>'+(r.kind==='prepare'?'应对'+hazards[r.hazard].name:r.kind==='night'?summary[r.outcome]:r.kind==='trip'?places[r.region].name+' · '+pursuits[r.task].name:text[r.kind])+(r.amount?sum(r.amount,true):'')+'</div>').join('')
  return '<div class="pageSplit"><div>'+title('LOGBOOK','庄园日志')+(journal||'雨还没停。第一笔记录要从哪里开始？')+'</div><div>'+title('INQUIRIES','夜间事件','分别询问当晚在场者，留意时间和地点。')+
    (s.cases.filter(c=>c.outcome!=='quiet').map(c=>pick('case '+c.day,'第 '+c.day+' 夜　·　'+summary[c.outcome],'eye','row')).join('')||'暂无异常事件')+'</div></div>'
}
export function ending(s){
  const [label,text,image]=archive.endings.entries[s.ending]
  return '<div class="feature">'+art(image)+'<div>'+title('EPILOGUE　 /　 DAY '+s.day,label,text)+
    Object.entries(s.people).filter(([,p])=>p.home).map(([id,p])=>'<p>'+who(s,id)+'　·　'+(p.traits.map(k=>archive.anomaly.entries[k]?.[0]).join('、')||'普通人')+'</p>').join('')+
    pick('book','打开收藏册','book','action')+pick('home','回到标题','back','solid')+'</div></div>'
}
