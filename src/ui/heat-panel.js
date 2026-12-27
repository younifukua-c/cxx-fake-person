import {msg} from '../languages.js'
import {localized} from './localized-view.js'
import {preview,setEnvironment} from '../core/environment-preview.js'
import {dateOn,estateYear,followsCalendar} from '../core/estate-calendar.js'
import {fixtures} from '../core/room.js'
import {sites} from '../core/grounds.js'
import {seasons,setSeason,climate,surface,currentMeal,foodTemperature,portionTemperature} from '../core/temperature.js'
import {availableGear,volunteer,stopService} from '../core/hot-dishes.js'
import {displayName} from './dialogue.js'
import {btn,$} from './controls.js'
import {icon} from '../icons.js'

const text=id=>msg('heat.'+id)
const degrees=v=>v.toFixed(1)+'°'
const label=id=>({
  well:'cup.well',tv:'book.device.tv',radio:'book.device.radio',store:'supplyBox',exit:'latch',
  ledger:'ledger',drawer:'drawer',stove:'stove',kitchen:'kitchen',pantry:'spice.rack',
  basin:'cook.sink',board:'cook.board',fridge:'cook.fridge',hood:'hood.name',
  primaryDoor:'bath.entry',primaryShampoo:'bath.shampoo',primaryGel:'bath.gel',
  primaryTub:'bath.tub',primaryWC:'bath.toilet',familyBasin:'bath.familyBasin',
  river:'yard.river',fishing:'yard.fishing',woodlot:'yard.woodlot'
}[id]||'heat.'+id)
const objects=[...new Set([...fixtures.map(row=>row[0]),'desk','fire','sofa','tea','table','clock',...Object.keys(sites)])]
const stageName={rack:'rack',pot:'lift',table:'carry',return:'return'}

