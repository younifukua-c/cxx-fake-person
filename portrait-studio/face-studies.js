// Selectable shape studies, independent from identity, pigmentation,
// age, expression and clothes. The sections can be mixed across studies.
const originals=[
 ['清峻','长眼 · 平眉',[
   {boneFrame:-27,boneCheek:-42,boneJaw:-45,midLength:14,malarCenter:28,zygoPlane:48,cheekY:24,jaw:-37,chinWidth:-22,cheekFat:-16},
   {boneOrbit:-22,eyeSpan:38,eyeOpen:-28,browArc:-36,browDepth:-33,medialVeil:62,creaseHeight:-37,lidFold:-66,upperPad:33,tilt:22,outerReach:24,lowerSweep:19},
   {boneNose:-32,bridge:13,rootSpan:-23,tipRound:-27,wing:-24,nose:15,lip:-19,upperDepth:-14}]],
 ['柔杏','内双 · 短庭',[
   {boneFrame:-66,boneCheek:-72,boneJaw:-84,midLength:-36,lowerThird:-35,malarPad:39,zygoPlane:38,width:16,chinWidth:-38,cheekFat:23},
   {boneOrbit:-64,eyeOpen:21,eyeHeight:-17,spacing:16,medialVeil:40,creaseHeight:-31,creaseFan:49,lidFold:-27,lidVolume:28,lowerRoll:28,browDepth:-35},
   {boneNose:-53,boneLips:-26,rootDepth:-26,noseLength:-29,tipRound:35,noseTilt:18,mouth:-16,lowerCenter:32,seamWave:19}]],
 ['方阔','低褶 · 宽颧',[
   {boneFrame:59,boneCheek:71,boneJaw:43,width:32,lowerThird:-17,archFlare:49,malarSpan:42,malarFront:20,chinWidth:25,jaw:32,cheekFat:29},
   {boneOrbit:21,eyeOpen:-22,tilt:18,medialVeil:56,lidFold:-56,creaseHeight:-41,upperPad:31,browArc:-28,outerPad:24},
   {boneNose:29,bridge:-24,rootSpan:34,dorsum:26,alarRoll:28,wing:19,noseLength:-12,mouth:19,lipSeal:24}]],
 ['浓眉','深眶 · 弓唇',[
   {boneFrame:17,boneCheek:35,boneJaw:-28,cheekY:31,malarFront:41,malarEdge:32,infraHollow:26,zygoPlane:-28,chinWidth:-16},
   {boneOrbit:26,browDepth:32,browArc:26,depth:25,lidFold:49,creaseHeight:27,medialVeil:-29,eyeOpen:25,lowerSweep:32,outerHook:22},
   {boneNose:20,rootDepth:29,tipRound:25,alarBase:31,nostrilTilt:19,alarCrease:25,bow:26,lip:26,lowerLobes:24,lipBeadWidth:18}]],
 ['朗润','圆眼 · 宽翼',[
   {boneFrame:-44,boneCheek:-57,boneJaw:-38,cheekFat:38,lowerThird:-23,canineFossa:-27,zygoPlane:18,midLength:-25,malarPad:26},
   {boneOrbit:-35,eyeSpan:-9,eyeOpen:36,lidTop:23,creaseFan:27,medialVeil:-21,outerTip:-25,lowerRoll:32,browArc:27},
   {boneNose:-25,bridge:-41,rootSpan:52,tipRound:49,alarRoll:46,alarBase:36,noseBase:19,septum:25,lip:33,upperCenter:21,lowerCenter:24}]],
 ['棱影','挑眼 · 高颧',[
   {boneFrame:12,boneCheek:67,boneJaw:-15,width:-17,midLength:26,cheekY:42,malarAngle:32,malarFront:55,malarEdge:51,infraHollow:55,cheekFat:-32},
   {boneOrbit:47,tilt:42,outerReach:26,outerTip:19,medialSlope:32,medialVeil:18,creaseFan:55,lidFold:24,browArc:36},
   {boneNose:32,rootDepth:17,dorsum:-38,nose:25,alarBase:13,alarCrease:31,upperDepth:16,lowerLobes:25,mouth:15}]]
]
// Additional studies can use fine controls without widening the reset
// footprint of earlier presets. No study touches skin tone or ancestry.
export const studies=[...originals,
 ['澄川','内双 · 柔颧',[
   {boneFrame:-40,boneCheek:-48,boneJaw:-57,midLength:-20,lowerThird:-20,zygoPlane:55,malarFront:16,cheekFat:15,chinWidth:-17,jaw:-16,orbitalShelf:24,canineFossa:-26},
   {boneOrbit:-63,browDepth:-47,browArc:-41,browSize:-24,browHair:-37,glabella:-28,depth:-14,eyeSpan:21,eyeOpen:5,tilt:11,medialVeil:51,upperPad:27,creaseHeight:-34,creaseFan:39,lidFold:-43,lowerRoll:16},
   {boneNose:-62,bridge:-26,rootDepth:-33,rootSpan:12,noseLength:-24,nose:-22,wing:7,tipRound:21,boneLips:-37,lip:12,lowerCenter:14,mouth:-10}]],
 ['砚青','低褶 · 平眉',[
   {boneFrame:10,boneCheek:-16,boneJaw:-16,width:11,zygoPlane:58,malarCenter:14,archFlare:18,cheekY:16,malarEdge:-21,infraHollow:-22,chinWidth:8,lowerThird:-13,orbitalShelf:18,canineFossa:-31},
   {boneOrbit:-36,browDepth:-34,browArc:-47,browSize:-12,browHair:-20,glabella:-16,depth:-8,eyeSpan:30,tilt:22,eyeOpen:-15,medialVeil:69,lidFold:-85,creaseHeight:-58,upperPad:38,outerReach:18,outerPad:26},
   {boneNose:-33,bridge:-21,rootDepth:-28,dorsum:13,nose:-15,wing:15,noseLength:-9,tipRound:9,alarBase:11,boneLips:-16,mouth:5,upperDepth:12,lowerCenter:15}]]
]
export function studyValues(parts,index){
 const result={}
 for(const i of parts){
   const family=index<originals.length?originals:studies
   for(const [,,shapes] of family)for(const key of Object.keys(shapes[i]))result[key]=0
   Object.assign(result,studies[index][2][i])
 }
 return result
}

