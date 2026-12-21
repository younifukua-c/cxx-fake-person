import {hazards} from '../core/weather.js'
import {canPay} from '../core/provisions.js'
import {sum,pick} from './paper.js'

export function warning(s){
  if(!s.weather)return ''
  const rule=hazards[s.weather.id]
  if(s.weather.prepared)return '<div class="forecast safe">'+rule.name+'　·　已做好准备</div>'
  return '<div class="forecast"><b>今夜　／　'+rule.name+'</b><p>'+rule.forecast+'</p>'+
    pick('prepare',rule.action+'　'+sum(rule.cost),'','action',canPay(s,rule.cost)?'':'缺少材料')+'</div>'
}
export function impact(h){
  if(!h)return ''
  const rule=hazards[h.id]
  return '<p class="muted">'+(h.prepared?rule.averted:rule.result)+'</p>'
}
