import {nightSchedule} from '../core/night-schedule.js'
import {morningMinute} from '../core/provisions.js'
import {m,pick,time} from './paper.js'

const span=(a,b)=>time(a)+'–'+time(b)
function hours(slot){
  const {start,finish,bedAt,minutes,until,job,missed}=slot
  const work=finish>start?m('job.'+job)+' '+span(start,finish)+' · ':missed?m('shiftMissed')+' · ':''
  return work+(minutes?m('bedHours')+' '+span(bedAt,until):m('awakeUntil')+' '+time(until))
}
export function nightChoices(s,order){
  if(!order)return ''
  const slot=nightSchedule(s,'zhou',morningMinute(s),order)
  const choice=(key,enabled)=>pick('tonight '+key,(order[key]?'✓ ':'○ ')+m('plan.'+key),'',
    order[key]?'action':'link',enabled?'':m('notAvailable'))
  return '<div data-night-choices>'+choice('food',order.available)+choice('water',order.available)+
    choice('sleep',order.canSleep)+'<p>'+hours(slot)+
    (slot.food||slot.water?' · '+m('supperTime')+' '+span(slot.mealAt,slot.mealAt+15):'')+'</p></div>'
}
export function nightSummary(slot){
  if(!slot)return ''
  const meals=[slot.ate?m('hadFood')+' '+slot.ate+'/3':m('noFoodTaken'),slot.drank?m('hadWater'):m('noDrinkTaken')]
  const table=slot.ate||slot.drank?span(slot.mealAt,slot.mealAt+15)+' · ':''
  return '<p data-night-report>'+m('myNight')+' · '+hours(slot)+'<br>'+table+meals.join(' · ')+'</p>'
}
