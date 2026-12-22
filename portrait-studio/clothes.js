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
   forest:['守夜棉服','松绿 · 菱格绗缝','#445442']
 },
 lining:{
   plaid:['灰绿格衬衫','原款','#444649'],flannel:['红黑法兰绒','磨毛粗格','#813c38'],
   chambray:['水洗蓝衬衫','细斜纹','#7196ab'],twill:['米白衬衫','细条纹','#d9c6a4']
 },
 trousers:{
   field:['林场工装裤','原款','#544844'],indigo:['靛蓝牛仔裤','水洗斜纹','#344b68'],
   khaki:['沙色帆布裤','厚帆布','#ac8761'],coal:['石墨户外裤','加固护膝','#30333c']
 },
 boots:{
   trek:['登山靴','原款','#58372c'],black:['黑色皮靴','油蜡面','#242427'],
   suede:['小麦色短靴','麂皮','#ba8751'],oxblood:['酒红皮靴','擦色皮革','#63322a']
 }
}
export const clothingSlots=Object.keys(closet)
export const originals=Object.fromEntries(clothingSlots.map(k=>[k,Object.keys(closet[k])[0]]))
export const looks={
 ranger:['plaid','field','trek'],alpine:['chambray','coal','black'],rescue:['plaid','coal','black'],
 mariner:['twill','khaki','oxblood'],nordic:['flannel','indigo','suede'],racer:['twill','coal','black'],
 denim:['flannel','khaki','trek'],forest:['plaid','field','suede']
}
export function ensemble(jacket){
 const [lining,trousers,boots]=looks[jacket]
 return {jacket,lining,trousers,boots}
}
