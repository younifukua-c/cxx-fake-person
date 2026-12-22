export const sections = [
 ['轮廓','头形与骨相',[
 ['head','头部大小','小','大'],['skull','颅顶高度','低','高'],['width','脸宽','窄','宽'],['length','脸长','短','长'],
 ['temple','太阳穴','内收','饱满'],['cheek','颧骨突出','平缓','立体'],['hollow','面颊凹陷','丰润','精瘦'],
 ['jaw','下颌宽度','收窄','方阔'],['chin','下巴长度','短','长'],['chinOut','下巴前突','内收','前突']]],
 ['眉眼','眉骨与眼神',[
 ['brow','眉骨高度','低','高'],['browDepth','眉骨前突','平缓','突出'],['spacing','眼间距','近','远'],
 ['eyeHeight','眼睛高度','低','高'],['eyeOpen','眼睑开合','收敛','睁开'],['tilt','外眼角','下垂','上扬'],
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
 ['body','躯干宽度','窄','宽'],['shoulders','肩部展开','内收','外展'],['neck','颈部宽度','细','粗'],['neckY','颈长','短','长'],
 ['slope','肩斜度','平肩','溜肩'],['chest','上身厚度','薄','厚'],['torso','躯干长度','短','长'],['waist','腰围','收','宽'],['hip','胯宽','窄','宽'],
 ['arm','手臂长度','短','长'],['armWidth','上臂围度','细','粗'],['hands','手掌大小','小','大'],['legs','腿长比例','短','长'],['legWidth','腿部围度','细','粗'],['stance','双腿间距','窄','宽'],['foot','鞋码','小','大']]]
]
export const ids=sections.flatMap(s=>s[2].map(a=>a[0]))
export const zero=Object.fromEntries(ids.map(id=>[id,0]))
export const format='pineveil.gu.studio/1'
export const resources={
 hair:{Hair_M_Layered:'中长层次',Hair_S_Messy:'凌乱短发',Hair_M_BobMessy:'蓬松微卷',Hair_L_MessyClumps:'长发分束',
   Hair_M_SideSweptFringe:'中分斜刘海',Hair_S_SlickBack:'后梳短发',Hair_S_Casual:'自然短发',Hair_S_SweptUp:'向上抓梳',
   Hair_S_BrushCut:'贴头短寸',Hair_M_BobCurly:'中长卷发',game:'游戏原发',none:'无发'},
 beard:{ranger:'短须',chin:'下巴短须',lip:'唇须',clean:'剃净'},
 iris:{umber:'深茶',walnut:'浅褐',olive:'榛绿',slate:'灰蓝'},
 skin:{natural:'自然',dew:'雨夜',field:'风霜',silk:'柔和'}
}
export const base='MH_GuWeidong'
export const defaultParts={hair:'Hair_L_MessyClumps',iris:'umber',beard:'ranger',skin:'natural'}
export const initial=()=>({format,base,name:'顾卫东 · 习作',parts:{...defaultParts},values:{...zero}})
export function validate(data){
 if(data?.base!==base||data.format!==format)throw Error('需要顾卫东造型台第 1 版参数')
 if(typeof data.name!=='string'||!data.name.trim()||data.name.length>42)throw Error('名称需为 1 至 42 个字符')
 const parts={}
 for(const [key,options] of Object.entries(resources)){
   const value=data.parts?.[key]
   if(typeof value!=='string'||!Object.hasOwn(options,value))throw Error('未知部件 · '+key)
   parts[key]=value
 }
 return {format,base,name:data.name.trim(),parts,values:normalize(data.values)}
}
export function normalize(raw){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('参数格式无效')
 const out={...zero}
 for(const k of ids){
  const n=raw[k]
  if(!Number.isInteger(n)||n < -100||n>100)throw Error('参数不完整或超出范围 · '+k)
  out[k]=n
 }
 return out
}
