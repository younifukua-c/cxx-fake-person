// All distances in the deformer use the neutral head, in millimetres.
export const malarFields=[
 ['malarFront','颧骨前突','平缓','向前'],['malarCenter','颧峰间距','靠鼻','靠耳'],
 ['malarAngle','颧弓斜度','外低','外高'],['malarEdge','颧骨锐度','柔和','分明'],
 ['archFlare','颧弓外翻','内收','扩张'],['archZ','颧弓前后','后移','前移'],
 ['infraHollow','颧下凹陷','平顺','深凹'],['malarBalance','颧峰高低差','左低','左高'],
 ['midLength','中庭长度','短','长'],['orbitalShelf','眶下缘前突','平','凸'],
 ['canineFossa','鼻基底凹陷','饱满','凹入'],['zygoPlane','面中平整度','起伏','平展'],
 ['cheekFat','两颊肉感','精瘦','丰厚'],['subchin','双下巴','收紧','丰厚']
]
export const lashFields=[
 ['lashLength','上睫毛长度','短','长'],['lashCurl','睫毛卷翘','下垂','翘起'],
 ['lashDensity','上睫毛密度','无','浓密'],['lashFan','睫毛展开','收拢','扇形'],
 ['lashGauge','睫毛粗细','纤细','粗实'],['lashShade','睫毛颜色','浅棕','墨黑'],
 ['lowerLash','下睫毛长度','短','长'],['lowerDensity','下睫毛密度','无','浓密']
]
export const lidFields=[
 ['medialVeil','内眦覆皮','显露','遮盖'],['medialSlope','内眦倾角','平缓','陡峭'],
 ['creaseHeight','上睑褶线高度','低','高'],['creaseFan','眼褶展开','平行','扇形'],
 ['lidVolume','上眼皮厚度','薄','饱满'],['upperPad','眉下脂肪','薄','饱满'],
 ['outerPad','外眦包覆','显露','包覆'],['lowerSweep','下睑走向','内低','外低']
]
export const noseFields=[
 ['rootSpan','鼻根宽度','窄','宽'],['rootDepth','鼻根深浅','低平','高挺'],
 ['dorsum','鼻背横截面','尖窄','圆宽'],['tipRound','鼻尖圆度','棱角','圆润'],
 ['alarRoll','鼻翼厚度','薄','饱满'],['alarBase','鼻翼根部位置','靠内','靠外'],
 ['nostrilTilt','鼻孔倾角','内低','外低'],['alarCrease','鼻翼沟深度','浅','深'],
 ['septum','鼻小柱宽度','窄','宽'],['noseBase','鼻底前后','收','凸']
]
export const vermilionFields=[
 ['lipSeal','闭唇压合','松弛','抿紧'],['seamWave','唇缝波形','单弧','双弧'],
 ['upperCenter','上唇中部高度','收窄','加高'],['lowerCenter','下唇中部高度','收窄','加厚'],
 ['bowValley','唇峰谷深','平缓','深凹'],['lipBeadWidth','唇珠宽度','窄','宽'],
 ['upperDepth','上唇前后','内收','前凸'],['lowerDepth','下唇前后','内收','前凸'],
 ['lowerLobes','下唇双瓣','平整','分明'],['cornerDimple','嘴角凹窝','平滑','深陷']
]
export const massFields=[
 ['adiposity','整体丰腴度','精瘦','肥胖'],['bellyDrop','腹部重心','上腹','下腹'],
 ['flanks','腰侧厚度','内收','外扩'],['gut','腹部圆度','平直','圆隆']
]
export const throatFields=[
 ['larynx','喉结突出程度','平缓','明显'],['larynxY','喉结位置','低','高'],['larynxWidth','喉结宽度','窄','宽']
]
export const recentFields=[...lashFields,...throatFields,['palmSeed']]
export const optionalShape=new Set([...malarFields,...vermilionFields,...noseFields,...lidFields,...recentFields,...massFields].map(f=>f[0]))
