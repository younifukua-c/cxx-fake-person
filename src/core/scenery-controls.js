import {ensureOrchard,fruitStage,fruitTrees} from './orchard.js'
import {treeById} from './orchard-branches.js'
import {roots,setMoisture} from './orchard-care.js'
import {woodType} from './timber.js'
import {earth,gardenState,planted} from './garden.js'
import {flowerState,setFlowerState,wildflowers} from './wildflowers.js'
import {inBarn} from './barn-space.js'

const lighting={auto:'自动',on:'开',off:'关'}
const stages={natural:'自然错熟',green:'青果',ripe:'成熟',overripe:'过熟',gone:'落尽'}
const blooms={fresh:'盛开',picked:'已摘',broken:'折断'}
const crops={empty:'空地',tilled:'翻过土',greens:'白菜',tomato:'番茄'}
const buds={daisy:'雏菊',buttercup:'毛茛',flax:'亚麻花'}
const places={bed:'菜地',gate:'前门',well:'井旁',turn:'路口',elm:'榆树',track:'小径',barn:'谷仓',
  byre:'畜棚',field:'田野',west:'西侧',grove:'林缘'}
const yesNo={yes:'有',no:'无'}
const toggle=value=>value?'yes':'no'
const percent={min:0,max:100,step:1,unit:'%'}
const position=item=>Math.round(item.x)+' · '+Math.round(item.y)
function lampName(light){
  if(light.washroom)return light.zone==='yard'?'院外厕所':'卫生间'
  if(light.porch)return '门廊'
  if(light.kitchen)return '厨房'
  if(light.zone==='yard')return light.barn||inBarn(light.x,light.y)?'谷仓':'庭院'
  return '室内'
}
function lamps(rows,life,fixtures){
  const seen=new Set()
  for(const light of fixtures??[]){
    if(light.kind!=='light'||!light.id||seen.has(light.id))continue
    seen.add(light.id)
    const mode=life.switches?.[light.id]
    const name=lampName(light)+(light.candle?'蜡烛':'灯')
    const label=name+' '+position(light)+(light.on?' · 亮':' · 灭')
    rows.push({key:'switch:'+light.id,group:'照明',label,options:lighting,
      value:typeof mode==='boolean'?(mode?'on':'off'):'auto'})
  }
}

function trees(rows,life,day){
  for(const tree of fruitTrees){
    const {id,label}=tree
    const max=woodType(tree)[1],cut=life.timber?.cuts?.[id]
    const value=cut==null?max:Math.min(max,Math.max(0,day-cut))
    rows.push({key:'age:'+id,group:'果园',label:label+' · 生长天数',
      value,min:0,max,step:1,unit:'天'})
    const crop=life.orchard?.crop?.[id]
    const root=roots(life,id)
    rows.push({key:'root:'+id,group:'果园',label:label+' · 根区水分'+(root.dryDays>=2?' · 受旱':''),
      value:Math.round(root.moisture),...percent})
    // The preset cannot undo a harvest or make a stump bear fruit.
    let hanging=0,ready=0
    for(const fruit of tree.fruit){
      const stage=fruitStage(life,day,fruit)
      if(stage==='gone'||stage==='picked')continue
      hanging++
      if(stage==='ripe'||stage==='overripe')ready++
    }
    const count=hanging?'当日可摘 '+ready+'/'+hanging:'暂无挂果'
    rows.push({key:'fruit:'+id,group:'果园',label:label+' · '+count,options:stages,
      value:crop?.day===day?crop.stage:'natural'})
  }
}
function beds(rows,s){
  // Plain inspection must not create a garden in an old save.
  const garden=s.life.garden??gardenState({...s,life:{...s.life}})
  garden.beds.forEach((b,i)=>{
    const group='菜畦 '+(i+1)
    rows.push({key:'crop:'+i,group,label:b.seed&&!b.buried?'作物 · 未覆土':'作物',
      value:b.seed||(b.tilled?'tilled':'empty'),options:crops})
    if(b.tilled)rows.push({key:'moisture:'+i,group,label:'土壤湿度',value:Math.floor(b.moisture),...percent})
    if(b.buried){
      rows.push({key:'growth:'+i,group,label:'生长',value:Math.floor(b.growth),...percent})
      if(b.seed==='tomato')rows.push({key:'trusses:'+i,group,label:'已摘番茄',value:b.trusses??0,min:0,max:2,step:1,unit:'个'})
      rows.push({key:'pest:'+i,group,label:'菜虫',value:toggle(b.pest),options:yesNo})
      rows.push({key:'eggs:'+i,group,label:'虫卵',value:toggle(b.eggs??b.pest),options:yesNo})
    }
    if(b.tilled||b.weed)rows.push({key:'weed:'+i,group,label:'杂草',value:toggle(b.weed),options:yesNo})
  })
}

