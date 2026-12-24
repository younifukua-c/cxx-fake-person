import {sections,resources,range,common,ids,stepSize} from './schema.js'
import {icon} from './icons.js'
import {rollPalms} from './palm-pattern.js'

import {gallery} from './gallery.js'
import {closetPanel} from './closet-panel.js'
import {accessoryPanel} from './accessory-panel.js'
import {beardKeys,beardZone,resolveCut,zones} from './beards.js'
import {growthIndex,browGrowth} from './follicles.js'
import {growthPanel} from './growth-panel.js'
import {eyeLooks,lipLooks,eyeSizes,eyelids,lashLooks,lowerLashLooks} from './features.js'
import {regions,allRegions} from './anatomy.js'
import {malarFields,vermilionFields,noseFields,lidFields,lashFields,massFields,skinFields,profileFields} from './face-fields.js'
import {studyPanel} from './face-studies.js'
import {partPanel} from './study-parts.js'
import {buildPanel} from './build-presets.js'
import {shoulderFields,armFields,armKeys} from './arm-shape.js'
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
Object.assign(subtitles,{head:'头形与骨相',cheek:'颧弓与面颊',chin:'颏部与唇沟',philtrum:'鼻底与人中',browHair:'眉毛浓度',line:'发际线与发量',bridge:'鼻梁与鼻形',palmWidth:'手掌与指围',earTip:'耳廓与耳垂'})
ordered[0]=ordered[0].replace('cheekY ', 'cheekY '+malarFields.map(f=>f[0]).join(' ')+' ')
ordered[1]=ordered[1].replace('lidFold ', 'lidFold '+lidFields.map(f=>f[0]).join(' ')+' ')
ordered[1]=lashFields.map(f=>f[0]).join(' ')+' '+ordered[1]
ordered[1]+=' '+browGrowth.map(f=>f[0]).join(' ')
Object.assign(subtitles,{lashLength:'上睫毛',lowerLash:'下睫毛',lashGauge:'上下排共用',browGap:'眉形与眉骨'})
ordered[2]=ordered[2].replace('columella ', 'columella '+noseFields.map(f=>f[0]).join(' ')+' ')
ordered[5]=ordered[5].replace('shoulders slope ', 'shoulders shoulderY slope '+shoulderFields.slice(1).map(f=>f[0]).join(' ')+' ')
 .replace('arm armWidth forearm hands ',armFields.map(f=>f[0]).join(' ')+' arm armWidth forearm hands ')
 .replace('waist ',massFields.map(f=>f[0]).join(' ')+' waist ')
ordered[4]=skinFields.map(f=>f[0]).join(' ')+' '+ordered[4]
Object.assign(subtitles,{midLength:'中庭与颊部',medialVeil:'内眦与睑褶',rootSpan:'鼻骨与鼻翼',adiposity:'胖瘦与脂肪分布',shoulders:'肩线与肩峰',armY:'臂根位置',upperLength:'上臂与前臂',elbowX:'肘部与手腕',arm:'手臂整体'})
ordered[2]=ordered[2].replace('lip upper',vermilionFields.map(f=>f[0]).join(' ')+' lip upper')
Object.assign(subtitles,{lipSeal:'闭合与唇缘',upperDepth:'侧面与转折',malarPad:'面颊软组织'})
Object.assign(subtitles,{neck:'颈部与喉结',body:'胸廓与躯干'})
Object.assign(subtitles,{clavicleY:'锁骨、肩胛与腋下',pupil:'瞳孔与眼白'})
Object.assign(subtitles,{frameStudy:'分区塑形 · 圆润至棱角',cheekApron:'下颊与颏颈',malarFront:'颧骨转折',
 ridgeTail:'眶缘与眉弓',limbus:'虹膜细节',bridgeSlope:'鼻唇侧面',skinGrain:'局部肤质',fold:'纹理与年龄',
 padDepthLeft:'左右脸颊与颌角',peakLiftLeft:'左右眉眼',wingSpreadLeft:'左右鼻翼与嘴角'})
