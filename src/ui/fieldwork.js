import {places} from '../core/provisions.js'
import {art,pick,title,sum} from './paper.js'

const instructions={
  hunt:['林间伏击','鹿停下来喝水了。等指针进入金色区域，再扣动扳机。','开枪'],
  chop:['顺着木纹','等指针划过金色区域，顺纹落斧。每次命中多带回一份木材。','落斧'],
  search:['断桥下的货箱','水位还在涨，来得及多翻两处。','翻找']
}
export function workPage(plan,trial){
  const [label,tip,verb]=instructions[plan.task]
  const {taps,rounds,spread}=trial
  const boxes=plan.task==='search'
  const loot=trial.reward()
  const track='<div class="timing" style="--target:'+100*trial.target()+'%;--width:'+spread*200+'%"><i></i><b></b></div>'
  const line=Array.from({length:rounds},(_,i)=>'<span class="cut">'+(i>=taps.length?'·':taps[i]?'✓':'×')+'</span>').join('')
  const packs=['帆布包','急救箱','铁皮箱'].map((v,i)=>pick('mark '+i,v,'crate','action',taps.includes(i)?'已搜过':'')).join('')
  const controls=boxes?'<div class="crew">'+packs+'</div>':line+track+pick('mark',verb,plan.task==='hunt'?'aim':'axe','solid')
  const result=loot?'<p>额外收获</p><div class="haul">'+(sum(loot)||'没赶上，仍可带回常规收获。')+'</div>'+pick('gather steady','收工回庄园','walk','solid'):controls
  return '<div class="feature">'+art(places[plan.region].image)+'<div>'+title('FIELDWORK　 /　 '+taps.length+' OF '+rounds,label,tip)+
    result+(loot?'':pick('gather steady','交给队伍完成','group','link'))+'</div></div>'
}
export function cursorPosition(container){
  const rail=container.querySelector('.timing')
  if(!rail)return
  const r=rail.getBoundingClientRect(),cursor=rail.querySelector('b').getBoundingClientRect()
  return Math.max(0,Math.min(1,(cursor.x+cursor.width/2-r.x)/r.width))
}
