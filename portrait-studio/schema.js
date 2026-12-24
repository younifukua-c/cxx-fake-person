import {closet,originals} from './clothes.js'
import {accessoryOptions,noAccessories} from './ornaments.js'
import {shapeValues} from './jewel-fit.js'
import {hairs} from './hairstyles.js'
import {validateStory} from './story.js'
import {beardOptions,beardNames,beardFields,followCut} from './beards.js'
import {beardGrowth,browGrowth} from './follicles.js'
import {eyeFields,lipFields} from './features.js'
import {allRegions,anatomyKeys,anatomyFields} from './anatomy.js'
import {malarFields,vermilionFields,optionalShape,noseFields,lidFields,lashFields,massFields,throatFields,skinFields} from './face-fields.js'
import {readLayer,readMaps} from './detail-data.js'
import {palmSeed} from './palm-pattern.js'
import {shoulderFields,armFields} from './arm-shape.js'
const previous = [
 ['轮廓','头形与骨相',[
 ['head','头部大小','小','大'],['skull','颅顶高度','低','高'],['width','脸宽','窄','宽'],['length','脸长','短','长'],
 ['temple','太阳穴','内收','饱满'],['cheek','颧骨突出','平缓','立体'],['hollow','面颊凹陷','丰润','精瘦'],
 ['jaw','下颌宽度','收窄','方阔'],['chin','下巴长度','短','长'],['chinOut','下巴前突','内收','前突']]],
 ['眉眼','眉骨与眼神',[
 ['brow','眉骨高度','低','高'],['browDepth','眉骨前突','平缓','突出'],['spacing','眼间距','近','远'],
 ['eyeHeight','双眼位置','低','高'],['eyeOpen','睁眼幅度','眯起','睁开'],['tilt','眼轴倾角','下垂','上扬'],
 ['bags','眼下起伏','平滑','明显'],['iris','虹膜亮度','深','浅'],['glint','眼神光','柔和','明亮']]],
 ['鼻唇','鼻子与嘴唇',[
 ['bridge','山根高度','低','高'],['nose','鼻尖前突','平','挺'],['noseLength','鼻长','短','长'],['wing','鼻翼宽度','窄','宽'],
 ['mouth','嘴宽','窄','宽'],['lip','唇厚','薄','厚'],['corners','嘴角','下垂','上扬'],['mouthY','嘴部位置','低','高']]],
 ['毛发','Groom · 毛发',[
 ['volume','蓬松度','服帖','蓬松'],['curl','自然微卷','舒展','卷曲'],['sweep','额前偏分','左','右'],['fringe','刘海长度','短','长'],
 ['side','耳侧层次','收拢','外翻'],['nape','后发长度','短','长'],['grey','灰发比例','乌黑','花白'],['density','发丝浓度','轻盈','浓密'],
 ['strand','发丝明暗','墨黑','浅棕'],['shine','发丝光泽','干爽','湿亮'],['beard','胡须浓度','淡','浓'],['browHair','眉毛浓度','淡','浓']]],
 ['皮肤','皮肤与光泽',[
 ['tone','肤色明度','深','浅'],['warm','肤色冷暖','冷','暖'],['blush','面部血色','淡','红润'],['rough','表面粗糙度','湿润','干爽'],
 ['spec','皮肤高光','弱','强'],['normal','毛孔起伏','柔和','清晰'],['soft','透光近似','冷硬','柔和'],['age','眼周纹理','平滑','深刻']]],
 ['体型','全身比例',[
 ['body','躯干宽度','窄','宽'],['shoulders','肩宽','内收','外展'],['neck','颈部宽度','细','粗'],['neckY','颈长','短','长'],
 ['slope','肩斜度','平肩','溜肩'],['chest','上身厚度','薄','厚'],['torso','躯干长度','短','长'],['waist','腰围','收','宽'],['hip','胯宽','窄','宽'],
 ['arm','手臂长度','短','长'],['armWidth','上臂围度','细','粗'],['hands','手掌大小','小','大'],['legs','腿长比例','短','长'],['legWidth','腿部围度','细','粗'],['stance','双腿间距','窄','宽'],['foot','鞋码','小','大']]]
]
export const common=[['years','年龄','18 岁','90 岁'],['wear','沧桑度','清新','风霜']]
export const range=id=>id==='years'?[18,90,43]:[-100,100,0]
const extra=[
 [['forehead','额头前倾','后倾','饱满'],['occiput','后脑深度','扁平','圆润'],['cheekY','颧骨高度','低','高'],['mid','面中饱满','凹','凸'],
 ['jawY','下颌角高度','低','高'],['chinWidth','下巴宽度','尖','方'],['chinCleft','下巴沟','平滑','明显'],['asym','下巴偏向','左','右']],
 [['browArc','眉峰弧度','平','弯'],['browTail','眉尾倾斜','低','高'],['browGap','眉头间距','近','远'],['browSize','眉形粗细','细','粗'],
 ['eyeSpan','眼裂宽度','窄','宽'],['depth','眼窝深度','浅','深'],['innerEye','眼头高度','向下','上提'],['eyeBias','双眼高低差','左高','右高'],
 ['innerTip','内眼角尖度','圆钝','尖长'],['outerTip','外眼角尖度','圆钝','尖长'],['eyeArc','眼角弧度','平直','弯曲'],
 ['lidTop','上眼睑弧度','平直','高拱'],['lidBase','下眼睑弧度','平直','圆弧'],['lidPeak','眼睑弧顶','靠内','靠外'],
 ['irisSize','虹膜大小','小','大'],['pupil','瞳孔大小','小','大'],['white','眼白亮度','暗','亮'],['redEye','眼角血色','清透','红润']],
 [['bridgeWidth','鼻梁宽度','窄','宽'],['tipWidth','鼻头宽度','窄','宽'],['noseTilt','鼻尖翘度','下垂','上翘'],['noseShift','鼻尖偏向','左','右'],
 ['nostril','鼻翼高度','低','高'],['philtrum','人中沟深度','浅','深'],['upper','上唇厚度','薄','厚'],['lower','下唇厚度','薄','厚'],
 ['pout','唇部前突','收','凸'],['bow','唇峰','平','尖'],['smirk','嘴角高低差','左高','右高'],['lipTone','嘴唇血色','淡','深'],
 ['smileArc','嘴角弧度','下弯','上弯'],['mouthTaper','嘴角尖度','圆润','尖细'],['lipArc','唇线弧度','下凹','上拱'],['bowSpan','唇峰间距','窄','宽']],
 [['line','发际线高度','低','高'],['widow','美人尖','平','尖'],['templeHair','额角后移','向前','后移'],['sideburn','鬓角长度','短','长'],
 ['crown','发根支撑','贴头','高耸'],['waves','卷曲疏密','大弯','小卷'],['ends','发尾外翻','内扣','外翻'],['fly','碎发散度','整齐','蓬乱'],
 ['hue','发色冷暖','冷黑','暖棕'],['tips','发尾明度','暗','亮'],['salt','两鬓斑白','深','银白'],['beardGrey','胡须灰度','黑','白'],['beardLength','胡须长度','短','长']],
 [['fold','法令纹深度','浅','深'],['foldLength','法令纹长度','短','长'],['foreheadLines','抬头纹','平滑','明显'],['frown','眉间纹','平滑','明显'],
 ['crow','鱼尾纹','平滑','深刻'],['marionette','嘴角纹','浅','深'],['freckle','雀斑','少','多'],['spots','色斑','淡','明显'],['sunburn','鼻尖泛红','淡','明显'],
 ['shadow','眼下暗沉','淡','深'],['moisture','雨水附着','干燥','湿润'],['pore','毛孔对比','平滑','粗粝']],
 [['bust','胸部饱满度','平','丰满'],['bustY','胸部高度','低','高'],['bustSpan','胸部间距','近','远'],['pec','胸肌宽度','窄','宽'],
 ['belly','腹部前突','收紧','突出'],['back','背厚','薄','厚'],['seat','臀部厚度','薄','厚'],['forearm','前臂围度','细','粗'],
 ['thigh','大腿围度','细','粗'],['calf','小腿围度','细','粗'],['ankle','脚踝宽度','细','粗'],['footWidth','鞋楦宽度','窄','宽']]
]
const additions=[malarFields,[...eyeFields,...lidFields,...lashFields,...browGrowth],[...lipFields,...vermilionFields,...noseFields],[...beardFields,...beardGrowth],skinFields,[...massFields,...throatFields,...shoulderFields,...armFields]]
const addedIds=new Set(additions.flat().map(([key])=>key))
export const sections=previous.map(([name,label,fields],i)=>[name,label,[...fields,...extra[i],...additions[i],...anatomyFields[i]??[]]])
sections.push(['耳朵','耳廓与耳垂',[
 ['earTip','耳尖程度','圆润','尖翘'],['earSize','耳朵大小','小','大'],['earY','耳位高度','低','高'],['earZ','耳位前后','后移','前移'],
 ['earFlare','招风程度','贴头','外展'],['earTilt','耳廓倾角','向后','向前'],['earRim','耳轮宽度','窄','宽'],['lobe','耳垂长度','短','长'],
 ['lobeWidth','耳垂厚度','薄','厚'],['earBias','双耳高低差','左高','右高']]],
 ['手部','手掌与手指',[
 ['palmWidth','掌宽','窄','宽'],['palmDepth','掌厚','薄','厚'],['palmLength','掌长','短','长'],['fingerWidth','手指粗细','细','粗'],
 ['thumb','拇指长度','短','长'],['index','食指长度','短','长'],['middle','中指长度','短','长'],['ring','无名指长度','短','长'],['pinkie','小指长度','短','长'],
 ['spread','指缝张开','并拢','张开'],['curlHand','指尖弯曲','放松','弯曲'],['nails','指甲长度','短','长'],['nailWidth','甲面宽度','窄','宽'],
 ['handAge','手纹与青筋','细腻','粗粝'],['handTone','手部肤色','深','浅']]])
