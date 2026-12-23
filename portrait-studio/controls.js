import {sections,resources,range,common,ids} from './schema.js'
import {icon} from './icons.js'
import {rollPalms} from './palm-pattern.js'

import {gallery} from './gallery.js'
import {closetPanel} from './closet-panel.js'
import {accessoryPanel} from './accessory-panel.js'
import {beardKeys,beardZone,resolveCut,zones} from './beards.js'
import {eyeLooks,lipLooks,eyeSizes,eyelids,lashLooks} from './features.js'
import {regions,allRegions} from './anatomy.js'
import {malarFields,vermilionFields,noseFields,lidFields,lashFields,massFields} from './face-fields.js'
import {studyPanel} from './face-studies.js'
import {buildPanel} from './build-presets.js'
import {featureShelf,cutShelf} from './face-panel.js'
export const clothesTab=sections.length
export const jewelTab=clothesTab+1
const el=id=>document.getElementById(id)
const irises=['#473026','#855437','#6f703f','#607489']
const dermis=['#ba8165','#ae7c6f','#92624c','#e0ac90']
const complexion=['#ad785c','#f3d1b3','#e3b8ad','#dcb186','#c3895d','#975b3e','#654032','#3a2722']

const focusNames=['face','eyes','mouth','hair','face','full','ear','hand']
const ordered=[
 regions.map(([key])=>key).join(' ')+' head skull width length forehead browWidth occiput temple cheek cheekY malarSpan malarPad cheekDrop cheekBias mid hollow jaw jawY jawDepth masseter jowl jawBias lowerThird chin chinWidth chinOut chinPad mentalCrease chinCleft asym',
 'browGap brow browDepth glabella browPinch browArc browSize browTail browBias spacing eyeHeight eyeOpen eyeSpan depth eyeBias tilt eyeArc innerEye innerReach innerTip innerHook innerAperture outerReach outerTip outerHook outerAperture eyeSlantBias eyeLengthBias lidTop lidBase lidPeak lidFold hood lowerRoll bags bagHeight tearTrough irisSize pupil iris white redEye glint',
 'bridge radix bridgeWidth hump nasalAxis nose noseLength tipWidth noseTilt noseShift wing alar nostril columella philtrum philtrumSpan muzzle mouth lipBias corners smileArc cornerReach mouthTaper cornerHook cornerDepth smirk cornerLengthBias lipSlope smileWidth lipArc bow bowSpan lipNotch lip upper lower flank upperRim lowerRim pout mouthY lipTone',
 'line widow templeHair crown volume curl waves sweep fringe side sideburn nape ends fly density strand hue tips grey salt shine browHair '+beardKeys.join(' '),
 'fold foldLength foreheadLines frown crow marionette age shadow freckle spots sunburn tone warm blush rough spec normal pore soft moisture',
 'shoulders slope neck neckY larynx larynxY larynxWidth body chest bust bustY bustSpan pec back torso waist belly hip seat arm armWidth forearm hands legs legWidth thigh calf ankle stance foot footWidth'
]
const subtitles={spacing:'眼眶',tilt:'眼角与眼睑',irisSize:'眼球',mouth:'唇形与嘴角',grey:'白发与光泽',beard:'胡须与眉毛',density:'发丝质感',tone:'肤色与材质',chest:'胸部与背部',torso:'腰胯',arm:'手臂',legs:'腿脚',thumb:'单指长度',spread:'指节与指甲',jaw:'下颌与下巴'}
Object.assign(subtitles,{innerEye:'内眼角',outerReach:'外眼角',lidTop:'眼睑与卧蚕',smileWidth:'唇线与唇峰',lip:'唇瓣与厚度',beard:'整体质感',beardLip:'上唇',beardPatch:'唇下',beardChin:'下巴',beardSide:'两颊'})
Object.assign(subtitles,{head:'头形与骨相',cheek:'颧弓与面颊',chin:'颏部与唇沟',philtrum:'鼻底与人中'})
ordered[0]=ordered[0].replace('cheekY ', 'cheekY '+malarFields.map(f=>f[0]).join(' ')+' ')
ordered[1]=ordered[1].replace('lidFold ', 'lidFold '+lidFields.map(f=>f[0]).join(' ')+' ')
ordered[1]=lashFields.map(f=>f[0]).join(' ')+' '+ordered[1]
Object.assign(subtitles,{lashLength:'睫毛',browGap:'眉形与眉骨'})
ordered[2]=ordered[2].replace('columella ', 'columella '+noseFields.map(f=>f[0]).join(' ')+' ')
ordered[5]=massFields.map(f=>f[0]).join(' ')+' '+ordered[5]
Object.assign(subtitles,{midLength:'中庭与颊部',medialVeil:'内眦与睑褶',rootSpan:'鼻骨与鼻翼',adiposity:'胖瘦与脂肪分布',shoulders:'骨架比例'})
ordered[2]=ordered[2].replace('lip upper',vermilionFields.map(f=>f[0]).join(' ')+' lip upper')
Object.assign(subtitles,{lipSeal:'闭合与唇缘',upperDepth:'侧面与转折',malarPad:'面颊软组织'})
Object.assign(subtitles,{neck:'颈部与喉结',body:'胸廓与躯干'})
const rows=sections.map((s,i)=>ordered[i]?ordered[i].split(' ').map(k=>s[2].find(a=>a[0]===k)):s[2])
const catalog=rows.flatMap((fields,i)=>fields.map(([id,name])=>({id,name,i})))
if(new Set(catalog.map(r=>r.id)).size!==ids.length-common.length)throw Error('参数导航不完整')
export function controls(choose,change,commit,focus,clearHair,baseValues,paint){
 let section=3,last,bare=false,beardMode=false
 const selected=new Set([0,1,2])
 const hairGallery=gallery(choose)
 const wardrobe=closetPanel(choose,focus)
 const accessories=accessoryPanel(choose,focus,clearHair,sliderRow,change)
 const buttons=(group,current)=>group.querySelectorAll('button').forEach(b=>b.classList.toggle('on',b.dataset.id===current))
 function open(i,beard=false){
   section=i;beardMode=beard;bare=i===6;clearHair(bare)
   if(i===clothesTab)wardrobe.enter()
   else if(i===jewelTab)accessories.enter()
   else focus(beard?'beard':focusNames[i])
   render(last)
 }
 for(const [i,[title]] of [...sections,['衣橱'],['配饰']].entries()){
   const button=document.createElement('button')
   button.innerHTML=icon(['shape','eye','lip','hair','skin','body','ear','hand','coat','gem'][i])+title
   button.dataset.id=i
   button.onclick=()=>open(i)
   el('tabs').append(button)
 }
 function resourcesFor(key,title){
   const area=document.createElement('div')
   area.innerHTML='<div class="label"><h3>'+title+'</h3></div><div class="swatches"></div>'
   const grid=area.lastChild
   for(const [i,[id,name]] of Object.entries(resources[key]).entries()){
     const btn=document.createElement('button')
     btn.dataset.id=id
     const colors={iris:irises,skin:dermis,pigment:complexion}[key]
     btn.innerHTML=(colors?'<i style="background:'+colors[i]+'"></i>':'')+name
     btn.onclick=()=>choose(key,id)
     grid.append(btn)
   }
   buttons(grid,last.parts[key])
   el('assets').append(area)
 }
 function sliderRow(parent,[key,name,min,max],value=last.values[key],edit=n=>change(key,n)){
   const [lo,hi,neutral]=range(key)
   const base=baseValues()?.[key]??neutral
   const row=document.createElement('div')
   row.className='row';row.title=min+'  ←  '+name+'  →  '+max+'  ·  双击还原到 '+base
   row.innerHTML='<label for="s-'+key+'">'+name+'</label><input id="s-'+key+'" type="range"><input id="n-'+key+'" aria-label="'+name+'数值" type="number">'
   parent.append(row)
   const slider=el('s-'+key),box=el('n-'+key)
   for(const input of [box,slider]){input.min=lo;input.max=hi}
   function paint(val){
     slider.value=val;box.value=val
     row.style.setProperty('--lo',(Math.min(base,val)-lo)*100/(hi-lo)+'%')
     row.style.setProperty('--hi',(Math.max(base,val)-lo)*100/(hi-lo)+'%')
     row.classList.toggle('changed',val!==base)
   }
   function update(n){
     edit(n);paint(n)
     if(section===0)el('assets').querySelector('[data-study].on')?.classList.remove('on')
     if(section===5)el('assets').querySelector('[data-build].on')?.classList.remove('on')
     if(section===0)for(const b of el('assets').querySelectorAll('[data-bone]')){
       b.classList.toggle('on',regions.every(([k])=>last.values[k]===+b.dataset.bone))
     }
     if(section===1||section===2)for(const b of el('assets').querySelectorAll('[data-controls~="'+key+'"].on')){
       b.classList.remove('on');b.setAttribute('aria-pressed','false')
     }
   }
   paint(value)
   slider.oninput=()=>update(+slider.value)
   slider.onchange=commit
   box.onchange=()=>{update(Math.round(Math.max(lo,Math.min(hi,+box.value||0))));commit()}
   box.onkeydown=e=>{if(e.key==='Enter')box.blur()}
   row.ondblclick=e=>{if(e.target!==box){update(base);commit()}}
 }
 function identity(){
   const target=el('identity')
   target.innerHTML='<div class="sex"><span>性别</span><div></div></div>'
   const group=target.firstChild.lastChild
   for(const [id,name] of Object.entries(resources.gender)){
     const b=document.createElement('button')
     b.dataset.id=id;b.textContent=name;b.onclick=()=>choose('gender',id)
     group.append(b)
   }
   buttons(group,last.parts.gender)
   for(const field of common)sliderRow(target,field)
 }
 function tools(){
   const bar=document.createElement('div')
   bar.className='filters detail'
   const add=(name,fn,on=false)=>{
     const b=document.createElement('button')
     b.textContent=name;b.onclick=()=>fn(b);b.classList.toggle('on',on)
     bar.append(b)
   }
   if(section===6||section===0)add('暂隐头发',b=>{bare=!bare;clearHair(bare);b.classList.toggle('on',bare)},bare)
   if(section===0)for(const [title,cam] of [['正面','front'],['侧面','side'],['背面','back']])add(title,()=>focus(cam))
   if(section===0)add('调颧骨',()=>{focus('portraitDetail');el('s-malarFront').scrollIntoView({block:'center'})})
   if(section===5)for(const [title,cam] of [['看颈部','neck'],['看胸肩','chest'],['看手部','hand'],['看全身','full']])add(title,()=>focus(cam))
   if(section===3){
     add('发型',()=>open(3),!beardMode)
     add('胡须',()=>open(3,true),beardMode)
     if(beardMode)add('分区混搭',()=>el('assets').querySelector('.zone-grid').scrollIntoView({block:'center'}))
     add(beardMode?'调胡须':'发丝参数',()=>el('paramTitle').scrollIntoView({block:'start'}))
     if(beardMode)add('看全脸',()=>focus('face'))
   }
   if(section===7){
     bar.classList.add('hand-tools')
     add('手背',()=>focus('hand'))
     add('掌心 · 训练服',()=>focus('palm'))
     add('掌纹特写',()=>focus('palmDetail'))
     add('指腹特写',()=>focus('finger'))
     add('随机掌纹',()=>choose('features',{palmSeed:rollPalms(last.values.palmSeed)}))
     add('回到全身',()=>focus('full'))
   }
   if(section===1||section===2||section===6){
     add('局部特写',()=>focus(focusNames[section]))
     if(section===1)add('调睫毛',()=>{focus('eyes');el('s-lashLength').scrollIntoView({block:'center'})})
     if(section!==6)add(section===1?'调眼尖':'调嘴角',()=>el(section===1?'s-innerReach':'s-cornerReach').scrollIntoView({block:'center'}))
     if(section===2)add('调唇缝',()=>el('s-lipSeal').scrollIntoView({block:'center'}))
     add('回到面部',()=>focus('face'))
   }
   if(bar.children.length)el('assets').append(bar)
 }
 function render(data,stay=false,followHair=false){
   last=data
   const y=stay?el('scroll').scrollTop:0
   const [,label]=sections[section]||[]
   identity()
   buttons(el('tabs'),String(section))
   el('assets').replaceChildren()
   el('parameters').replaceChildren()
   paint?.(el('assets'),data,section===4?'skin':section===3&&beardMode?'hair':null)
   if(section===clothesTab||section===jewelTab){
     const area=section===clothesTab?wardrobe:accessories
     area.render(data)
     el('scroll').scrollTop=y
     return
   }
   tools()
   if(section===5)buildPanel(el('assets'),choose,data.values)
   if(section===0){
     const bar=document.createElement('div')
     bar.className='bone-picks'
     bar.title='点击姓名仅替换七区骨相，保留其余微调。拖动滑块可分区融合。'
     for(const [name,n] of [['沈兰',-100],['顾卫东',0],['周建山',100]]){
       const b=document.createElement('button')
       b.textContent=name;b.dataset.bone=n
       b.classList.toggle('on',regions.every(([k])=>data.values[k]===n))
       b.onclick=()=>choose('features',allRegions(n))
       bar.append(b)
     }
     el('assets').append(bar)
     studyPanel(el('assets'),choose,data.values,selected)
   }
   const cut=resolveCut(data.parts)
   if(beardMode)cutShelf(el('assets'),data.parts,choose,focus)
   else if(section===3){
     const shelf=document.createElement('div')
     el('assets').append(shelf)
     hairGallery(shelf,data.parts.hair,!stay||followHair)
   }
   if(section===1){
     featureShelf(el('assets'),eyeSizes,'眼睛大小',data.values,choose,'aperture')
     featureShelf(el('assets'),eyelids,'眼皮类型',data.values,choose,'eyelid')
     featureShelf(el('assets'),lashLooks,'睫毛',data.values,choose,'lashes')
   }
   if(section===1||section===2)featureShelf(el('assets'),section===1?eyeLooks:lipLooks,section===1?'眼型':'唇形',data.values,choose)
   if(section===1)resourcesFor('iris','虹膜颜色')
   if(section===4){
     resourcesFor('pigment','肤色')
     resourcesFor('texture','皮肤表面')
     resourcesFor('skin','环境与质感')
   }
   el('paramTitle').textContent=section===3?data.parts.hair.startsWith('Hair_')?'Groom 发丝 · 采样预览':'毛发细节':label
   const noHair=Object.values(cut).every(slot=>slot==='none')
   if(beardMode)el('paramTitle').textContent=noHair?'选择一种胡型开始调整':'胡须塑形'
   if(section===0)el('paramTitle').textContent='分区融合 · 左沈兰 / 中顾卫东 / 右周建山'
   for(const field of rows[section]){
     const key=field[0]
     if(section===3){
       if(beardMode!==beardKeys.includes(key))continue
       if(beardMode&&(noHair||cut[beardZone(key)]==='none'))continue
       if(!beardMode&&!data.parts.hair.startsWith('Hair_')&&key!=='browHair'&&!(key==='density'&&data.parts.hair==='game'))continue
     }
     if(subtitles[key]){
       const h=document.createElement('h4');h.textContent=subtitles[key];el('parameters').append(h)
     }
     sliderRow(el('parameters'),field)
   }
   el('scroll').scrollTop=y
 }
 const input=el('paramSearch'),suggest=el('suggest')
 input.placeholder='查找 '+ids.length+' 项参数　如 眉距、法令纹、肩宽'
 const aliases={browGap:'眉距 眉间距离',spacing:'眼距',eyeOpen:'大眼睛 小眼睛 眼睛大小',eyeSpan:'眼睛大小 眼睛宽度',lidFold:'单眼皮 内双 双眼皮 开扇双 平行双',shoulders:'肩宽',tilt:'外眼角高度',years:'岁数',earTip:'精灵耳',bust:'胸围',
   innerReach:'眼尖拉伸 内眼尖长度',outerReach:'外眼角拉伸 眼尖拉伸 长眼尾',outerTip:'眼尖尖度',cornerReach:'嘴尖长度 嘴角长度',beard:'胡子 络腮胡',beardCurl:'八字胡',beardPatch:'唇下胡子'}
 Object.assign(aliases,{adiposity:'胖子 肥胖 瘦子 胖瘦 体脂 体重',medialVeil:'内眼角 蒙古褶 内眦赘皮',creaseHeight:'双眼皮 单眼皮 内双',malarFront:'颧骨度',gut:'啤酒肚 大肚子'})
 for(const [key] of regions)aliases[key]='头模 融合 骨相 父亲 母亲 顾卫东 周建山 沈兰'
 const all=[...common.map(([id,name])=>({id,name,i:-1})),...catalog]
 function search(){
   const q=input.value.trim()
   suggest.replaceChildren();suggest.hidden=!q
   if(!q)return
   for(const {id,name,i} of all.filter(r=>(r.name+(aliases[r.id]||'')).includes(q)).slice(0,8)){
     const b=document.createElement('button')
     b.textContent=(i<0?'基础':sections[i][0])+'　'+name
     b.onclick=()=>{
       input.value='';suggest.hidden=true
       if(i>=0)open(i,beardKeys.includes(id))
       if(['bust','bustSpan','bustY','chest','pec','shoulders'].includes(id))focus('chest')
       const row=el('s-'+id)
       if(id==='occiput'){bare=true;clearHair(true);el('assets').querySelector('button').classList.add('on');focus('profile')}
       if(id==='neck'||id==='neckY'||id.startsWith('larynx'))focus('neck')
       if(id==='back')focus('backProfile')
       if(!row){
         const beard=id.startsWith('beard')
         el('paramTitle').textContent=beard?'请先选择'+(zones[beardZone(id)]?.[0]||'')+'胡须':'请先选择 Groom 发型'
         el('paramTitle').scrollIntoView({block:'center'})
         return
       }
       row.scrollIntoView({block:'center'});row.focus({preventScroll:true})
     }
     suggest.append(b)
   }
   if(!suggest.children.length)suggest.textContent='未找到对应参数'
 }
 input.oninput=search;input.onfocus=search
 input.onkeydown=e=>{if(e.key==='Enter')suggest.firstElementChild?.click();if(e.key==='Escape')suggest.hidden=true}
 el('find').onfocusout=e=>{if(!el('find').contains(e.relatedTarget))suggest.hidden=true}
 return {render,open,section:()=>section,beardMode:()=>beardMode}
}
