import {members,goods,plots,jobs,jobIssue,canPay,condition,traders,price} from '../core/provisions.js'
import {skills} from '../core/skills.js'
import {msg} from '../languages.js'
import {art,title,pick,svg,sum,who,vitals,m} from './paper.js'

const reasons={absent:'成员不在庄园',cell:'只有一个留置位，不能留置自己',plot:'须先开辟对应地块',skill:'未掌握这项技能',tired:'精力不足，先休息',crew:'选择一至三人同行',guard:'监督需要至少两人',late:'天太晚了，明早再出发',ammo:'仓库里没有子弹',exhausted:'这片区域今天已搜过',invalid:'无法出发'}
export const reason=id=>id==='winter'?m('reason.winter'):reasons[id]?m('reason.'+id,reasons[id]):''
const peopleList=(s,id)=>'<div class="crew">'+members(s).map(k=>pick('person '+k,who(s,k),'',k===id?'chosen':'')).join('')+'</div>'
const conditionLine=p=>'<div class="gauges">'+vitals(p)+'</div><p class="muted">'+m('efficiency','行动效率 ')+Math.round(condition(p)*100)+'%　·　'+(condition(p)<1?m('weak','身体虚弱，行走和采集变慢'):m('healthy','状态良好'))+'</p>'
const item=(k,n)=>'<span class="item">'+svg(goods[k].icon)+m('item.'+k,goods[k].name)+'<b>× '+n+'</b></span>'
export function inventory(s,id,playerId){
  const p=s.people[id]
  const supply=Object.entries(s.stock).filter(([k])=>k!=='cash').map(([k,n])=>'<div class="goodsRow">'+item(k,n)+'<small>'+m('use.'+k,goods[k].use)+'</small></div>').join('')
  const actions=[['food','进食','full'],['water','喝水','water'],['med','包扎','health']].map(([k,label,v])=>{
    if(k==='water'&&id===playerId){
      const held=s.life.drinking.cups.find(c=>c.holder===id)
      return held?.ml&&(!held.dirty||held.user===id)&&Math.round(p.water)<100?pick('cup',msg('cup.held'),'cup','action'):''
    }
    return pick('feed '+k,m('give.'+k,label)+'　−1',goods[k].icon,'action',!s.stock[k]?m('empty','已用完'):p[v]===100?m('max','已经满了'):'')
  }).join('')
  return '<div class="pageSplit"><div>'+title('01　 /　 '+m('heading.supplies'),m('supplies','物资仓库'),sum({cash:s.stock.cash}))+supply+
    (s.clock?'<p class="muted">'+m('clockOn','座钟已上弦，屋里能看见时间。')+'</p>':s.stock.clock?pick('install',m('wind','给座钟上弦'),'clock','solid'):'<p class="muted">'+m('clockHint','柜台旁的抽屉里也许有一座旧钟。')+'</p>')+'</div><div>'+
    title('02　 /　 '+m('heading.rations'),m('rations','分配补给'))+peopleList(s,id)+(id===playerId?conditionLine(p):'')+'<div class="flow">'+actions+'</div><hr>'+
    pick('ration',p.rations?m('rationOn','夜间配给已开启'):m('rationOff','夜间配给已关闭'),p.rations?'check':'ban','action')+
    '<p class="muted">'+m('nightRation','开启后，夜间按需领取至多一份口粮和一份净水。饱食或水分耗尽会损失生命。补给按住户顺序发放。')+'</p></div></div>'
}
export function roster(s,id,playerId){
  const p=s.people[id]
  const desc=Object.keys(p.skills||{}).map(k=>m('skill.'+k,skills[k].label)+(id===playerId?' '+p.skills[k]:'')).join('　')||m('untrained','暂无专长')
  const staff=members(s).map(k=>{
    const person=s.people[k],job=jobs[person.job]
    const energy=k===playerId?'　·　'+m('energy','精力 ')+Math.round(person.energy):''
    const release=person.job==='isolate'&&id===playerId?pick('release '+k,m('releaseDuty','解除留置'),'lock','link'):''
    return '<div class="goodsRow">'+svg(job.icon)+who(s,k)+'<small>'+m('job.'+person.job,job.name)+energy+'</small>'+release+'</div>'
  }).join('')
  const choices=Object.entries(jobs).filter(([k])=>id!==playerId||k!=='isolate').map(([k,j])=>{
    const why=reason(jobIssue(s,id,k))
    return pick('job '+k,m('job.'+k,j.name)+'<small>'+(why||m('work.'+k,j.desc))+'</small>',j.icon,'row '+(k===p.job?'chosen':''),why)
  }).join('')
  return '<div class="pageSplit"><div>'+title('01　 /　 '+m('heading.household'),m('residents','庄园住户'),m('costs'))+staff+'<hr><p class="muted">'+m('jobsHelp','同岗可协作。守夜者会赶去救人。单独留置可阻止一人外出和参与夜间事件，仍需供给食水。精力不足会自动换回休息。')+'</p></div><div>'+
    title('02　 /　 '+m('heading.duty'),who(s,id),desc)+choices+'</div></div>'
}
export function expansion(s){
  const cards=Object.entries(plots).map(([k,plot])=>{
    const built=s.land.includes(k)
    const workers=members(s).filter(id=>s.people[id].job===plot.post).map(id=>who(s,id))
    return '<div class="plot">'+art(plot.image)+'<h3>'+m('plot.'+k+'.name',plot.name)+'</h3><p>'+m('plot.'+k+'.desc',plot.desc)+'</p><div class="cost">'+(built?(workers.join(m('comma','、'))||m('vacant','尚未派工')):sum(plot.cost))+'</div>'+
      (built?'':pick('build '+k,canPay(s,plot.cost)?m('plot.'+k+'.build',plot.build):m('short','材料不足'),'leaf','solid',canPay(s,plot.cost)?'':m('short','材料不足')))+'</div>'
  }).join('')
  const number=n=>String(n).padStart(2,'0')
  const heading=m('heading.estate').replace('{count}',number(s.land.length)).replace('{total}',number(Object.keys(plots).length))
  return title(heading,m('land','开拓庄园'),sum({wood:s.stock.wood,seed:s.stock.seed,hen:s.stock.hen,cash:s.stock.cash}))+'<div class="plots">'+cards+'</div>'
}
export function trading(s){
  if(!s.trader)return '<div class="feature">'+art('veil')+'<div>'+title(m('heading.tradingPost'),m('emptyPorch','门廊空着'),m('closedRoad','山路今天没有通车。明天再留意门口，商队不会连续两天失约。'))+pick('page warehouse',m('stock','清点库存'),'crate','action')+'</div></div>'
  const trader=traders[s.trader.id]
  const rows=Object.entries(s.trader.stock).map(([k,n])=>{
    const amount=s.stock[k],cost=price(s,k,true)
    return '<div class="market">'+item(k,amount)+'<small>'+m('left','余 ')+n+'</small>'+pick('buy '+k,m('buy','买 ')+cost,'','action',!n?m('sold','售罄'):s.stock.cash<cost?m('poor','余额不足'):'')+pick('sell '+k,m('sell','卖 ')+price(s,k,false),'','action',amount?'':m('none','没有存货'))+'</div>'
  }).join('')
  return '<div class="pageSplit trade"><div>'+art(trader.image)+title(m('heading.caravan')+'　 /　 0'+(s.trader.id+1),m('vendor.'+s.trader.id,trader.name),m('pitch.'+s.trader.id,trader.text))+'</div><div>'+title(m('heading.exchange'),m('exchange','以物易钱'),sum({cash:s.stock.cash})+m('single','　每次交易一件'))+rows+'</div></div>'
}
