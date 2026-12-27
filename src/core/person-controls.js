import {profiles} from './catalog.js'
import {attributes,motives,careers,proportions} from './nature.js'
import {refreshAge} from './life-years.js'
import {skills} from './skills.js'
import {adjust,opinion,affinity} from './relationships.js'
import {clothesLoad} from './clothing-weather.js'
import {condition,energyReserve} from './provisions.js'
import {capEnergy,energyLimit} from './stamina.js'

// The same live fields feed the read-only personal sheet and the local
// control panel. No debug copy is kept in parallel with simulation state.
const bodyLabels={
  health:'生命',energy:'精力',full:'饱食度',water:'水分',sleepiness:'困意',fatigue:'身体疲劳',
  bladder:'尿意',bowel:'便意',cleanliness:'清洁度',endurance:'耐力',tolerance:'忍耐力'
}
const social={mood:'心情',strain:'压力'}
const digestion={liquidLoad:'待吸收水量',foodLoad:'待消化食物'}
const opinions={trust:'信任',resentment:'怨气',affinity:'亲近'}
const jobs=Object.fromEntries(Object.entries(careers).map(([id,c])=>[id,c.label]))
const motivesAndHabits={...motives,laziness:'懒散',tread:'落脚轻重'}
const minimum={health:1,energy:energyReserve}
const meter=(key,group,label,value,min=0,max=100)=>({key,group,label,min,max,step:1,value:Math.round(value)})
function present(s,p){
  // Character IDs repeat across games. applyNature binds a fresh skills
  // object to both this actor and this saved resident, including on load.
  const stats=s?.people?.[p?.id]
  return !!p?.nature?.skills&&stats?.profile===p.profileId&&stats?.skills===p.nature.skills
}

export function bodyControls(s,p){
  if(!present(s,p))return []
  const stats=s.people[p.id]
  const rows=[]
  for(const [key,label] of Object.entries(bodyLabels)){
    if(Number.isFinite(stats[key]))rows.push(meter(key,'身体',label,stats[key],minimum[key],key==='energy'?energyLimit(stats):100))
  }
  const cloth=stats.clothing??p.clothing??{}
  rows.push(
    meter('surface','衣物','表面湿度',(cloth.surface??0)*100),
    meter('lining','衣物','内层湿度',(cloth.lining??0)*100),
    meter('dryness','衣物','整件干燥度',100*(1-clothesLoad({clothing:cloth})))
  )
  return rows
}

export function personControls(s,p){
  const rows=bodyControls(s,p)
  if(!rows.length)return rows
  const stats=s.people[p.id],n=p.nature
  for(const [key,label] of Object.entries(digestion))rows.push(meter(key,'身体',label,stats[key]??0))
  for(const [key,{label,min,max}] of Object.entries(proportions)){
    rows.push({...meter(key,'体型',label,n[key]??100,min,max),unit:'%'})
  }
  rows.push(
    meter('iq','能力','智力 IQ',n.iq,50,150),
    meter('looks','能力','容貌',n.looks),
    meter('age','能力','年龄',n.age,8,95),
    {key:'career',group:'能力',label:'职业经历',options:jobs,value:n.career}
  )
  for(const [key,label] of Object.entries(attributes))rows.push(meter(key,'能力',label,n[key]))
  for(const [key,label] of Object.entries(motivesAndHabits))rows.push(meter(key,'性格习惯',label,n[key]))
  for(const [key,label] of Object.entries(social))rows.push({...meter(key,'情绪',label,stats[key]),logOnCommit:true})
  for(const [key,item] of Object.entries(skills))rows.push(meter('skill-'+key,'技能',item.label,n.skills[key]||0,0,5))
  for(const [id,other] of Object.entries(s.people)){
    if(id===p.id)continue
    const who=profiles[other.profile].identity.name
    const view=opinion(s,p,{id})
    for(const [key,label] of Object.entries(opinions)){
      const value=key==='affinity'?affinity(s,p,{id}):view[key]
      rows.push({...meter(key+'-'+id,'关系',who+' · '+label,value),logOnCommit:true})
    }
  }
  return rows
}

function tune(s,p,stats,key,value){
  const edit=stats.tuning??={}
  if(Object.hasOwn(attributes,key)){
    const {years,training,temperament}=p.nature.parts[key]
    edit[key]=value-50-years-training-temperament
  }else if(key.startsWith('skill-'))(edit.skills??={})[key.slice(6)]=value
  else edit[key]=value
  if(key==='age')edit.ageDay=s.day
  refreshAge(s,p)
}

// Keep the clothing reference shared with the renderer. An overall
// dryness change sets both layers; adjusting one layer leaves the other
// untouched and subsequent rain or evaporation works normally.
function moisture(p,stats,key,value){
  const cloth=p.clothing=stats.clothing??={surface:0,lining:0}
  if(key==='dryness')cloth.surface=cloth.lining=1-value/100
  else cloth[key]=value/100
}

export function setPersonControl(s,p,key,raw){
  if(!present(s,p))return false
  const stats=s.people[p.id]
  const row=personControls(s,p).find(item=>item.key===key)
  if(!row||stats.alive===false)return false
  if(row.options){
    if(typeof raw!=='string'||!Object.hasOwn(row.options,raw))return false
    tune(s,p,stats,key,raw)
    return true
  }
  if(typeof raw!=='number'&&(typeof raw!=='string'||!raw.trim()))return false
  if(!Number.isFinite(Number(raw)))return false
  const value=Math.min(row.max,Math.max(row.min,Math.round(Number(raw))))
  const [relation,other]=key.split('-')
  if(Object.hasOwn(bodyLabels,key)||Object.hasOwn(digestion,key)){
    stats[key]=value
    if(key==='endurance'){
      delete stats.trainingOverflow
      capEnergy(stats)
    }
    p.condition=condition(stats)
  }else if(key==='surface'||key==='lining'||key==='dryness')moisture(p,stats,key,value)
  else if(Object.hasOwn(social,key))adjust(s,p,'tuned',{[key]:value-stats[key]})
  else if(Object.hasOwn(opinions,relation)){
    adjust(s,p,'tuned',{[relation]:value-row.value},{id:other})
  }else tune(s,p,stats,key,value)
  return true
}
