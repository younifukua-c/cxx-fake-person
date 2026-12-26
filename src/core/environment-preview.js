/** Session overrides are deliberately absent from checkpoints, hazard rolls and night reports. */
const sessions=new WeakMap()
const weather={
  clear:{label:'晴朗',rain:0,wind:0,haze:0},
  cloudy:{label:'阴天',rain:0,wind:.23,haze:.94},
  drizzle:{label:'小雨',rain:.16,wind:.13,haze:.67},
  rain:{label:'中雨',rain:.48,wind:.35,haze:.9},
  storm:{label:'暴雨',rain:1,wind:.92,haze:1},
  frost:{label:'寒潮',rain:0,wind:.41,haze:.23}
}
const percent=(key,label)=>({key,label,min:0,max:100,step:1,unit:'%'})
export const environmentFields=[
  {key:'weather',label:'天气',options:{natural:'自然',...Object.fromEntries(Object.entries(weather).map(([k,v])=>[k,v.label]))}},
  {key:'minute',label:'场景时刻',min:0,max:1439,step:1,unit:'分'},
  {key:'season',label:'季节',options:{spring:'春',summer:'夏',autumn:'秋',winter:'冬'}},
  percent('rain','雨量'),
  percent('wind','风力'),
  {key:'bearing',label:'风吹向 · 北 0° 东 90°',min:0,max:359,step:1,unit:'°'},
  {key:'yard',label:'室外温度',min:-45,max:55,step:.1,unit:'°C'},
  {key:'hall',label:'室内温度',min:-20,max:50,step:.1,unit:'°C'},
  percent('humidity','空气湿度'),
  percent('light','天光'),
  percent('haze','云层遮蔽'),
  percent('wetness','地表湿度'),
  percent('yellow','叶片泛黄'),
  percent('loss','落叶比例')
]
const fields=new Map(environmentFields.map(f=>[f.key,f]))
const linked=['wind','rain','haze']

export function environmentPinned(s,key){
  return Object.hasOwn(sessions.get(s)?.pins??{},key)
}
export function resetEnvironment(s){
  return sessions.delete(s)
}
export function setEnvironment(s,key,value){
  const field=fields.get(key)
  if(!field||!s||typeof s!=='object')return false
  const pins={...sessions.get(s)?.pins}
  if(value===null)delete pins[key]
  else if(field.options){
    if(typeof value!=='string'||!Object.hasOwn(field.options,value))return false
    if(key==='weather'&&value==='natural')delete pins.weather
    else pins[key]=value
  }else{
    if(typeof value!=='number'&&(typeof value!=='string'||!value.trim()))return false
    const num=Number(value)
    if(!Number.isFinite(num))return false
    const bounded=Math.max(field.min,Math.min(field.max,num))
    const v=Math.round(bounded/field.step)*field.step
    pins[key]=field.unit==='%'?v/100:Number(v.toFixed(1))
  }
  // A new preset starts with its own clouds, rain and wind. A later edit
  // can still test calm downpours or a gale under clear skies.
  if(key==='weather'&&value!==null)for(const k of linked)delete pins[k]
  if(!Object.keys(pins).length)sessions.delete(s)
  else sessions.set(s,{pins,settings:{...weather[pins.weather],...pins}})
  return true
}
export const preview=s=>sessions.get(s)?.settings
export const sceneClock=s=>preview(s)?.minute??s?.minute

// Shift only the sampled environment. Preserve the real elapsed time
// between an earlier sample (thermal lag or a shower) and the present.
export function localMinute(s,t){
  const now=preview(s)?.minute
  return now==null?t:now+(t-s.minute)
}
