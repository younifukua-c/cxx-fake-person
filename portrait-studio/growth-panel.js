import {beardAreas,browAreas,sides,metrics,growthIndex} from './follicles.js'

// Recipes only set local adjustments, leaving the cut, facial shape and hair intact.
const recipes=brow=>brow?[
 ['自然浓眉',[{Density:18},{Density:39},{Density:14,Length:-12}]],
 ['眉尾渐淡',[{Density:12},{Breaks:8},{Density:-65,Length:-27,Tone:-30}]],
 ['断续细眉',[{Density:-38,Breaks:51},{Density:-34,Breaks:72},{Density:-57,Breaks:50}]],
 ['霜眉',[{Silver:27,Clump:34},{Silver:48,Clump:61},{Silver:76,Clump:34}]]
]:[
 ['深黑密实',()=>({Density:53,Tone:72,Silver:-100})],
 ['稀疏断续',()=>({Density:-29,Breaks:68,Length:-23})],
 ['星点花白',()=>({Silver:34,Clump:-72})],
 ['两鬓斑白',i=>({Silver:[8,9,23,14,32,70][i],Clump:49})]
]
function append(parent,tag,cls,text){
 const el=document.createElement(tag)
 el.className=cls
 if(text)el.textContent=text
 parent.append(el)
 return el
}
function button(parent,title,fn,pressed){
 const b=append(parent,'button','',title)
 if(pressed!==undefined){
   b.classList.toggle('on',pressed)
   b.setAttribute('aria-pressed',String(pressed))
 }
 b.onclick=fn
 return b
}
export function growthPanel(choose,change,sliderRow,baseValues){
 const preferences=[0,1].map(()=>({index:0,side:'Left',linked:false}))
 function select(key){
   const item=growthIndex.get(key)
   if(item)Object.assign(preferences[+item.brow],{index:item.index,side:item.side})
 }
 function mount(parent,brow,data,cut){
   const prefs=preferences[+brow],regions=brow?browAreas:beardAreas
   const attributes=metrics(brow)
   const box=append(parent,'section','growth')
   box.id='growthShelf'
   function draw(){
     box.replaceChildren()
     const {side,index,linked}=prefs,other=side==='Left'?'Right':'Left'
     const [id,label,slot,style]=regions[index]
     const both=linked?[side,other]:[side]
     const changeMode=setting=>{Object.assign(prefs,setting);draw()}
     const heading=append(box,'div','label')
     append(heading,'h3','',brow?'眉毛分区':'胡须分区')
     append(heading,'small','','按人物自身左右')
     button(heading,'还原本区',()=>{
       const base=baseValues()||{},patch={}
       for(const s of both)for(const [metric] of attributes){
         const key=id+s+metric
         patch[key]=base[key]??0
       }
       choose('features',patch)
     })
     const groups=append(box,'div','growth-zones')
     for(const [i,[key,name]] of regions.entries()){
       const b=button(groups,name,()=>changeMode({index:i}),i===index)
       b.dataset.area=key
     }
     const options=append(box,'div','filters growth-sides')
     for(const [key,name] of sides)button(options,name+'侧',()=>changeMode({side:key,linked:false}),side===key&&!linked)
     button(options,'左右联调',()=>changeMode({linked:!linked}),linked).title='滑动时把该项的数值同时写入两侧'
     button(options,side==='Left'?'左复制到右':'右复制到左',()=>{
       choose('features',Object.fromEntries(attributes.map(([metric])=>[id+other+metric,data.values[id+side+metric]])))
     }).disabled=linked
     const narrow=slot==='cheeks'&&index!==4&&['rim','chops'].includes(cut.cheeks)
     if(!brow&&(cut[slot]==='none'||narrow)){
       const hint=append(box,'div','growth-hint',cut[slot]==='none'?label+'未留须，当前只记录参数。':'当前胡型覆盖有限。')
       button(hint,slot==='cheeks'?'启用络腮胡':'启用'+label,()=>choose(slot,style))
     }
     for(const [metric,name,min,max] of attributes){
       const key=id+side+metric
       sliderRow(box,[key,name,min,max],data.values[key],n=>{
         if(linked)change(id+other+metric,n)
         change(key,n)
       },'',{values:both.map(s=>id+s+metric)})
     }
     const note=append(box,'div','growth-note','灰白比例为 0 时跟随'+(brow?'头发':'胡须')+'灰度。黑白混合时可调白毛分布。')
     if(linked)note.textContent+=' 联调以'+(side==='Left'?'左':'右')+'侧为起点。'
     const tools=append(box,'div','label')
     append(tools,'h3','',brow?'整眉组合':'整须组合')
     const scatter=brow?'browScatter':'beardScatter'
     button(tools,'还原所有分区',()=>choose('restore',{values:[...growthIndex.keys()].filter(k=>growthIndex.get(k).brow===brow)}))
     button(tools,'换个散布',()=>choose('features',{[scatter]:(Math.round(data.values[scatter])+137)%201-100}))
     const sets=append(box,'div','filters growth-presets')
     for(const [title,recipe] of recipes(brow)){
       button(sets,title,()=>{
         const patch={}
         for(const [i,[key]] of regions.entries()){
           const settings=Array.isArray(recipe)?recipe[i]:recipe(i)
           for(const [s] of sides)for(const [attr] of attributes){
             patch[key+s+attr]=settings[attr]??0
           }
         }
         choose('features',patch)
       }).title='应用到所有分区的左右两侧，替换分区微调'
     }
     sliderRow(box,[scatter,'散布编号','上一个','下一个'])
   }
   draw()
 }
 return {select,mount}
}