// Blend related parameters together by region, keeping the result inside
// the hull of valid samples. No random draws occur on render or load.
export function varyFace(parts,values,seed){
 const result={}
 for(const region of parts){
   // Independent per region, even if the selection order changes.
   let state=(seed^Math.imul(region+1,0x9e3779b1))>>>0
   function unit(){
     state=(Math.imul(state,1664525)+1013904223)>>>0
     return state/4294967296
   }
   const sample=()=>studyValues([region],Math.floor(unit()*studies.length))
   const a=sample(),b=sample(),blend=.27+unit()*.22,ratio=.56+unit()*.3
   for(const k of new Set([...Object.keys(a),...Object.keys(b)])){
     const from=values[k],target=(a[k]??from)*ratio+(b[k]??from)*(1-ratio)
     result[k]=Math.round(from+(target-from)*blend)||0
   }
 }
 return result
}
export function studyPanel(parent,choose,values,selected){
 const group=document.createElement('div')
 group.innerHTML='<div class="label"><h3>脸型起点</h3><small>勾选要替换的部位</small></div><div class="mix-fields"></div><div class="face-studies"></div>'
 const box=group.children[1],cards=group.lastChild
 const restore=document.createElement('button')
 restore.textContent='还原勾选部位'
 restore.onclick=()=>choose('restore',{values:Object.keys(studyValues(selected,studies.length-1))})
 group.firstChild.append(restore)
 function update(){
   restore.disabled=!selected.size
   vary.disabled=!selected.size
   for(const button of cards.querySelectorAll('[data-study]')){
     const changed=studyValues(selected,+button.dataset.study)
     button.disabled=!selected.size
     button.classList.toggle('on',selected.size>0&&Object.entries(changed).every(([k,n])=>values[k]===n))
   }
 }
 for(const [i,title] of ['骨相','眉眼','鼻唇'].entries()){
   const label=document.createElement('label'),field=document.createElement('input')
   field.type='checkbox';field.checked=selected.has(i)
   field.onchange=()=>{if(field.checked)selected.add(i);else selected.delete(i);update()}
   label.append(field,title);box.append(label)
 }
 for(const [i,[title,hint]] of studies.entries()){
   const b=document.createElement('button')
   b.dataset.study=i;b.innerHTML=title+'<small>'+hint+'</small>'
   b.onclick=()=>choose('features',studyValues(selected,i))
   cards.append(b)
 }
 const vary=document.createElement('button')
 vary.dataset.vary='face'
 vary.innerHTML='随机微调<small>仅限勾选部位</small>'
 vary.onclick=()=>choose('features',varyFace(selected,values,crypto.getRandomValues(new Uint32Array(1))[0]))
 cards.append(vary)
 update();parent.append(group)
}
