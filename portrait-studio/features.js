export const eyeFields=[
 ['innerReach','内眼角拉伸','内收','向鼻梁'],['outerReach','眼尾拉伸','内收','向太阳穴'],
 ['innerHook','内眼尖弯度','下勾','上挑'],['outerHook','外眼尖弯度','下勾','上挑'],
 ['innerAperture','内眦开合','合拢','展开'],['outerAperture','外眦开合','合拢','展开'],
 ['lidFold','上睑褶深','平浅','深邃'],['lowerRoll','卧蚕饱满','平坦','饱满'],
 ['eyeSlantBias','眼尾高低差','左低','左高'],['eyeLengthBias','眼长差','右长','左长']
]
export const lipFields=[
 ['cornerReach','嘴角拉伸','内收','外展'],['cornerHook','嘴尖弯度','下勾','上翘'],
 ['cornerDepth','嘴角深浅','内陷','前突'],['cornerLengthBias','嘴角长短差','右长','左长'],
 ['flank','唇翼厚度','薄','厚'],['smileWidth','唇弧转折','靠内','靠外'],
 ['upperRim','上唇外翻','内卷','外翻'],['lowerRim','下唇外翻','内卷','外翻'],
 ['lipSlope','唇线倾斜','左低','左高'],['lipNotch','唇珠突出','平坦','饱满']
]

// A preset replaces only the union of controls shown here. Identity, colour
// and all unrelated edits stay intact. The entire change is one undo step.
export const eyeLooks={
 '雨夜':{eyeOpen:-29,outerReach:40,outerTip:26,innerHook:-24,outerHook:12,tilt:23,lidTop:-27,lidFold:35,lowerRoll:24},
 '细长':{eyeSpan:32,eyeOpen:-36,innerReach:20,outerReach:39,innerTip:25,outerTip:40,lidTop:-20},
 '上挑':{tilt:46,outerReach:37,outerTip:36,outerHook:38,innerHook:-18,lidPeak:21},
 '圆杏':{eyeOpen:44,outerTip:-39,innerTip:-27,lidTop:41,lidBase:28,outerAperture:20},
 '下垂':{tilt:-38,outerHook:-36,outerReach:24,outerAperture:29,lidTop:14,lidPeak:-20},
 '深眶':{depth:38,lidFold:63,lowerRoll:28,innerReach:26,innerHook:-12,eyeOpen:-8}
}
export const lipLooks={
 '似笑':{smileArc:36,cornerHook:27,smirk:22,cornerReach:18,lipNotch:21},
 '平直':{smileArc:-16,lipArc:21,bow:-18,cornerHook:6,mouthTaper:25},
 '上扬':{corners:34,smileArc:46,cornerReach:27,cornerHook:23,lowerRim:21},
 '沉郁':{corners:-27,smileArc:-39,cornerHook:-27,cornerDepth:-28,lipArc:18},
 '薄唇':{upper:-44,lower:-28,mouthTaper:38,cornerReach:36,flank:-25,bow:8},
 '弓唇':{bow:47,bowSpan:25,lipNotch:36,upperRim:33,lowerRim:19,flank:22,cornerReach:-12}
}

export function lookValues(presets,preset){
 const fields=new Set(Object.values(presets).flatMap(Object.keys))
 return Object.fromEntries(Array.from(fields,key=>[key,preset[key]??0]))
}
export const patrolFeatures={
 ...lookValues(eyeLooks,eyeLooks['雨夜']),...lookValues(lipLooks,lipLooks['似笑']),
 beardGap:-16,beardBand:12,beardBase:19,beardSide:-27,beardChin:-14,beardLip:12,
 beardCurl:-23,beardGrey:-9
}
