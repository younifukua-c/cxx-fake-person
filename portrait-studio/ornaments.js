// Stable slot IDs are independent of style names and thumbnail order.
export const pieces={
 ear:{
   bead:'圆珠耳钉',prism:'六爪钻钉',pearl:'珍珠耳钉',onyx:'黑曜隧道',square:'方糖切面',star:'北极星',daisy:'雏菊',clover:'四叶草',bolt:'闪电',spike:'锥形铆钉',studbar:'短刻线',cluster:'三连星',
   huggie:'贴耳圈',halo:'满月大圈',twins:'双轨银环',pave:'碎钻环',captive:'锁珠环',crescent:'新月',
   teardrop:'露滴坠',orbit:'星轨',chain:'长链',cross:'十字坠',chime:'风铃',compass:'罗盘星',lantern:'琥珀灯',leaf:'柳叶',comet:'彗尾',lotus:'流苏花'
 },
 cuff:{band:'耳骨宽夹',duet:'双线夹',trio:'三线夹',crest:'嵌石耳夹',vine:'绕藤',coral:'三珠夹'},
 specs:{round:'细圆框',boston:'波士顿框',rect:'窄矩形',aviator:'飞行员',hex:'六角框',cat:'猫眼',club:'眉线框',oct:'八角框',bold:'黑胶方框',retro:'复古大圆框'},
 nose:{pin:'微光钉',crystal:'宝石钉',petal:'花瓣钉',arc:'细鼻环',sleeve:'双鼻环',beaded:'锁珠鼻环'},
 brow:{bar:'眉骨双珠',stud:'眉尾方钉',ring:'单眉环',pair:'双眉环',thorn:'短锥眉钉',line:'三点连线'}
}
export const finishes={
 metal:{sun:['香槟金','#eabd72'],moon:['铂银','#dce5ed'],rose:['玫瑰金','#e79982'],iron:['枪灰','#565961'],night:['哑黑','#202029'],brass:['古铜','#ac6c39']},
 stone:{jade:['翡翠','#21b68d'],wine:['石榴红','#ce2952'],sea:['湖蓝','#2e91de'],violet:['紫晶','#9a68e6'],honey:['琥珀','#f89025'],ice:['冰晶','#d0effa'],pink:['蔷薇','#ff86be'],jet:['曜石','#1c202d']},
 lens:{clear:['透明','#cae7f3',.075],smoke:['烟灰','#10141d',.83],tea:['茶棕','#61301b',.65],pine:['墨绿','#123831',.71],blue:['冰蓝','#307fcd',.42],plum:['梅紫','#7e365f',.46]}
}
export const groups={ear:'耳饰',cuff:'耳夹',specs:'眼镜',nose:'鼻饰',brow:'眉饰'}
export const sides={both:'双侧',left:'左侧',right:'右侧'}
export const slots=(group,side)=>group==='specs'?['specs']:(side==='both'?['left','right']:[side]).map(s=>group+'_'+s)
const wearables=Object.entries(pieces).flatMap(([k,v])=>slots(k,'both').map(slot=>[slot,{none:'无',...v}]))
export const accessoryOptions={...Object.fromEntries(wearables),...finishes}
export const noAccessories=Object.fromEntries(Object.entries(accessoryOptions).map(([key,v])=>[key,Object.keys(v)[0]]))
export const jewelrySets={
 frost:['霜降','teardrop','duet','round','none','none','moon','ice','clear'],
 summer:['夏夜','daisy','coral','cat','pin','none','sun','jade','tea'],
 night:['夜行','chain','band','aviator','arc','bar','iron','wine','smoke'],
 dusk:['暮光','orbit','crest','hex','none','stud','rose','violet','plum'],
 tide:['潮汐','pave','vine','boston','crystal','none','moon','sea','blue'],
 scout:['林间','compass','trio','club','none','line','brass','honey','pine']
}
export function accessoriesFor(key){
 const [,ear,cuff,specs,nose,brow,metal,stone,lens]=jewelrySets[key]
 return {...noAccessories,ear_left:ear,ear_right:ear,cuff_right:cuff,specs,nose_left:nose,brow_right:brow,metal,stone,lens}
}
