import {hazards} from '../core/weather.js'
import {canPay} from '../core/provisions.js'
import {sum,pick,m} from './paper.js'

export function warning(s){
  if(!s.weather)return ''
  const rule=hazards[s.weather.id]
  if(s.weather.prepared)return '<div class="forecast safe">'+m('hazard.'+s.weather.id,rule.name)+'　·　'+m('ready','已做好准备')+'</div>'
  return '<div class="forecast"><b>'+m('tonight','今夜　／　')+m('hazard.'+s.weather.id,rule.name)+'</b><p>'+m('forecast.'+s.weather.id,rule.forecast)+'</p>'+
    pick('prepare',m('prepare.'+s.weather.id,rule.action)+'　'+sum(rule.cost),'','action',canPay(s,rule.cost)?'':m('shortWeather','缺少材料'))+'</div>'
}
export function impact(h){
  if(!h)return ''
  const rule=hazards[h.id]
  return '<p class="muted">'+(m((h.prepared?'averted.':'impact.')+h.id,h.prepared?rule.averted:rule.result))+'</p>'
}