export function heatPanel(s,w,save,soup){
  const hero=w.player.person,root=$('#heatPanel'),chip=$('#heatChip')
  root.innerHTML='<div class="heatTitle"><div><span></span><small></small></div>'+btn('life-heat','×')+'</div>'+
    '<div class="seasons"></div>'+
    '<div class="weatherLine"></div><div class="mealReading"></div><div class="serveOptions"></div>'+
    '<div class="kitReading"></div><div class="heatObjects"><h4></h4><div></div></div>'
  const targets=root.querySelector('.heatObjects div')
  const atmosphere=root.querySelector('.weatherLine'),dish=root.querySelector('.mealReading')
  const kit=root.querySelector('.kitReading'),choices=root.querySelector('.serveOptions')
  const rows=objects.map(id=>{
    const row=document.createElement('div')
    row.innerHTML='<span></span><b></b>'
    targets.append(row)
    return [id,row]
  })
  let last='',options=''
  function serviceOptions(){
    const m=currentMeal(s),job=m?.service
    if(!m||hero.zone!=='hall'||hero.absent||hero.private)return []
    const row=(id,shape,key)=>({id:'serve-'+id,shape,label:text(key),hint:text(m.dish)})
    if(job){
      return job.who===hero.id&&['rack','pot'].includes(job.phase)?[row('cancel','back','cancel')]:[]
    }
    if(m.ready!=null||hero.holding||hero.reserved||hero.transfer)return []
    if(m.volunteer)return [row('cancel','back','cancel')]
    return [row('auto','hand','reserve'),row('towel','towel','towel')]
  }
  function command(key){
    const m=currentMeal(s)
    if(key==='heat')root.hidden=!root.hidden
    else if(key==='kitchen')root.hidden=false
    else if(key.startsWith('season-')){
      const season=key.slice(7)
      if(season!=='auto'&&!seasons.includes(season))return false
      if(preview(s)?.season)setEnvironment(s,'season',null)
      if(setSeason(s,season))save()
    }else if(key.startsWith('serve-')){
      const how=key.slice(6)
      if(how==='cancel'&&m?.service?.who===hero.id&&['rack','pot'].includes(m.service.phase))stopService(w,m)
      else if(!volunteer(s,w,how))return
      save()
    }else return false
    last=''
    update()
    return true
  }
  function update(){
    const m=currentMeal(s),job=m?.service
    const edit=preview(s)
    const now=[Math.floor(s.minute*4),s.day,hero.zone,hero.private,s.life.fire,s.clock,root.hidden,
      edit?.season,edit?.minute,edit?.yard,edit?.hall,edit?.weather,edit?.rain,edit?.humidity,
      m?.began,m?.volunteer,job?.phase,job?.gear,m?.ready,m?.ate.length,hero.serving,hero.heatGear,soup?.owner].join()
    if(now===last)return
    last=now
    const air=climate(s),where=hero.zone==='yard'?'yard':'hall'
    const {month,date}=dateOn(s.day)
    const calendar=text('date').replace('{year}',estateYear(s.day)).replace('{month}',month).replace('{date}',date)
    chip.textContent=month+'/'+date+' '+text(air.season)+' · '+degrees(air[where])+'C'
    chip.title=calendar+' · '+text('title')
    chip.setAttribute('aria-expanded',!root.hidden)
    if(root.hidden)return
    root.querySelector('.heatTitle small').textContent=calendar
    const selected=!edit?.season&&followsCalendar(s.life)?'auto':air.season
    for(const el of root.querySelectorAll('.seasons button'))el.setAttribute('aria-pressed',el.dataset.do==='life-season-'+selected)
    atmosphere.innerHTML=['hall','yard','humidity'].map(k=>'<span>'+text(k)+'<b>'+
      (k==='humidity'?Math.round(air.humidity*100)+'%':degrees(air[k])+'C')+'</b></span>').join('')
    const free=availableGear(w)
    kit.innerHTML=text('kit')+' <b>'+free.filter(id=>id!=='towel').length+'/2</b>　'+text('cloth')+' <b>'+Number(free.includes('towel'))+'/1</b>'
    const markup=serviceOptions().map(row=>btn('life-'+row.id,icon(row.shape)+row.label)).join('')
    if(markup!==options){choices.innerHTML=options=markup}
    if(m){
      const server=w.people[job?.who]?.person
      const phase=job?stageName[job.phase]:m.ready!=null?'served':m.finished!=null?'warm':s.minute<m.began+m.minutes*.3?'cut':'stir'
      const status=phase==='rack'&&job.until<s.minute&&job.until!=null&&!free.length?'wait':phase
      const handling=job?.gear?' · '+text(job.gear==='towel'?'cloth':job.gear):''
      const note=server?displayName(server)+' · ':m.volunteer?text('you')+' · ':''
      dish.innerHTML='<strong>'+text(m.dish)+' <b>'+degrees(foodTemperature(s,m))+'C</b></strong>'+
        '<div>'+note+text(status)+handling+'</div>'+
        (m.ready==null?'<small>'+text('pot')+' '+degrees(surface(s,'pot',air))+'C</small>':
          w.all.filter(p=>p.task==='eat'&&m.ate.includes(p.id)).map(p=>'<small>'+displayName(p)+' · '+text('bowl')+' '+degrees(portionTemperature(s,m,p.id))+'C</small>').join(''))
      if(m.lift?.seen){
        const {gear,contact,who}=m.lift
        const note=document.createElement('small')
        note.textContent=displayName(w.people[who].person)+' · '+text('atLift')+' '+degrees(contact)+'C · '+
          text(gear==='towel'?'cloth':gear||'bare')
        dish.append(note)
      }
    }else if(soup?.owner)dish.textContent=text('soup')+' · '+degrees(soup.temperature)+'C'
    else if(s.day===1&&s.life.simmer!=null)dish.textContent=text('stirSoup')+' · '+degrees(surface(s,'pot',air))+'C'
    else dish.textContent=text('idle')
    for(const [id,row] of rows){
      row.hidden=id==='clock'&&!s.clock
      const value=surface(s,id,air)
      row.lastChild.textContent=degrees(value)+'C'
      row.classList.toggle('hot',value>=48)
    }
  }
  localized(root,()=>{
    root.querySelector('.heatTitle span').textContent=text('title')
    root.querySelector('.heatTitle button').setAttribute('aria-label',msg('place.close'))
    const picker=root.querySelector('.seasons')
    picker.title=text('season')
    picker.innerHTML=['auto',...seasons].map(k=>btn('life-season-'+k,text(k))).join('')
    root.querySelector('.heatObjects h4').textContent=text('surface')
    for(const [id,row] of rows)row.firstChild.textContent=msg(label(id))
    last=''
    update()
  })
  return {command,update,serviceOptions}
}
