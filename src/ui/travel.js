import {places,pursuits,members} from '../core/provisions.js'
import {tripIssue} from '../core/expeditions.js'
import {art,title,pick,sum,who,t,m} from './paper.js'
import {reason} from './operations.js'

export function expedition(s,plan,playerId){
  const {region,task,crew,mode}=plan
  const area=places[region],focus=pursuits[task]
  const points=Object.entries(places).map(([k,r])=>'<div class="pin" style="left:'+r.x+'%;top:'+r.y+'%">'+pick('area '+k,m('place.'+k,r.name),s.explored.includes(k)?'check':'map',k===region?'chosen':'')+'</div>').join('')
  const tasks=Object.entries(pursuits).map(([k,p])=>pick('focus '+k,m('task.'+k,p.name)+(k===area?.best?' ✦':''),p.icon,task===k?'chosen':'')).join('')
  const team=members(s).map(k=>pick('join '+k,who(s,k)+(k===playerId?' · '+Math.round(s.people[k].energy):''),
    crew.includes(k)?'check':'',crew.includes(k)?'chosen':'',s.people[k].job==='isolate'?m('isolated','已留置'):'')).join('')
  const issue=!area?t('pickArea'):!focus?t('pickTask'):s.guest==='waiting'?t('gateFirst'):reason(tripIssue(s,region,task,crew,mode))
  const cost=focus?focus.hours+m('cost',' 小时　精力 −')+focus.effort+(task==='hunt'?m('ammoCost','　子弹 −1'):''):''
  return '<div class="chart"><div class="terrain">'+points+'<span>'+m('manor','雾松庄园')+'</span></div><div class="routePanel">'+
    (area?title(m('heading.fieldMap')+'　 /　 0'+(1+Object.keys(places).indexOf(region)),m('place.'+region,area.name),m('area.'+region,area.desc)):title(m('heading.fieldMap'),t('planTrip'),''))+
    '<div class="eyebrow">'+m('objective','行动重心　 ·　 ✦ 当地优势')+'</div><div class="crew">'+tasks+'</div>'+
    '<p class="muted">'+cost+'</p>'+
    '<div class="eyebrow">'+m('party','同行者　 /　 精力')+'</div><div class="crew">'+team+'</div>'+
    '<div class="crew">'+pick('mode assist',m('assist','互相协助'),'group',mode==='assist'?'chosen':'')+pick('mode guard',m('guard','相互监督'),'eye',mode==='guard'?'chosen':'')+'</div>'+
    '<p class="muted">'+(issue||(mode==='assist'?m('assistHelp','同行者增加收获，物资可能丢失。'):m('guardHelp','降低受伤风险，防止有人私藏物资。')))+'</p>'+
    pick('venture',area&&focus?m('place.'+region,area.name)+' · '+m('task.'+task,focus.name):t('planTrip'),'walk','solid',issue)+'</div></div>'
}
export function field(s,plan){
  const {region,task}=plan,area=places[region],focus=pursuits[task]
  const target=area.choices[Object.keys(pursuits).indexOf(plan.task)]
  const verbs={search:['只取身边的物资','撬开深处的箱子'],hunt:['顺风口蹲守','跟着蹄印进林'],chop:['收集干燥的枝条','深入陡坡伐木']}
  const [light,heavy]=verbs[plan.task]
  const manual=plan.crew.includes('zhou')?
    pick('practice',m('practice.'+task,'亲自'+focus.verb)+'<small>'+m('bonusHelp','亲手操作　·　争取额外收获')+'</small>',focus.icon,'row chosen'):''
  return '<div class="feature">'+art(area.image)+'<div>'+title(m('heading.fieldNotes')+'　 /　 '+m('place.'+region,area.name),m('target.'+region+'.'+task,target),plan.crew.map(k=>who(s,k)).join(m('comma','、'))+'　·　'+m('task.'+task,focus.name))+
    '<p>'+m('area.'+region,area.desc)+'</p>'+manual+pick('gather steady',m('easy.'+task,light)+'<small>'+m('normal','常规收获')+'</small>',focus.icon,'row')+pick('gather risk',m('risk.'+task,heavy)+'<small>'+m('risky','收获增加　·　额外消耗 7 精力，领队可能受伤')+'</small>','bolt','row')+pick('page map',m('route','调整路线'),'back','link')+'</div></div>'
}
export function returning(s,r){
  const note=[r.wound?who(s,r.crew[0])+m('wound','擦伤了，生命 −18。'):'',r.lost?m('lost','背篓轻了不少。有人趁你没注意时动过东西。'):'',r.caught?m('caught','同伴在回程前发现私藏的东西，物资全数追回。'):'',r.task==='hunt'?m('ammoLost','消耗了 1 发子弹。'):''].join('')
  return '<div class="feature">'+art(places[r.region].image)+'<div>'+title(m('heading.return')+'　 /　 '+m('place.'+r.region,places[r.region].name),m('haul','带回庄园'),r.crew.map(k=>who(s,k)).join(m('comma','、')))+
    '<div class="haul">'+sum(r.amount)+'</div><p>'+note+'</p>'+pick('page warehouse',m('checkStores','查看仓库'),'crate','solid')+pick('close',m('backInside','回到屋内'),'back','link')+'</div></div>'
}