const rows=sections.map((s,i)=>ordered[i]?ordered[i].split(' ').map(k=>s[2].find(a=>a[0]===k)):s[2])
const catalog=rows.flatMap((fields,i)=>fields.map(([id,name])=>({id,name,i})))
// Move the real controls, including history and search targets, up to the
// preset they edit. No separate slider state or hidden preset multiplier.
const eyeGroups=[
 ['eyeOpening','大小与间距','lidGap eyeSpan eyeOpen spacing upperMargin lowerMargin irisSize'],
 ['eyeEnds','眼头与眼尾','innerEye outerEyeY tilt innerReach outerReach innerTip outerTip innerHook outerHook innerAperture outerAperture'],
 ['eyeArches','上下睑曲线','lidTop lidBase upperPeakX lowerPeakX lidPeak eyeArc lowerSweep'],
 ['eyeSockets','眼眶与眼位','socketWidth socketHeight depth eyeHeight socketRoof ridgeTail'],
 ['eyeSides','左右单独调整','lidLiftLeft lidLiftRight lowerLidLeft lowerLidRight innerEyeYLeft innerEyeYRight cornerTiltLeft cornerTiltRight eyeBias eyeSlantBias eyeLengthBias'],
 ['eyeCrease','眼皮与褶线','lidFold creaseHeight creaseFan lidVolume upperPad outerPad hood medialVeil medialSlope innerCushion']
]
if(new Set(catalog.map(r=>r.id)).size!==ids.length-common.length)throw Error('参数导航不完整')
export function controls(choose,change,commit,focus,clearHair,baseDoc,paint){
 let section=3,last,bare=false,beardMode=false
 const baseValues=()=>baseDoc().values
 const selected=new Set([0,1,2])
 const hairGallery=gallery(choose)
 const growth=growthPanel(choose,change,sliderRow,baseValues)
 const wardrobe=closetPanel(choose,focus)
 const accessories=accessoryPanel(choose,focus,clearHair,sliderRow,change)
 const standard=new Map()
 function basisActions(){
   const source=baseDoc().name,remove=el('removePart'),clear=el('clear')
   const label=section===3?(beardMode?'胡型':'发型'):sections[section]?.[0]??(section===clothesTab?'衣橱':'配饰')
   el('basisName').textContent=source
   el('basisName').title=source
   clear.lastChild.textContent='还原'+label
   clear.title='从「'+source+'」还原'+label+'及对应参数，保留其他调整'
   remove.hidden=section!==3&&section!==jewelTab
   if(remove.hidden)return
   if(section===jewelTab){
     remove.textContent='全部摘下';remove.title='摘下所有配饰，保留尺寸和颜色'
     remove.onclick=()=>choose('jewels',Object.fromEntries(Object.keys(last.fitting).map(k=>[k,'none'])))
   }else{
     remove.textContent=beardMode?'清除胡须':'无发'
     remove.title=beardMode?'清除胡型、分区混搭和手绘胡须，可撤销':'去掉发型，保留眉毛和胡须'
     remove.onclick=()=>choose(beardMode?'beard':'hair',beardMode?'clean':'none')
   }
 }
 const samples=partPanel(sliderRow,change,commit,focus,(key,n)=>{
   standard.get(key)?.(n)
   el('assets').querySelector('[data-study].on')?.classList.remove('on')
 })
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
   const reset=document.createElement('button')
   reset.textContent='还原'+title
   reset.onclick=()=>choose('restore',{parts:[key]})
   area.firstChild.append(reset)
   el('assets').append(area)
 }
 function sliderRow(parent,[key,name,min,max],value=last.values[key],edit=n=>change(key,n),prefix='',restore){
   const [lo,hi,neutral]=range(key)
   const base=restore?.slots?baseDoc().fitting[restore.slots[0]][restore.adjustment]:baseValues()[key]??neutral
   const row=document.createElement('div')
   row.className='row';row.title=min+'  ←  '+name+'  →  '+max+'  ·  双击还原到 '+base
   row.innerHTML='<label for="'+prefix+'s-'+key+'">'+name+'</label><input id="'+prefix+'s-'+key+'" type="range"><input id="'+prefix+'n-'+key+'" aria-label="'+(prefix?'拆件':'')+name+'数值" type="number">'
   parent.append(row)
   const slider=el(prefix+'s-'+key),box=el(prefix+'n-'+key)
   const step=stepSize(key)
   for(const input of [box,slider]){input.min=lo;input.max=hi;input.step=step}
   if(step<1)row.title+=' · 方向键微调 0.1'
   function paint(val){
     slider.value=val;box.value=val
     row.style.setProperty('--lo',(Math.min(base,val)-lo)*100/(hi-lo)+'%')
     row.style.setProperty('--hi',(Math.max(base,val)-lo)*100/(hi-lo)+'%')
     row.classList.toggle('changed',val!==base)
   }
   function update(n){
     edit(n);paint(n)
     if(!prefix&&section===0)samples.sync(key,n)
     if(section===0)el('assets').querySelector('[data-study].on')?.classList.remove('on')
     if(section===5)el('assets').querySelector('[data-build].on')?.classList.remove('on')
     if(section===0)for(const b of el('assets').querySelectorAll('[data-bone]')){
       b.classList.toggle('on',regions.every(([k])=>last.values[k]===+b.dataset.bone))
     }
     if(section===1||section===2)for(const b of el('assets').querySelectorAll('[data-controls~="'+key+'"]')){
       const active=b.matchesValues(last.values)
       b.classList.toggle('on',active);b.setAttribute('aria-pressed',String(active))
     }
   }
   paint(value)
   slider.oninput=()=>update(+slider.value)
   slider.onchange=commit
   box.onchange=()=>{
     const scale=step===1?1:10
     update(Math.round(Math.max(lo,Math.min(hi,+box.value||0))*scale)/scale);commit()
   }
   box.onkeydown=e=>{if(e.key==='Enter')box.blur()}
   row.ondblclick=e=>{
     if(e.target===box)return
     if(restore)choose('restore',restore)
     else{update(base);commit()}
   }
   return paint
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
   if(section===0)add('分区塑形',()=>{focus('face');el('s-frameStudy').scrollIntoView({block:'center'})})
   if(section===1){
     bar.classList.add('eye-tools')
     for(const [title,id] of [['调大小','eyeOpening'],['调眼尖','eyeEnds'],['调弧度','eyeArches'],['调眼眶','eyeSockets'],
       ['左右微调','eyeSides'],['调眼皮','eyeFolds'],['调睫毛','lashShelf'],['调眉毛','growthShelf']]){
       add(title,()=>{
         focus(id==='lashShelf'?'lashDetail':'eyes')
         if(id==='eyeOpening')el('scroll').scrollTop=0
         else el(id).scrollIntoView({block:'start'})
       })
     }
     add('局部特写',()=>focus('eyes'))
     add('回到面部',()=>focus('face'))
   }
   if([0,2].includes(section))add('左右微调',()=>{
     focus(['face','eyes','portraitDetail'][section])
     el('s-'+['padDepthLeft','peakLiftLeft','wingSpreadLeft'][section]).scrollIntoView({block:'center'})
   })
   if(section===5){
     bar.classList.add('body-tools')
     for(const [title,cam,key] of [['肩正面','shoulderFront','shoulders'],['肩背面','shoulderBack','shoulders'],['俯看','shoulderHigh','shoulders'],
       ['锁骨','shoulderHigh','clavicleY'],['肩胛','shoulderRear','clavicleY'],['腋下','axilla','clavicleY'],
       ['手臂','arms','armY'],['肘腕','arms','elbowX'],['颈部','neck','neck'],['胸腰','chest','chest'],['全身','full']]){
       add(title,()=>{
         focus(cam)
         if(key)el('s-'+key).closest('.row').previousElementSibling?.scrollIntoView({block:'start'})
       })
     }
   }
   if(section===3){
     add('发型',()=>open(3),!beardMode)
     add('胡须',()=>open(3,true),beardMode)
     if(beardMode)add('分区混搭',()=>el('assets').querySelector('.zone-grid').scrollIntoView({block:'center'}))
     if(beardMode)add('左右分区',()=>{focus('beard');el('growthShelf').scrollIntoView({block:'start'})})
     add(beardMode?'调胡须':'发丝参数',()=>el('paramTitle').scrollIntoView({block:'start'}))
     if(beardMode)add('看全脸',()=>focus('face'))
   }
   if(section===7){
     bar.classList.add('hand-tools')
     add('手背',()=>focus('hand'))
     add('掌心 · 素模',()=>focus('palm'))
     add('掌纹特写',()=>focus('palmDetail'))
     add('指腹特写',()=>focus('finger'))
     add('随机掌纹',()=>choose('features',{palmSeed:rollPalms(last.values.palmSeed)}))
     add('回到全身',()=>focus('full'))
   }
   if(section===2||section===6){
     add('局部特写',()=>focus(focusNames[section]))
     if(section===2)add('调嘴角',()=>el('s-cornerReach').scrollIntoView({block:'center'}))
     if(section===2)add('调唇缝',()=>el('s-lipSeal').scrollIntoView({block:'center'}))
     add('回到面部',()=>focus('face'))
   }
   // The body fields follow #assets. Keep the shortcuts in the same
   // scrolling container as both presets and individual sliders.
   if(section===1||section===5)el('scroll').prepend(bar)
   else if(bar.children.length)el('assets').append(bar)
 }
 function render(data,stay=false,followHair=false){
   last=data
   standard.clear()
   const y=stay?el('scroll').scrollTop:0
   const [,label]=sections[section]||[]
   identity()
   basisActions()
   buttons(el('tabs'),String(section))
   el('scroll').querySelector(':scope > .filters.detail')?.remove()
   el('assets').replaceChildren()
   el('parameters').replaceChildren()
   paint?.(el('assets'),data,section===4?'skin':section===3&&beardMode?'hair':null,baseDoc())
   if(section===clothesTab||section===jewelTab){
     const area=section===clothesTab?wardrobe:accessories
     area.render(data)
     el('scroll').scrollTop=y
     return
   }
   tools()
   if(section===5)buildPanel(el('assets'),choose,data.values)
   if(section===0){
     samples.mount(el('assets'),data)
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
     featureShelf(el('assets'),eyeSizes,'眼睛大小',data.values,choose,'aperture','快捷起点')
     for(const [id,title,keys] of eyeGroups){
       if(id==='eyeCrease')featureShelf(el('assets'),eyelids,'眼皮类型',data.values,choose,'eyelid','快捷起点').id='eyeFolds'
       const area=document.createElement('section')
       area.className='eye-fields';area.id=id
       const header=document.createElement('div')
       header.className='label'
       const name=document.createElement('h3');name.textContent=title
       const restore=document.createElement('button');restore.textContent='还原这组'
       const fields=keys.split(' ')
       restore.onclick=()=>choose('features',Object.fromEntries(fields.map(k=>[k,baseValues()?.[k]??range(k)[2]])))
       header.append(name,restore);area.append(header)
       el('assets').append(area)
       for(const key of fields)standard.set(key,sliderRow(area,rows[1].find(([k])=>k===key)))
     }
   }
   if(section===1||section===2)featureShelf(el('assets'),section===1?eyeLooks:lipLooks,section===1?'眼型':'唇形',data.values,choose)
   if(section===1)resourcesFor('iris','虹膜颜色')
   if(section===1){
     const shelf=document.createElement('div')
     shelf.id='lashShelf'
     el('assets').append(shelf)
     const header=featureShelf(shelf,lashLooks,'睫毛',data.values,choose,'lashes','整组')
     featureShelf(shelf,lowerLashLooks,'下睫毛',data.values,choose,'lowerLashes','只换下排')
     const button=document.createElement('button')
     button.textContent='微调 8 项'
     button.onclick=()=>{focus('lashDetail');el('parameters').scrollIntoView({block:'start'})}
     header.append(button)
   }
   if(section===4){
     resourcesFor('pigment','肤色')
     resourcesFor('texture','皮肤表面')
     resourcesFor('skin','环境与质感')
   }
   if(beardMode||section===1)growth.mount(el('assets'),section===1,data,cut)
   el('paramTitle').textContent=section===3?data.parts.hair.startsWith('Hair_')?'Groom 发丝 · 采样预览':'毛发细节':label
   const noHair=Object.values(cut).every(slot=>slot==='none')
   if(beardMode)el('paramTitle').textContent=noHair?'选择一种胡型开始调整':'胡须塑形'
   if(section===0)el('paramTitle').textContent='分区融合 · 左沈兰 / 中顾卫东 / 右周建山'
   let group
   for(const field of rows[section]){
     const key=field[0]
     if(growthIndex.has(key)||standard.has(key))continue
     if(section===3){
       if(beardMode!==beardKeys.includes(key))continue
       if(beardMode&&(noHair||cut[beardZone(key)]==='none'))continue
       if(!beardMode&&!data.parts.hair.startsWith('Hair_')&&key!=='browHair'&&!(key==='density'&&data.parts.hair==='game'))continue
     }
     if(subtitles[key]){
       const h=document.createElement('h4');h.textContent=subtitles[key];el('parameters').append(h)
       const fields=[]
       group=fields
       const reset=document.createElement('button')
       reset.textContent='还原这组';reset.setAttribute('aria-label','还原'+subtitles[key])
       reset.onclick=()=>choose('restore',{values:fields})
       h.append(reset)
     }
     group?.push(key)
     standard.set(key,sliderRow(el('parameters'),field))
   }
   el('scroll').scrollTop=y
 }
 const input=el('paramSearch'),suggest=el('suggest')
 input.placeholder='查找 '+ids.length+' 项参数　如 眉距、法令纹、肩宽'
 const aliases={browGap:'眉距 眉间距离',spacing:'眼距',eyeOpen:'大眼睛 小眼睛 眼睛大小',eyeSpan:'眼睛大小 眼睛宽度',lidFold:'单眼皮 内双 双眼皮 开扇双 平行双',shoulders:'肩宽',tilt:'外眼角高度',years:'岁数',earTip:'精灵耳',bust:'胸围',
   innerReach:'眼尖拉伸 内眼尖长度',outerReach:'外眼角拉伸 眼尖拉伸 长眼尾',outerTip:'眼尖尖度',cornerReach:'嘴尖长度 嘴角长度',beard:'胡子 络腮胡',beardCurl:'八字胡',beardPatch:'唇下胡子'}
 Object.assign(aliases,{adiposity:'胖子 肥胖 瘦子 胖瘦 体脂 体重',medialVeil:'内眼角 蒙古褶 内眦赘皮',creaseHeight:'双眼皮 单眼皮 内双',malarFront:'颧骨度',gut:'啤酒肚 大肚子'})
 Object.assign(aliases,{shoulders:'肩膀宽度 肩宽',shoulderY:'肩高 肩部高度 耸肩',shoulderBias:'高低肩 左肩 右肩',shoulderZ:'圆肩 肩部前后',armY:'手臂位置 胳膊高度 上臂高度',armX:'手臂间距',deltoid:'三角肌 肩峰',lowerLength:'小臂长度'})
 Object.assign(aliases,{shoulderFront:'前肩 前束',shoulderRear:'肩后 后束',scapula:'肩胛骨突出 肩背 上背 蝴蝶骨',axillaY:'腋下高度 腋窝位置',axillaWidth:'腋窝宽度 胸廓宽度'})
 for(const [key] of regions)aliases[key]='头模 融合 骨相 父亲 母亲 顾卫东 周建山 沈兰'
 for(const [key] of profileFields)aliases[key]='分区塑形 圆润 棱角 许云舟 莱昂'
 Object.assign(aliases,{jawThroat:'下巴脖子 颈部连接 双下巴',chinApron:'下巴软肉 双下巴',cheekApron:'胖脸 圆脸 婴儿肥',socketRoof:'深眼窝 眼眶'})
 Object.assign(aliases,{lashDensity:'眼睫毛 睫毛浓密 睫毛稀疏',lowerDensity:'下睫毛稀疏 下睫毛浓密',lashGauge:'眼睫毛 睫毛纤细',lashCurl:'睫毛短直'})
 Object.assign(aliases,{eyeOpen:'大眼睛 小眼睛 眼睛大小 眼睑开合',lidGap:'眼睛大小 上下眼间距 上下眼睑间距 眼裂高度 大眼睛 眼睛开度',
   eyeHeight:'眼睛高度 双眼高度',spacing:'眼距 双眼间距 左右眼间距',upperMargin:'上眼皮高度 上睑高度',lowerMargin:'下眼皮高度 下睑高度',
   innerEye:'内眼角高度 眼头高低',outerEyeY:'外眼角高度 眼尾高低',tilt:'眼角倾斜 上挑 下垂'})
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
       growth.select(id)
       if(i>=0)open(i,beardKeys.includes(id))
       if(['bust','bustSpan','bustY','chest','pec'].includes(id))focus('chest')
       if(armKeys.has(id)||['shoulders','slope','arm','armWidth','forearm'].includes(id)){
         const shot={scapula:'shoulderRear',shoulderRear:'shoulderRear',axillaY:'axilla',axillaWidth:'axilla',clavicleY:'shoulderHigh',clavicleRidge:'shoulderHigh'}
         focus(shot[id]??(shoulderFields.some(([k])=>k===id)||['shoulders','slope'].includes(id)?'shoulderFront':'arms'))
       }
       const row=el('s-'+id)
       if(id==='occiput'){bare=true;clearHair(true);el('assets').querySelector('button').classList.add('on');focus('profile')}
       if(id==='neck'||id==='neckY'||id.startsWith('larynx'))focus('neck')
       if(lashFields.some(([key])=>key===id))focus('lashDetail')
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
