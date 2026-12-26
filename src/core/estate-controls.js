import {goods} from './provisions.js'
import {recentActivities} from './leisure.js'
import {lightFire} from './temperature.js'
import {feedLimit,feedStatus,setFeedStock} from './livestock.js'
import {doorAmount,setDoorPosition} from './doorways.js'
import {toiletThreshold} from './body-needs.js'
import {environmentFields,environmentValues,environmentPinned,setEnvironment,resetEnvironment} from './environment-controls.js'
import {personControls,setPersonControl} from './person-controls.js'
import {sceneryControls,setSceneryControl} from './scenery-controls.js'
import {husbandryRows,editHusbandry} from './husbandry-controls.js'

const doors={front:'前门',gate:'庄园铁门',barn:'谷仓门'}
const fodder={hay:'草捆',grain:'碎谷'}
const options={0:'关闭',1:'打开'}
const skyGroups={
  weather:'天气与时间',minute:'天气与时间',season:'天气与时间',rain:'风雨',wind:'风雨',bearing:'风雨',
  yard:'温度与湿度',hall:'温度与湿度',humidity:'温度与湿度',light:'光照与植被',haze:'光照与植被',
  wetness:'温度与湿度',yellow:'光照与植被',loss:'光照与植被'
}
function sky(s){
  const live=environmentValues(s)
  return environmentFields.map(f=>({...f,group:skyGroups[f.key],value:live[f.key],pinned:environmentPinned(s,f.key)}))
}
function supplies(s){
  const food=feedStatus(s.life,s.day)
  const ration=(key,label,value,max,unit)=>({key,label,group:'谷仓饲料',value,min:0,max,step:1,unit,disabled:max===0})
  const rows=[
    ration('hay','草捆总数',food.stock.hay,feedLimit-Number(food.held==='hay'),'捆'),
    ration('loftHay','其中在阁楼',food.loftHay,food.stock.hay,'捆'),
    ration('grain',fodder.grain,food.stock.grain,feedLimit-Number(food.held==='grain'),'份')
  ]
  for(const [id,g] of Object.entries(goods)){
    rows.push({key:'stock-'+id,group:'庄园库存',label:g.name,value:s.stock[id]??0,min:0,
      max:Math.max(s.stock[id]??0,id==='cash'?50000:999),step:1})
  }
  return rows.concat(husbandryRows(s.life))
}
function estate(s,fixtures){
  const gates=Object.entries(doors).map(([key,label])=>({key,label,group:'门扇',options,
    value:doorAmount(s.life,key)>.5?'1':'0'}))
  const fire={key:'hearth',label:'壁炉',group:'炉火',options:{0:'熄灭',1:'点燃'},value:s.life.fire?'1':'0'}
  return [...gates,fire,...sceneryControls(s,fixtures)]
}

export function parameterRows(s,p,fixtures,tab){
  if(tab==='sky')return sky(s)
  if(tab==='person'){
    const rows=personControls(s,p)
    if(s.people[p?.id]?.alive===false)for(const row of rows)row.disabled=true
    return rows
  }
  if(tab==='scene')return estate(s,fixtures)
  if(tab==='stock')return supplies(s)
  return []
}

export function editParameter(s,p,fixtures,tab,key,value){
  if(!s?.life||s.ending)return false
  if(tab==='sky')return key==='reset'?resetEnvironment(s):setEnvironment(s,key,value)
  if(tab==='person')return setPersonControl(s,p,key,value)
  if(tab==='scene'){
    if(key==='hearth'&&Object.hasOwn(options,value)){
      const lit=Number(value)===1
      if(!!s.life.fire!==lit)lightFire(s,lit)
      return true
    }
    if(Object.hasOwn(doors,key))return Object.hasOwn(options,value)&&setDoorPosition(s.life,key,Number(value))
    return setSceneryControl(s,fixtures,key,value)
  }
  if(tab!=='stock'||!['string','number'].includes(typeof value)||!String(value).trim()||!Number.isFinite(+value))return false
  if(key==='loftHay'||Object.hasOwn(fodder,key))return setFeedStock(s.life,s.day,key,+value)
  const row=supplies(s).find(f=>f.key===key)
  if(!row)return false
  if(!key.startsWith('stock-'))return editHusbandry(s.life,row,+value)
  s.stock[key.slice(6)]=Math.max(row.min,Math.min(row.max,Math.round(+value)))
  return true
}

export function parameterNote(s,p,tab,fields){
  if(tab==='person'){
    const stats=s.people[p.id]
    if(!stats.alive)return '已离世 · 仅可查看'
    const state=p.absent?'不在庄园':p.private?'独处中':p.bed?'睡眠中':p.onLoft?'谷仓阁楼':p.zone==='hall'?'室内':'户外'
    const recent=recentActivities(s.life.plan,p.id)
    return state+'　·　如厕阈值 '+toiletThreshold(stats)+'　·　'+(p.walking?p.running?'跑步':'行走':p.profile.identity.name)+
      (recent?'　·　最近 '+recent:'')
  }
  if(tab==='stock'){
    const meal=feedStatus(s.life,s.day)
    return '牛槽 '+meal.hay+' 撮　·　地上 '+meal.grain+' 粒　·　手持 '+(fodder[meal.held]??'无')
  }
  if(tab==='scene')return '门边有人时不能切换。灯具可切回自动。'
  const current=fields??sky(s)
  const value=key=>current.find(f=>f.key===key).value
  const rain=value('rain'),wind=value('wind')
  const frost=value('weather')==='frost'||value('weather')==='natural'&&s.weather?.id==='frost'
  const condition=rain>=80?'暴雨':rain>=55?'大雨':rain>=30?'中雨':rain>0?'小雨':
    frost?'寒潮':value('haze')>65?'阴天':value('haze')>20?'多云':'晴朗'
  const film=Math.round((s.life.leafWater??0)*100),pressure=Math.round((s.life.leafPressure??0)*100)
  return condition+' · '+(wind?'风力 '+wind+'%':'无风')+' · 叶面积水 '+film+'% · 雨压 '+pressure+'%　预览时刻不快进剧情'
}
