// Absolute shape coordinates. Each zone interpolates between homologous
// vertices on the three neutral heads. No age or wardrobe is implied.
export const regions=[
 ['boneFrame','额颞与头骨'],['boneOrbit','眉弓与眼眶'],['boneCheek','颧骨与面颊'],
 ['boneNose','鼻梁与鼻翼'],['boneLips','人中与口唇'],['boneJaw','下颌与下巴'],['boneEar','耳廓']
]
export const blendFields=regions.map(([k,title])=>[k,title,'沈兰','周建山'])
export const allRegions=amount=>Object.fromEntries(regions.map(([k])=>[k,amount]))

export const detailFields=[
 [
   ['browWidth','上额宽度','窄','宽'],['malarSpan','颧弓外展','窄','宽'],
   ['malarPad','苹果肌厚度','薄','饱满'],['cheekDrop','面颊下垂','提拉','下垂'],
   ['jawDepth','下颌角前后','靠后','靠前'],['masseter','咬肌厚度','薄','厚'],
   ['jowl','下颌软肉','紧致','松垂'],['lowerThird','下庭长度','短','长'],
   ['chinPad','颏部厚度','平缓','饱满'],['mentalCrease','颏唇沟','平','深'],
   ['cheekBias','左右颊差','左丰','右丰'],['jawBias','下颌轴向','左偏','右偏']
 ],
 [
   ['glabella','眉心突出','平','突出'],['browPinch','眉头高低','低','高'],
   ['browBias','眉峰高低差','左高','右高'],['hood','上睑堆叠','平','厚'],
   ['tearTrough','泪沟深度','浅','深'],['bagHeight','眼袋位置','低','高']
 ],
 [
   ['radix','鼻根位置','低','高'],['hump','驼峰高度','平','高'],
   ['nasalAxis','鼻梁偏向','左','右'],['alar','鼻翼外展','内收','外展'],
   ['columella','鼻小柱长度','短','长'],['muzzle','口周饱满','平','饱满'],
   ['philtrumSpan','人中宽度','窄','宽'],['lipBias','嘴部偏向','左','右']
 ]
]
export const anatomyFields=[[...blendFields,...detailFields[0]],...detailFields.slice(1)]
export const anatomyKeys=new Set(anatomyFields.flat().map(([k])=>k))
