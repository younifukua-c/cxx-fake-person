// One set of edits for the fitting pose and the articulated coat. Positive
// X is the wearer's left. Offsets are in the inspection rig's local units.
export const shoulderFields=[
 ['shoulderY','肩膀高度','下沉','上提'],['shoulderZ','肩膀前后','后展','前扣'],
 ['shoulderBias','双肩高低差','右肩高','左肩高'],['shoulderSpanBias','双肩宽度差','右肩宽','左肩宽'],
 ['trapezius','斜方肌厚度','平缓','厚实'],['deltoid','肩头饱满度','平薄','圆厚'],
 ['clavicleY','锁骨高度','下移','上移'],['clavicleRidge','锁骨起伏','平顺','突出'],
 ['shoulderFront','肩前厚度','收薄','加厚'],['shoulderRear','后肩厚度','收薄','加厚'],
 ['scapula','肩胛骨起伏','平缓','突出'],['axillaY','腋窝高度','下降','上提'],
 ['axillaWidth','腋下胸宽','内收','外扩']
]
export const armFields=[
 ['armY','手臂高度','低','高'],['armX','臂根间距','靠近','分开'],['armZ','臂根前后','靠后','靠前'],
 ['upperLength','上臂长度','短','长'],['lowerLength','前臂长度','短','长'],
 ['elbowX','手肘外展','内收','外展'],['elbowZ','手肘前后','靠后','靠前'],
 ['elbowWidth','手肘粗细','细','粗'],['wristX','手腕外展','内收','外展'],
 ['wristZ','手腕前后','靠后','靠前'],['wristWidth','手腕粗细','细','粗']
]
export const armKeys=new Set([...shoulderFields,...armFields].map(([key])=>key))

export function armShape(v,sign){
 return {
   shoulderX:sign*13*v.shoulderSpanBias,
   shoulderY:23*v.shoulderY+sign*13*v.shoulderBias,
   shoulderZ:22*v.shoulderZ,
   rootX:14*v.armX,rootY:15*v.armY,rootZ:15*v.armZ,
   ridge:14*v.trapezius,cap:.16*v.deltoid,
   upper:.105*v.upperLength,lower:.105*v.lowerLength,
   elbowX:24*v.elbowX,elbowZ:30*v.elbowZ,elbowScale:.125*v.elbowWidth,
   wristX:27*v.wristX,wristZ:34*v.wristZ,wristScale:.145*v.wristWidth
 }
}