export const ids=[...common.map(a=>a[0]),...sections.flatMap(s=>s[2].map(a=>a[0]))]
const fineFields=new Set([0,1,2,4,5,6].flatMap(i=>sections[i][2].map(([id])=>id)))
export const stepSize=k=>fineFields.has(k)?.1:1
const draftName='顾卫东 · 习作'
export const zero={...Object.fromEntries(ids.map(id=>[id,range(id)[2]])),palmSeed:palmSeed(draftName)}
export const format='pineveil.gu.studio/8'
export const resources={
 ...closet,...accessoryOptions,
 hair:hairs,gender:{male:'男',female:'女'},
 pigment:{base:'原肤',ivory:'象牙白',rose:'冷白',sand:'暖黄',honey:'蜜色',tan:'古铜',umberSkin:'深棕',ebony:'深黑'},
 texture:{original:'原生',porcelain:'瓷肌',velvet:'细腻',grain:'粗粝',acne:'痘痘',crater:'凹坑',speckle:'雀斑',pock:'麻子'},
 beard:beardNames,...beardOptions,
 iris:{umber:'深茶',walnut:'浅褐',olive:'榛绿',slate:'灰蓝'},
 skin:{natural:'自然',dew:'雨夜',field:'风霜',silk:'柔和'}
}
export const base='MH_GuWeidong'
export const defaultParts={...originals,...noAccessories,...followCut,hair:'Hair_L_MessyClumps',gender:'male',pigment:'base',texture:'original',beard:'ranger',iris:'umber',skin:'natural'}
export const initial=(identity=draftName)=>({format,base,name:draftName,parts:{...defaultParts},values:{...zero,palmSeed:palmSeed(identity)},fitting:shapeValues()})
export function validate(data,recordId){
 const legacy=data?.format==='pineveil.gu.studio/1'
 const v2=data?.format==='pineveil.gu.studio/2'
 const v3=data?.format==='pineveil.gu.studio/3'
 const v4=data?.format==='pineveil.gu.studio/4'
 const v5=data?.format==='pineveil.gu.studio/5'
 const v6=data?.format==='pineveil.gu.studio/6'
 const beforeV7=legacy||v2||v3||v4||v5||v6
 if(data?.base!==base||(!beforeV7&&data.format!=='pineveil.gu.studio/7'&&data.format!==format))throw Error('需要造型室第 1 至 8 版参数')
 if(typeof data.name!=='string'||!data.name.trim()||data.name.length>42)throw Error('名称需为 1 至 42 个字符')
 const parts={}
 for(const [key,options] of Object.entries(resources)){
   const added=(beforeV7&&Object.hasOwn(beardOptions,key))||((legacy||v2||v3||v4)&&Object.hasOwn(accessoryOptions,key))||
    ((legacy||v2||v3)&&Object.hasOwn(closet,key))||(legacy&&key==='gender')||((legacy||v2)&&['pigment','texture'].includes(key))
   const value=added?defaultParts[key]:data.parts?.[key]
   if(typeof value!=='string'||!Object.hasOwn(options,value))throw Error('未知部件 · '+key)
   parts[key]=value
 }
 const story=validateStory(data.story)
 const values=normalize(data.values,legacy,beforeV7,data.format!==format)
 // Prefer persistent identity for old local records. Standalone legacy JSON
 // lacks one, so only that migration falls back to the original name.
 if(!Object.hasOwn(data.values,'palmSeed'))values.palmSeed=palmSeed(recordId||data.name.trim())
 if(data.format!==format&&parts.gender==='female')Object.assign(values,allRegions(-100))
 return {format,base,name:data.name.trim(),parts,values,fitting:shapeValues(data.fitting),...readLayer(data.details),...readMaps(data.maps),...(story?{story}:{})}
}
export function normalize(raw,legacy=false,beforeV7=false,beforeV8=false){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('参数格式无效')
 const out={...zero}
 if(Object.hasOwn(raw,'palmSeed')){
   if(!Number.isInteger(raw.palmSeed)||raw.palmSeed<0||raw.palmSeed>0xffffffff)throw Error('掌纹编号无效')
   out.palmSeed=raw.palmSeed
 }
 // Drafts opened while the v2 editor was being assembled precede the
 // last set of eye and lip curves. Only those fields may be omitted.
 const curves=['innerTip','outerTip','eyeArc','lidTop','lidBase','lidPeak','smileArc','mouthTaper','lipArc','bowSpan']
 const early=!legacy&&curves.every(k=>!Object.hasOwn(raw,k))
 for(const k of legacy?previous.flatMap(s=>s[2].map(a=>a[0])):ids){
  if(beforeV8&&anatomyKeys.has(k))continue
  if(optionalShape.has(k)&&!Object.hasOwn(raw,k))continue
  if(beforeV7&&addedIds.has(k))continue
  if(early&&curves.includes(k))continue
  const n=raw[k]
  const [min,max]=range(k)
  if(!Number.isFinite(n)||!Number.isInteger(stepSize(k)===1?n:n*10)||n<min||n>max)throw Error('参数不完整或超出范围 · '+k)
  out[k]=n
 }
 return out
}
