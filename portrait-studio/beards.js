import {beardGrowth} from './follicles.js'
// Each row is one starting cut. Individual overrides never change the other zones.
export const zones={
 whiskers:['上唇',{none:'无',shadow:'青茬',brush:'自然八字',dense:'浓密',pencil:'细线',chevron:'人字',split:'分叉',curl:'上翘',trail:'下垂',walrus:'海象'}],
 patch:['唇下',{none:'无',dot:'小撮',dart:'倒三角',bar:'直条',bridge:'连下巴'}],
 goatee:['下巴',{none:'无',stubble:'短茬',short:'短须',point:'尖须',broad:'宽须',fork:'双尖',anchor:'锚形',long:'长山羊'}],
 cheeks:['两颊',{none:'无',dust:'胡茬',rim:'沿颌',boxed:'方络腮',wild:'浓络腮',chops:'鬓须'}]
}
const cuts={
 patrol:['雨夜护林','brush','dart','short','dust'],
 clean:['剃净','none','none','none','none'],
 shadow:['青胡茬','shadow','none','stubble','dust'],
 ranger:['短须','brush','dot','short','rim'],
 lip:['唇须','dense','none','none','none'],
 pencil:['细铅笔','pencil','none','none','none'],
 wing:['八字胡','split','dot','none','none'],
 handle:['卷翘胡','curl','none','none','none'],
 horseshoe:['马蹄胡','trail','none','none','none'],
 walrus:['海象须','walrus','none','none','none'],
 chin:['下巴短须','none','dot','short','none'],
 soul:['唇下一撮','none','dart','none','none'],
 anchor:['船锚胡','pencil','bar','anchor','none'],
 vandyke:['尖山羊','split','dart','point','none'],
 scholar:['长山羊','chevron','bridge','long','none'],
 fork:['双尖胡','curl','bridge','fork','none'],
 strap:['下颌线','none','none','short','rim'],
 chops:['大鬓须','none','none','none','chops'],
 circle:['环口胡','trail','bridge','anchor','none'],
 captain:['船长胡','none','none','broad','boxed'],
 boxed:['短络腮','dense','bridge','short','boxed'],
 field:['荒野胡','chevron','dart','broad','wild'],
 woods:['林场长须','walrus','bridge','long','wild'],
 artisan:['卷须匠','curl','bar','broad','rim']
}
export const beardNames=Object.fromEntries(Object.entries(cuts).map(([id,[name]])=>[id,name]))
export const beardOptions=Object.fromEntries(Object.entries(zones).map(([id,[,list]])=>[id,{auto:'随款',...list}]))
export const followCut=Object.fromEntries(Object.keys(zones).map(id=>[id,'auto']))
export function resolveCut(parts){
 return Object.fromEntries(Object.keys(zones).map((id,i)=>[id,parts[id]==='auto'?cuts[parts.beard][i+1]:parts[id]]))
}
const localFields={
 whiskers:[
 ['beardLip','唇须浓度','稀疏','浓密'],['beardSpan','唇须宽度','窄','宽'],
 ['beardGap','唇须中缝','并拢','分开'],['beardBand','唇须厚度','薄','厚'],
 ['beardDrop','唇须长度','短','长'],['beardCurl','须尖卷翘','下垂','上扬']],
 patch:[['beardPatch','唇下宽度','窄','宽'],['beardTuft','唇下长度','短','长']],
 goatee:[
 ['beardChin','下巴浓度','淡','浓'],['beardBase','下巴须宽','窄','宽'],
 ['beardTail','下巴须长','短','长'],['beardPoint','须尾收尖','蓬开','内收']],
 cheeks:[
 ['beardSide','颊须浓度','淡','浓'],['beardRise','颊须高度','贴颌','高'],
 ['beardJaw','颊须长度','短','长']]
}
const byZone=new Map(Object.entries(localFields).flatMap(([zone,rows])=>rows.map(([id])=>[id,zone])))
export const beardZone=key=>byZone.get(key)
export const beardFields=[
 ['beardWarm','胡须色温','冷黑','栗棕'],['beardWave','胡须卷度','直顺','卷曲'],
 ...Object.values(localFields).flat()
]
export const beardKeys=['beard','beardGrey','beardLength',...[...beardFields,...beardGrowth].map(([key])=>key)]