export function sceneryControls(s,fixtures){
  const rows=[]
  if(!s?.life)return rows
  lamps(rows,s.life,fixtures)
  trees(rows,s.life,s.day)
  beds(rows,s)
  for(const {id,kind} of wildflowers){
    const label=places[id.split('-')[1]]+' · '+buds[kind]
    rows.push({key:'flower:'+id,group:'野花',label,options:blooms,value:flowerState(s.life,id)})
  }
  return rows
}

function changeTree(s,key,id,value){
  if(key==='age'){
    // A planted tree may be older than this campaign. Feed the normal
    // stump, regrowth and harvesting logic a single planting date.
    const timber=s.life.timber??={}
    timber.cuts??={}
    if(value===woodType(treeById.get(id))[1])delete timber.cuts[id]
    else timber.cuts[id]=s.day-value
    timber.revision=(timber.revision??0)+1
    return
  }
  const orchard=ensureOrchard(s)
  orchard.crop??={}
  if(value==='natural')delete orchard.crop[id]
  else orchard.crop[id]={day:s.day,stage:value}
  orchard.revision++
}
function changeBed(s,key,id,value){
  const b=gardenState(s).beds[id]
  if(key==='crop'){
    if(value==='tilled'||value==='empty')Object.assign(b,earth(),{tilled:value==='tilled',bitten:false})
    else Object.assign(b,planted(value,60),{bitten:false})
  }else if(key==='moisture'){
    if(b.moisture!==value){
      b.moisture=value
      b.wiped=[]
    }
  }else if(key==='growth'||key==='trusses')b[key]=value
  else b[key]=value==='yes'
}

// Only address currently exposed, real objects. A removed fixture or
// stale plot control cannot create arbitrary keys in a campaign save.
export function setSceneryControl(s,fixtures,key,value){
  const field=sceneryControls(s,fixtures).find(row=>row.key===key)
  if(!field)return false
  if(field.options){
    if(typeof value!=='string'||!Object.hasOwn(field.options,value))return false
  }else{
    if(typeof value!=='number'&&(typeof value!=='string'||!value.trim()))return false
    value=Number(value)
    if(!Number.isFinite(value))return false
    value=Math.round(Math.max(field.min,Math.min(field.max,value)))
  }
  const at=key.indexOf(':'),kind=key.slice(0,at),id=key.slice(at+1)
  // The growth and moisture sliders show whole points, but the bed can
  // still be at 98.9 when the player explicitly requests exactly 98.
  if(kind==='root')return setMoisture(s.life,id,s.day,value)
  if(value===field.value&&kind!=='growth'&&kind!=='moisture')return true
  if(kind==='switch'){
    s.life.switches??={}
    if(value==='auto')delete s.life.switches[id]
    else s.life.switches[id]=value==='on'
  }else if(kind==='age'||kind==='fruit')changeTree(s,kind,id,value)
  else if(kind==='flower')setFlowerState(s.life,s.day,id,value)
  else changeBed(s,kind,id,value)
  return true
}
