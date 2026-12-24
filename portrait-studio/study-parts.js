import {sections,stepSize} from './schema.js'
import {profileKeys,referenceStudy} from './profile-studies.js'

// Each slider has a single owner. Mixing adjacent regions in either
// order must produce the same document, including left/right edits.
export const studyParts=[
 ['下颊与嘴侧','likeness','cheekApron cheekRise cheekDrop cheekFat jowl hollow padDepthLeft padDepthRight'],
 ['下巴与颈部','likeness','subchin chinApron jawThroat neckFlare neck neckY larynx'],
 ['下颌转角','portraitDetail','mandibleStudy jaw jawCurve masseter mandibleWidthLeft mandibleWidthRight'],
 ['整体头形','face','frameStudy head skull length width temple occiput'],
 ['下巴轮廓','mouth','chin chinOut chinWidth chinPad chinSlope mentalCrease lowerThird'],
 ['颧骨与上颊','portraitDetail','cheekStudy cheek cheekY malarFront malarEdge malarPad mid canineFossa'],
 ['眉弓与眼窝','browPortrait','orbitStudy browDepth socketRoof ridgeTail glabella depth upperPad socketWidth socketHeight'],
 ['眉头与眉峰','eyes','browGap browPinch browArc browTail browSize browHair browShade'],
 ['眼睛开度','eyes','eyeOpen eyeSpan tilt eyeHeight lidTop lidBase lidPeak lidGap upperMargin lowerMargin upperPeakX lowerPeakX'],
 ['眼角与间距','eyes','spacing innerEye outerEyeY innerEyeYLeft innerEyeYRight cornerTiltLeft cornerTiltRight'],
 ['眼皮与内眦','eyes','lidFold creaseHeight creaseFan medialSlope medialVeil innerCushion lidVolume'],
 ['下睑与泪沟','eyes','lowerRoll bags bagHeight tearTrough rimPad shadow'],
 ['虹膜与眼白','eyes','irisSize pupil iris irisGold limbus white redEye glint'],
 ['睫毛','lashDetail','lashLength lashCurl lashGauge lashShade lashDensity lashFan lowerLash lowerDensity'],
 ['鼻根与鼻梁','browPortrait','noseStudy bridge bridgeSlope rootDepth rootSpan noseLength'],
 ['鼻尖与鼻翼','noseDetail','nose noseTilt tipDrop tipRound tipWidth wing alarBase alarRoll alarCrease nostril'],
 ['唇线与嘴角','mouth','lipStudy lipSeal lipArc mouth corners bow lipSupport cornerDimple'],
 ['唇瓣厚度','mouth','lip upper lower flank lowerCenter upperCenter lipTone'],
 ['眉间与面纹','portraitDetail','foreheadLines frown fold marionette freckle'],
 ['面颊血色与光泽','portraitDetail','blush sunburn warm cheekGlow noseGlow spec rough'],
 ['皮肤微纹','browPortrait','skinGrain normal pore soft'],
 ['发根与发量','hair','volume crown fringe side sideburn density templeHair'],
 ['发色与反光','hair','strand grey shine salt'],
 ['肩颈与上臂','torso','shoulders slope chest body armWidth'],
 ['锁骨、肩胛与腋下','shoulderHigh','clavicleY clavicleRidge shoulderFront shoulderRear scapula axillaY axillaWidth'],
 ['全身胖瘦','full','adiposity bellyDrop flanks gut']
].map(([name,camera,fields])=>({name,camera,fields:fields.split(' ')}))

const fields=new Map(sections.flatMap(s=>s[2]).map(f=>[f[0],f]))
export function blendStudy(group,from,to,percent){
 return Object.fromEntries(group.fields.map(key=>{
   const scale=stepSize(key)===1?1:10
   return [key,Math.round((from[key]+(to[key]-from[key])*percent/100)*scale)/scale]
 }))
}

export function partPanel(sliderRow,change,commit,focus,reflect){
 const profiles=profileKeys.map(referenceStudy)
 let open=false,source=0,index=0,reset
 function mount(parent,data){
   const pane=document.createElement('details')
   pane.id='studyParts'
   pane.innerHTML=`<summary>参考拆件<small>局部取样 · `+studyParts.length+` 组</small></summary>
     <div class="donors"></div>
     <div class="pickPart"><select aria-label="选择取样部位"></select><button>看特写</button></div>
     <div class="mixPart"><span>混合</span><input type="range" min="0" max="100" aria-label="局部混合比例"><output></output></div>
     <div class="legend">当前数值 <span>点右列取单项</span></div><div class="channels"></div>
     <p>仅调整列出的参数，保留当前发型、肤色底图和虹膜底色。修改单项后，以当前值重新混合。</p>`
   parent.append(pane)
   const donor=pane.querySelector('.donors'),part=pane.querySelector('select')
   const mix=pane.querySelector('input'),percent=pane.querySelector('output')
   const area=pane.querySelector('.channels')
   for(const [i,group] of studyParts.entries())part.add(new Option(group.name,i))
   part.value=index
   for(const [i,profile] of profiles.entries()){
     const b=document.createElement('button')
     b.textContent=profile.name
     b.onclick=()=>{source=i;populate()}
     donor.append(b)
   }
   const zoom=()=>focus(studyParts[index].camera)
   pane.querySelector('.pickPart button').onclick=zoom
   part.onchange=()=>{index=+part.value;populate();zoom()}
   function populate(){
     const group=studyParts[index],target=profiles[source].values
     for(const [i,b] of [...donor.children].entries())b.setAttribute('aria-pressed',i===source)
     let start
     const paint=new Map()
     const meter=n=>{mix.value=n;percent.textContent=n+'%';mix.style.setProperty('--hi',n+'%')}
     function rebase(){start={...data.values};meter(0)}
     rebase()
     area.replaceChildren()
     function write(key,n){
       change(key,n)
       reflect(key,n)
       paint.get(key)(n)
     }
     for(const key of group.fields){
       const row=document.createElement('div'),take=document.createElement('button')
       area.append(row)
       const single=n=>{write(key,n);rebase()}
       paint.set(key,sliderRow(row,fields.get(key),data.values[key],single,'part-'))
       take.textContent=target[key]
       take.title='仅取用'+profiles[source].name+'的'+fields.get(key)[1]
       take.onclick=()=>{single(target[key]);commit()}
       row.append(take)
     }
     reset=(key,value)=>{if(paint.has(key)){paint.get(key)(value);rebase()}}
     mix.oninput=()=>{
       const n=+mix.value
       for(const [key,value] of Object.entries(blendStudy(group,start,target,n)))write(key,value)
       meter(n)
     }
     mix.onchange=commit
   }
   pane.ontoggle=()=>{
     open=pane.open
     if(open)populate()
     else{area.replaceChildren();reset=null}
   }
   reset=null
   pane.open=open
 }
 return {mount,sync:(key,n)=>reset?.(key,n)}
}
