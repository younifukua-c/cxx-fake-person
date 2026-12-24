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
export const eyeSizes={
 '细眯':{eyeSpan:-6,eyeOpen:-51,lidTop:-14,lidBase:-13},
 '自然':{},
 '大眼':{eyeSpan:70,eyeOpen:68,lidGap:14,lidTop:38,lidBase:7,innerAperture:16,outerAperture:28},
 '圆大眼':{eyeSpan:67,eyeOpen:78,lidGap:34,lidTop:49,lidBase:24,innerAperture:31,outerAperture:43},
 '宽杏眼':{eyeSpan:94,eyeOpen:61,lidTop:47,lidBase:10,innerAperture:34,outerAperture:18},
 '明眸':{eyeSpan:84,eyeOpen:97,lidTop:62,lidBase:22,innerAperture:28,outerAperture:48}
}
export const eyelids={
 '单眼皮':{lidFold:-100,creaseHeight:-44,medialVeil:54,lidVolume:35,upperPad:26,outerPad:18,hood:23},
 '内双':{lidFold:-16,creaseHeight:-58,creaseFan:43,medialVeil:51,lidVolume:18,upperPad:20,outerPad:8,hood:24},
 '双眼皮':{lidFold:52,creaseHeight:16,creaseFan:12,medialVeil:10,lidVolume:12},
 '开扇双':{lidFold:59,creaseHeight:3,creaseFan:79,medialVeil:45,lidVolume:8,upperPad:6},
 '平行双':{lidFold:61,creaseHeight:43,creaseFan:-8,medialVeil:-13,lidVolume:14},
 '浅双':{lidFold:5,creaseHeight:7,creaseFan:15,medialVeil:18,lidVolume:13,upperPad:9}
}
export const lashLooks={
 '自然绒毛':{},
 '细疏短绒':{lashLength:-41,lashCurl:-42,lashDensity:-58,lashGauge:-39,lashShade:-25,lashFan:-32,lowerLash:-46,lowerDensity:-61},
 '短直':{lashLength:-37,lashCurl:-36,lashDensity:-17,lashGauge:-6,lowerLash:-27,lowerDensity:-14},
 '短密平直':{lashLength:-31,lashCurl:-39,lashDensity:61,lashGauge:4,lashFan:-18,lashShade:14,lowerLash:-33,lowerDensity:12},
 '细密平直':{lashLength:-9,lashCurl:-34,lashDensity:68,lashGauge:-36,lashFan:-23,lowerLash:-22,lowerDensity:16},
 '浓黑短硬':{lashLength:-23,lashCurl:-25,lashDensity:42,lashGauge:46,lashShade:57,lashFan:-8,lowerLash:-21,lowerDensity:-15},
 '疏长微垂':{lashLength:21,lashCurl:-59,lashDensity:-42,lashGauge:-11,lashFan:17,lowerDensity:-46},
 '粗疏下垂':{lashLength:-5,lashCurl:-68,lashDensity:-47,lashGauge:52,lashShade:12,lashFan:-19,lowerDensity:-28,lowerLash:-17},
 '浅棕轻薄':{lashLength:5,lashCurl:-8,lashDensity:-16,lashGauge:-27,lashShade:-59,lowerDensity:-35,lowerLash:-19},
 '微翘细疏':{lashLength:8,lashCurl:22,lashDensity:-39,lashGauge:-29,lashFan:12,lowerDensity:-57,lowerLash:-23},
 '眼尾舒展':{lashLength:22,lashCurl:4,lashDensity:8,lashGauge:-7,lashFan:82,lowerDensity:-27},
 '纤长':{lashLength:46,lashCurl:15,lashGauge:-22,lashFan:18,lowerLash:36},
 '根根分明':{lashCurl:36,lashDensity:-28,lashLength:24,lashFan:39,lashShade:40,lowerDensity:-29},
 '浓密卷翘':{lashLength:38,lashCurl:46,lashDensity:53,lashGauge:19,lashShade:56,lowerLash:25,lowerDensity:25},
 '无睫毛':{lashDensity:-100,lowerDensity:-100}
}
// A second pass only touches the lower row. Thickness and tint are shared.
export const lowerLashLooks={
 '短疏':{lowerLash:-45,lowerDensity:-54},'短密':{lowerLash:-34,lowerDensity:57},'自然':{},
 '长疏':{lowerLash:32,lowerDensity:-35},'长密':{lowerLash:37,lowerDensity:49},'无下睫毛':{lowerDensity:-100}
}
export const eyeLooks={
 '雨夜':{eyeOpen:-29,outerReach:40,outerTip:26,innerHook:-24,outerHook:12,tilt:23,lidTop:-27,lidFold:35,lowerRoll:24},
 '细长':{eyeSpan:32,eyeOpen:-36,innerReach:20,outerReach:39,innerTip:25,outerTip:40,lidTop:-20},
 '上挑':{tilt:46,outerReach:37,outerTip:36,outerHook:38,innerHook:-18,lidPeak:21},
 '圆杏':{eyeOpen:44,outerTip:-39,innerTip:-27,lidTop:41,lidBase:28,outerAperture:20},
 '下垂':{tilt:-38,outerHook:-36,outerReach:24,outerAperture:29,lidTop:14,lidPeak:-20},
 '深眶':{depth:38,lidFold:63,lowerRoll:28,innerReach:26,innerHook:-12,eyeOpen:-8}
}
export const lipLooks={
 '自然':{},
 '放松':{lipSeal:-42,upperCenter:12,lowerCenter:22,cornerDepth:-9,lipArc:9},
 '抿唇':{lipSeal:57,upper:-17,lower:-24,upperDepth:-21,lowerDepth:-20,cornerDimple:19},
 '柔弧':{seamWave:29,bowValley:22,lipBeadWidth:13,lowerLobes:23,lowerRim:9,smileArc:14},
 '似笑':{smileArc:36,cornerHook:27,smirk:22,cornerReach:18,lipNotch:21},
 '平直':{smileArc:-16,lipArc:21,bow:-18,cornerHook:6,mouthTaper:25},
 '上扬':{corners:23,smileArc:39,cornerReach:27,cornerHook:16,lowerRim:16},
 '沉郁':{corners:-24,smileArc:-31,cornerHook:-18,cornerDepth:-24,lipArc:13},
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
