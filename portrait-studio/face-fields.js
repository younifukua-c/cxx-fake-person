import {beardGrowth,browGrowth} from './follicles.js'
import {shoulderFields,armFields} from './arm-shape.js'

// All distances in the deformer use the neutral head, in millimetres.
// Regional blends use the same order as the homologous face masks.
export const profileFields=[
 ['frameStudy','头面轮廓'],['orbitStudy','眼眶轮廓'],['cheekStudy','颊面轮廓'],
 ['noseStudy','鼻部轮廓'],['lipStudy','口周轮廓'],['mandibleStudy','下庭轮廓'],['earStudy','耳廓轮廓']
].map(([id,name])=>[id,name,'圆润','棱角'])
const sides=(id,label,min,max)=>[['Left','左'],['Right','右']].map(([suffix,name])=>[id+suffix,name+label,min,max])
export const eyeTuning=[
 ['lidGap','上下睑间距','缩小','拉开'],['upperMargin','上眼睑高度','压低','抬高'],
 ['lowerMargin','下眼睑高度','降低','抬高'],['outerEyeY','眼尾高度','降低','抬高'],
 ...sides('innerEyeY','眼头高度','降低','抬高'),
 ['socketWidth','眼眶宽度','窄','宽'],['socketHeight','眼眶高度','扁','圆'],
 ['upperPeakX','上睑最高点','靠眼头','靠眼尾'],['lowerPeakX','下睑最低点','靠眼头','靠眼尾']
]
const contourFields=[
 ['cheekApron','下颊横向厚度','内收','宽厚'],['cheekRise','颊肉重心','靠下','靠上'],
 ['jawCurve','下颌弧度','方折','圆弧'],['chinApron','颏下垂坠','收起','下垂'],
 ['jawThroat','颏颈过渡','分明','平缓'],['neckFlare','颈根展开','收窄','展开'],
 ...sides('padDepth','面颊前凸','内收','凸起'),...sides('mandibleWidth','下颌角宽度','内收','外移')
]
const socketFields=[
 ['ridgeTail','外眉弓突出','平缓','高耸'],['socketRoof','上眼窝凹深','平缓','内凹'],
 ['innerCushion','内眼角皮褶厚度','薄','厚'],['rimPad','眶下脂肪延伸','向内','向外'],
 ['limbus','虹膜外环深度','柔和','浓深'],['irisGold','虹膜内环色温','冷灰','金棕'],
 ...sides('peakLift','眉峰高度','低','高'),...sides('browStart','眉头位置','靠内','靠外'),
 ...sides('lidLift','上睑高度','低','高'),...sides('lowerLid','下睑高度','低','高'),
 ...sides('cornerTilt','外眦高低','低','高')
]
const profileNose=[
 ['bridgeSlope','鼻梁侧坡','陡峭','缓坡'],['tipDrop','鼻尖垂度','上翘','下垂'],
 ['lipSupport','口角周围支撑','内陷','平顺'],['chinSlope','唇下斜面','内收','平缓'],
 ...sides('wingSpread','鼻翼宽度','内收','外展'),...sides('lipTurn','嘴角弧度','下压','提起'),
 ...sides('lipLength','嘴角长度','收窄','拉长')
]
export const skinFields=[
 ['skinGrain','微纹反差','柔和','锐利'],['cheekGlow','两颊油光','哑光','光泽'],
 ['noseGlow','鼻部油光','哑光','光泽'],['browShade','眉毛底色','淡','深']
]
export const malarFields=[
 ...profileFields,...contourFields,
 ['malarFront','颧骨前突','平缓','向前'],['malarCenter','颧峰间距','靠鼻','靠耳'],
 ['malarAngle','颧弓斜度','外低','外高'],['malarEdge','颧骨锐度','柔和','分明'],
 ['archFlare','颧弓外翻','内收','扩张'],['archZ','颧弓前后','后移','前移'],
 ['infraHollow','颧下凹陷','平顺','深凹'],['malarBalance','颧峰高低差','左低','左高'],
 ['midLength','中庭长度','短','长'],['orbitalShelf','眶下缘前突','平','凸'],
 ['canineFossa','鼻基底凹陷','饱满','凹入'],['zygoPlane','面中平整度','起伏','平展'],
 ['cheekFat','两颊肉感','精瘦','丰厚'],['subchin','双下巴','收紧','丰厚']
]
export const lashFields=[
 ['lashLength','上睫毛长度','短','长'],['lashCurl','上睫毛卷翘','下垂','翘起'],
 ['lashDensity','上睫毛密度','无','浓密'],['lashFan','上睫毛展开','收拢','扇形'],
 ['lashGauge','睫毛粗细','纤细','粗实'],['lashShade','睫毛颜色','浅棕','墨黑'],
 ['lowerLash','下睫毛长度','短','长'],['lowerDensity','下睫毛密度','无','浓密']
]
export const lidFields=[
 ...eyeTuning,
 ...socketFields,
 ['medialVeil','内眦覆皮','显露','遮盖'],['medialSlope','内眦倾角','平缓','陡峭'],
 ['creaseHeight','上睑褶线高度','低','高'],['creaseFan','眼褶展开','平行','扇形'],
 ['lidVolume','上眼皮厚度','薄','饱满'],['upperPad','眉下脂肪','薄','饱满'],
 ['outerPad','外眦包覆','显露','包覆'],['lowerSweep','下睑走向','内低','外低']
]
export const noseFields=[
 ...profileNose,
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
export const contourControls=[...profileFields,...contourFields,...socketFields,...profileNose,...skinFields]
export const recentFields=[...lashFields,...throatFields,['palmSeed'],...contourControls,...beardGrowth,...browGrowth,...eyeTuning,
 ...shoulderFields,...armFields]
export const optionalShape=new Set([...malarFields,...vermilionFields,...noseFields,...lidFields,...recentFields,...massFields].map(f=>f[0]))
