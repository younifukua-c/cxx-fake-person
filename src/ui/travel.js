import {places,pursuits,members} from '../core/provisions.js'
import {tripIssue} from '../core/expeditions.js'
import {art,title,pick,sum,who,svg} from './paper.js'
import {reasons} from './operations.js'

export function expedition(s,plan){
  const {region,task,crew,mode}=plan
  const area=places[region],focus=pursuits[task]
  const points=Object.entries(places).map(([k,r])=>'<div class="pin" style="left:'+r.x+'%;top:'+r.y+'%">'+pick('area '+k,r.name,s.explored.includes(k)?'check':'map',k===region?'chosen':'')+'</div>').join('')
  const tasks=Object.entries(pursuits).map(([k,p])=>pick('focus '+k,p.name+(k===area.best?' ✦':''),p.icon,task===k?'chosen':'')).join('')
  const team=members(s).map(k=>pick('join '+k,who(s,k)+' · '+Math.round(s.people[k].energy),crew.includes(k)?'check':'',crew.includes(k)?'chosen':'',s.people[k].job==='isolate'?'已留置':'')).join('')
  const issue=s.guest==='waiting'?'':reasons[tripIssue(s,region,task,crew,mode)]
  return '<div class="chart"><div class="terrain">'+points+'<span>雾松庄园</span></div><div class="routePanel">'+
    title('FIELD MAP　 /　 0'+(1+Object.keys(places).indexOf(region)),area.name,area.desc)+
    '<div class="eyebrow">行动重心　 ·　 ✦ 当地优势</div><div class="crew">'+tasks+'</div>'+
    '<p class="muted">'+focus.hours+' 小时　精力 −'+focus.effort+(task==='hunt'?'　子弹 −1':'')+'</p>'+
    '<div class="eyebrow">同行者　 /　 精力</div><div class="crew">'+team+'</div>'+
    '<div class="crew">'+pick('mode assist','互相协助','group',mode==='assist'?'chosen':'')+pick('mode guard','相互监督','eye',mode==='guard'?'chosen':'')+'</div>'+
    '<p class="muted">'+(issue||(mode==='assist'?'同行者增加收获，物资可能丢失。':'降低受伤风险，防止有人私藏物资。'))+'</p>'+
    pick('venture',s.guest==='waiting'?'出发前先答复来客':'前往'+area.name,'walk','solid',issue)+'</div></div>'
}
export function field(s,plan){
  const area=places[plan.region],focus=pursuits[plan.task]
  const target=area.choices[Object.keys(pursuits).indexOf(plan.task)]
  const verbs={search:['只取身边的物资','撬开深处的箱子'],hunt:['顺风口蹲守','跟着蹄印进林'],chop:['收集干燥的枝条','深入陡坡伐木']}
  const [light,heavy]=verbs[plan.task]
  const manual=plan.crew.includes('zhou')&&area.best===plan.task?
    pick('practice','亲自'+focus.verb+'<small>亲手操作　·　争取额外收获</small>',focus.icon,'row chosen'):''
  return '<div class="feature">'+art(area.image)+'<div>'+title('FIELD NOTES　 /　 '+area.name,target,plan.crew.map(k=>who(s,k)).join('、')+'　·　'+focus.name)+
    '<p>'+area.desc+'</p>'+manual+pick('gather steady',light+'<small>常规收获</small>',focus.icon,'row')+pick('gather risk',heavy+'<small>收获增加　·　额外消耗 7 精力，领队可能受伤</small>','bolt','row')+pick('page map','调整路线','back','link')+'</div></div>'
}
export function returning(s,r){
  const bonds=(r.bonds||[]).map(({first,second,from,to})=>
    '<div class="tripBond">'+who(s,first)+'、'+who(s,second)+'　亲近 '+from+' → '+to+' <b>+'+(to-from)+'</b></div>').join('')
  const note=[r.wound?who(s,r.crew[0])+'擦伤了，生命 −18。':'',r.lost?'背篓轻了不少。有人趁你没注意时动过东西。':'',r.caught?'同伴在回程前发现私藏的东西，物资全数追回。':'',r.task==='hunt'?'消耗了 1 发子弹。':''].join('')
  return '<div class="feature">'+art(places[r.region].image)+'<div>'+title('RETURN　 /　 '+places[r.region].name,'带回庄园',r.crew.map(k=>who(s,k)).join('、'))+
    '<div class="haul">'+sum(r.amount)+'</div>'+bonds+'<p>'+note+'</p>'+pick('page warehouse','查看仓库','crate','solid')+pick('close','回到屋内','back','link')+'</div></div>'
}
