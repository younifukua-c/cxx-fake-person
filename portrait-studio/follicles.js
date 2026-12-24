// Local adjustments use the character's own left (+X) and right (-X).
// This module is also imported by the save validator, without Three.js.
export const beardAreas=[
 ['moustache','上唇','whiskers','dense'],['soulPatch','唇下','patch','bridge'],
 ['chinTuft','下巴','goatee','short'],['cheekTuft','脸颊','cheeks','boxed'],
 ['jawTuft','下颌','cheeks','boxed'],['sideTuft','鬓角','cheeks','boxed']
]
export const browAreas=[['browRoot','眉头'],['browArch','眉峰'],['browEnd','眉尾']]
export const sides=[['Left','左'],['Right','右']]
export const metrics=brow=>[
 ['Density','浓密度','剃净','浓密'],['Breaks','疏密分布','均匀','斑驳'],
 ['Lift','生长位置','下移','上移'],
 brow?['Comb','毛流方向','向下','向上']:['Reach','横向位置','向内','向外'],
 ['Length','毛发长度','短','长'],['Tone','毛色深浅','浅棕','乌黑'],
 ['Silver','灰白比例','无白毛','全白'],['Clump','白毛分布','零散','成簇']
]
export const growthIndex=new Map()
function fields(brow){
 const list=[]
 const regions=brow?browAreas:beardAreas
 for(const [index,[id,name]] of regions.entries()){
   for(const [side,label] of sides){
     for(const [attr,title,lo,hi] of metrics(brow)){
       const key=id+side+attr
       growthIndex.set(key,{brow,index,side})
       list.push([key,label+name+title,lo,hi])
     }
   }
 }
 const scatter=brow?'browScatter':'beardScatter'
 growthIndex.set(scatter,{brow,index:0,side:'Left'})
 list.push([scatter,brow?'眉毛散布编号':'胡须散布编号','上一个','下一个'])
 return list
}
export const beardGrowth=fields(false),browGrowth=fields(true)
export const browGrowthKeys=new Set(browGrowth.map(([key])=>key))
const sat=n=>Math.max(0,Math.min(1,n))
function smooth(t){t=sat(t);return t*t*(3-2*t)}
const parameters=['Density','Breaks','Lift','Reach','Comb','Length','Tone','Silver','Clump']
function mix(out,a,b,t){
 for(const k of parameters)out[k]=a[k]+(b[k]-a[k])*t
 return out
}

// Coherent patches in the rest head, never camera space or gameplay RNG.
function field(u,y,phase){
 return Math.sin(.31*u+.25*y+phase)*.44+Math.cos(.64*u-.16*y-phase)*.31+
   Math.cos(.16*u-.82*y+phase*1.7)*.25
}
export function distribution(v,brow=false){
 const regions=brow?browAreas:beardAreas
 const blocks=sides.map(([side])=>regions.map(([id])=>Object.fromEntries(
   parameters.map(k=>[k,v[id+side+k]||0]))))
 const base=brow?Math.max(0,v.grey)*.78:sat(.032+v.beardGrey*(v.beardGrey>0?.95:.032))
 const scatter=(brow?v.browScatter:v.beardScatter)||0
 const temp={},out={}
 // A single scratch record per sampler. Consume before sampling another root.
 return (x,y,zone=0)=>{
   const u=Math.abs(x),row=blocks[x>=0?0:1]
   if(brow){
     const s=(u-10)/45
     mix(temp,row[0],row[1],smooth((s-.19)/.21))
     mix(out,temp,row[2],smooth((s-.59)/.22))
   }else if(zone===3){
     const height=y+41-.0068*u*u
     mix(temp,row[4],row[3],smooth((height-7)/11))
     mix(out,temp,row[5],smooth((u-48)/12)*smooth((y-2)/15))
   }else Object.assign(out,row[zone])
   const phase=scatter*63.7+(x<0?4.6:.7)+zone*2.2
   const pattern=field(u,y,phase)
   out.density=(1+out.Density)*(out.Breaks>0?sat(1+out.Breaks*(pattern*2.9-.72)):
     1-out.Breaks*(.3-.2*pattern))
   const white=out.Silver<0?base*(1+out.Silver):base+(1-base)*out.Silver
   const cluster=field(u+17,y+9,phase+3.9)
   const variation=out.Clump>0?cluster*2.6*out.Clump**1.55:
     out.Clump*.62*Math.sin(3.8*u-2.2*y+phase)
   out.grey=sat(white+variation*Math.min(white,1-white))
   out.shadow=(1-.8*out.grey)*(1+.47*out.Tone)
   out.length=1+.77*out.Length
   out.pigment=Math.pow(4,-out.Tone)
   out.shift=scatter===0?0:(pattern+cluster+2)*.73
   return out
 }
}
