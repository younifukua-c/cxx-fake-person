import {members,goods,plots,jobs,jobIssue,canPay,condition,traders,price} from '../core/provisions.js'
import {skills} from '../core/skills.js'
import {msg} from '../languages.js'
import {art,title,pick,svg,sum,who,vitals,t} from './paper.js'

export const reasons={absent:'成员不在庄园',cell:'只有一个留置位，不能留置自己',plot:'须先开辟对应地块',skill:'未掌握这项技能',tired:'精力不足，先休息',crew:'选择一至三人同行',guard:'监督需要至少两人',late:'天太晚了，明早再出发',ammo:'仓库里没有子弹',exhausted:'这片区域今天已搜过',invalid:'无法出发'}
const peopleList=(s,id)=>'<div class="crew">'+members(s).map(k=>pick('person '+k,who(s,k),'',k===id?'chosen':'')).join('')+'</div>'
const conditionLine=p=>'<div class="gauges">'+vitals(p)+'</div><p class="muted">行动效率 '+Math.round(condition(p)*100)+'%　·　'+(condition(p)<1?'身体虚弱，行走和采集变慢':'状态良好')+'</p>'
const item=(k,n)=>'<span class="item">'+svg(goods[k].icon)+t(k,goods[k].name)+'<b>× '+n+'</b></span>'
export function inventory(s,id,playerId){
  const p=s.people[id]
  const supply=Object.entries(s.stock).filter(([k])=>k!=='cash').map(([k,n])=>'<div class="goodsRow">'+item(k,n)+'<small>'+goods[k].use+'</small></div>').join('')
  const actions=[['food','进食','full'],['water','喝水','water'],['med','包扎','health']].map(([k,label,v])=>{
    if(k==='water'&&id===playerId){
      const held=s.life.drinking.cups.find(c=>c.holder===id)
      return pick('cup quick',msg(held?.dirty&&held.user!==id?'cup.wash':held?.ml?'cup.drink':'cup.quench'),'cup','action')+
        pick('cup',msg(held?'cup.held':'cup.supply'),'drop','action')
    }
    return pick('feed '+k,label+'　−1',goods[k].icon,'action',!s.stock[k]?'已用完':p[v]===100?'已经满了':'')
  }).join('')
  return '<div class="pageSplit"><div>'+title('01　 /　 SUPPLIES','物资仓库',sum({cash:s.stock.cash}))+supply+
    (s.clock?'<p class="muted">座钟已上弦，屋里能看见时间。</p>':s.stock.clock?pick('install','给座钟上弦','clock','solid'):'<p class="muted">柜台旁的抽屉里也许有一座旧钟。</p>')+'</div><div>'+
    title('02　 /　 RATIONS','分配补给')+peopleList(s,id)+conditionLine(p)+'<div class="flow">'+actions+'</div><hr>'+
    pick('ration',p.rations?'夜间配给已开启':'夜间配给已关闭',p.rations?'check':'ban','action')+
    '<p class="muted">开启后，夜间按需领取至多一份口粮和一份净水。饱食或水分耗尽会损失生命。补给按住户顺序发放。</p></div></div>'
}
export function roster(s,id){
  const p=s.people[id]
  const desc=Object.keys(p.skills||{}).map(k=>skills[k].label+' '+p.skills[k]).join('　')||'暂无专长'
  const staff=members(s).map(k=>{
    const person=s.people[k],job=jobs[person.job]
    return pick('person '+k,who(s,k)+'<small>'+job.name+'　·　精力 '+Math.round(person.energy)+'</small>',job.icon,'row '+(k===id?'chosen':''))
  }).join('')
  const choices=Object.entries(jobs).filter(([k])=>id!=='zhou'||k!=='isolate').map(([k,j])=>{
    const why=reasons[jobIssue(s,id,k)]
    return pick('job '+k,j.name+'<small>'+(why||j.desc)+'</small>',j.icon,'row '+(k===p.job?'chosen':''),why)
  }).join('')
  return '<div class="pageSplit"><div>'+title('01　 /　 HOUSEHOLD','庄园住户','每夜劳动消耗 14 精力，守夜消耗 22。休息恢复 68。岗位会沿用到下一夜，可随时改派。')+staff+'<hr><p class="muted">同岗可协作。守夜者会赶去救人。单独留置可阻止一人外出和参与夜间事件，仍需供给食水。精力不足会自动换回休息。</p></div><div>'+
    title('02　 /　 DUTY',who(s,id),desc)+(id!=='zhou'&&p.job!=='isolate'?pick('interview '+id,'当面交谈','talk','link'):'')+choices+'</div></div>'
}
export function expansion(s){
  const cards=Object.entries(plots).map(([k,plot])=>{
    const built=s.land.includes(k)
    const workers=members(s).filter(id=>s.people[id].job===plot.post).map(id=>who(s,id))
    return '<div class="plot">'+art(plot.image)+'<h3>'+plot.name+'</h3><p>'+plot.desc+'</p><div class="cost">'+(built?(workers.join('、')||'尚未派工'):sum(plot.cost))+'</div>'+
      (built?pick('page jobs','安排岗位','group','action'):pick('build '+k,canPay(s,plot.cost)?plot.build:'材料不足','leaf','solid',canPay(s,plot.cost)?'':'材料不足'))+'</div>'
  }).join('')
  return title('ESTATE　 /　 0'+s.land.length+' OF 03','开拓庄园',sum({wood:s.stock.wood,seed:s.stock.seed,hen:s.stock.hen,cash:s.stock.cash}))+'<div class="plots">'+cards+'</div>'
}
export function trading(s){
  if(!s.trader)return '<div class="feature">'+art('veil')+'<div>'+title('TRADING POST','门廊空着','山路今天没有通车。明天再留意门口，商队不会连续两天失约。')+pick('page warehouse','清点库存','crate','action')+'</div></div>'
  const trader=traders[s.trader.id]
  const rows=Object.entries(s.trader.stock).map(([k,n])=>{
    const amount=s.stock[k],cost=price(s,k,true)
    return '<div class="market">'+item(k,amount)+'<small>余 '+n+'</small>'+pick('buy '+k,'买 '+cost,'','action',!n?'售罄':s.stock.cash<cost?'余额不足':'')+pick('sell '+k,'卖 '+price(s,k,false),'','action',amount?'':'没有存货')+'</div>'
  }).join('')
  return '<div class="pageSplit trade"><div>'+art(trader.image)+title('CARAVAN　 /　 0'+(s.trader.id+1),trader.name,trader.text)+'</div><div>'+title('SUPPLY EXCHANGE','以物易钱',sum({cash:s.stock.cash})+'　每次交易一件')+rows+'</div></div>'
}
