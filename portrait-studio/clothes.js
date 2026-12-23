// Resource IDs are persisted, outfit shortcuts are only recipes for the four slots.
export const closet={
 jacket:{
   ranger:['林场夹克','原款 · 羊羔绒领','#535344'],
   alpine:['雪线羽绒服','靛蓝 · 分仓绗缝','#294466'],
   rescue:['山地救援服','橙红 · 反光带','#cd5021'],
   mariner:['海员大衣','墨蓝 · 双排扣','#263346'],
   nordic:['雪松毛衣','燕麦 · 北欧提花','#ccae87'],
   racer:['骑行皮衣','栗红 · 斜拉链','#703531'],
   denim:['旧牛仔衣','石洗蓝 · 明线','#537494'],
   forest:['守夜棉服','松绿 · 菱格绗缝','#445442'],
   campus:['棒球夹克','勃艮第红 · 奶油拼袖','#842d43'],
   timber:['伐木衫','赤陶红 · 大格呢','#af3b2c'],
   storm:['海岸雨衣','姜黄 · 防风门襟','#db9228'],
   sailor:['水手毛衫','象牙白 · 海军条纹','#d8d1b8'],
   marsh:['苔原野战衣','沼绿 · 碎斑迷彩','#899065'],
   city:['长款呢大衣','炭灰 · 细条纹','#44404a'],
   polar:['极地派克服','冰蓝 · 深色拼肩','#a9cad1'],
   track:['田径外套','孔雀蓝 · 复古撞色','#1d626d'],
   hearth:['炭灰开衫','绞花针织 · 格衬衫领','#474246'],
   plum:['梅紫衫与围裙','亚麻围裙 · 贴袋','#753852']
 },
 lining:{
   plaid:['灰绿格衬衫','原款','#444649'],flannel:['红黑法兰绒','磨毛粗格','#813c38'],
   chambray:['水洗蓝衬衫','细斜纹','#7196ab'],twill:['米白衬衫','细条纹','#d9c6a4'],
   gingham:['蓝白格衬衫','方格织纹','#b1c6d5'],cord:['栗色灯芯绒','竖向绒棱','#884c30'],
   rugby:['橄榄球衫','海军蓝 · 宽条','#213250'],linen:['亚麻衬衫','苔绿 · 麻节','#879370']
 },
 trousers:{
   field:['林场工装裤','原款','#544844'],indigo:['靛蓝牛仔裤','水洗斜纹','#344b68'],
   khaki:['沙色帆布裤','厚帆布','#ac8761'],coal:['石墨户外裤','加固护膝','#30333c'],
   lichen:['林地迷彩裤','地衣绿 · 迷彩','#8a906a'],chalk:['粉笔纹西裤','深灰蓝 · 细条纹','#374150'],
   runner:['训练长裤','墨绿 · 侧边织带','#1c3938'],rust:['红土工装裤','砖红 · 膝部压线','#9b4934']
 },
 boots:{
   trek:['登山靴','原款','#58372c'],black:['黑色皮靴','油蜡面','#242427'],
   suede:['小麦色短靴','麂皮','#ba8751'],oxblood:['酒红皮靴','擦色皮革','#63322a'],
   snow:['雪地靴','米白 · 黒色包头','#d7cdb7'],trail:['越野靴','棕绿 · 橙色滚条','#516040'],
   deck:['海员短靴','靛蓝 · 生胶底','#28456a'],sienna:['马鞍皮靴','焦糖色 · 双色皮面','#a86338']
 }
}
export const clothingSlots=Object.keys(closet)
export const originals=Object.fromEntries(clothingSlots.map(k=>[k,Object.keys(closet[k])[0]]))
export const looks={
 ranger:['plaid','field','trek'],alpine:['chambray','coal','black'],rescue:['plaid','coal','black'],
 mariner:['twill','khaki','oxblood'],nordic:['flannel','indigo','suede'],racer:['twill','coal','black'],
 denim:['flannel','khaki','trek'],forest:['plaid','field','suede'],
 campus:['gingham','indigo','snow'],timber:['cord','field','sienna'],storm:['rugby','coal','deck'],sailor:['chambray','rust','deck'],
 marsh:['linen','lichen','trail'],city:['twill','chalk','black'],polar:['flannel','coal','snow'],track:['rugby','runner','trail'],
 hearth:['flannel','chalk','black'],plum:['twill','field','oxblood']
}
export function ensemble(jacket){
 const [lining,trousers,boots]=looks[jacket]
 return {jacket,lining,trousers,boots}
}
