// Persist strokes on the neutral mesh, never screen pixels or gameplay seeds.
export const tools={
 mole:['小痣',1.2,85],dust:['散雀斑',9,72],pit:['痘坑',1.5,70],bump:['痘印',1.7,65],
 wipe:['淡化',10,100],grow:['补须',8,86],shave:['修剪',7,100],restore:['还原',8,100]
}
export const isHair=kind=>kind==='grow'||kind==='shave'||kind==='restore'
export const strokeLimit=640,pointLimit=12000
export const emptyLayer=()=>({pattern:0,strokes:[]})
export const channels={color:'底色',normal:'法线',srmf:'材质 SRMF'}
export function readMaps(value){
 if(value===undefined)return {}
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error('贴图配置无效')
 const maps={}
 for(const [key,id] of Object.entries(value)){
   if(!Object.hasOwn(channels,key)||typeof id!=='string'||(id!=='dcc'&&!/^[a-f0-9]{64}$/.test(id)))throw Error('贴图来源无效')
   maps[key]=id
 }
 return Object.keys(maps).length?{maps}:{}
}
const within=(v,lo,hi)=>Number.isFinite(v)&&v>=lo&&v<=hi
export function readLayer(input){
 if(input===undefined)return {}
 const {pattern,strokes}=input??{}
 if(!Number.isInteger(pattern)||!within(pattern,0,65535)||!Array.isArray(strokes)||strokes.length>strokeLimit)throw Error('面部图层无效')
 let count=0
 const clean=strokes.map(({kind,radius,power,mirror,points})=>{
   if(!Object.hasOwn(tools,kind)||!within(radius,.5,22)||!within(power,1,100)||
      typeof mirror!=='boolean'||!Array.isArray(points)||!points.length||(count+=points.length)>pointLimit)
      throw Error('面部笔触无效')
   for(const p of points){
     if(!Array.isArray(p)||p.length!==3||!p.every(n=>within(n,-200,200)))throw Error('面部落点无效')
   }
   return {kind,radius,power,mirror,points}
 })
 return {details:{pattern,strokes:clean}}
}

export function restoreLayer(data,source,hair){
 const original=source?.details??emptyLayer(),layer=data.details??emptyLayer()
 // Preserve the other channel's brush order. With no unrelated edits this
 // also recovers the exact saved sequence, including alternating brush types.
 const other=layer.strokes.filter(s=>isHair(s.kind)!==hair)
 const strokes=[]
 let cursor=0
 for(const stroke of original.strokes){
   if(isHair(stroke.kind)===hair)strokes.push(stroke)
   else if(cursor<other.length)strokes.push(other[cursor++])
 }
 strokes.push(...other.slice(cursor))
 if(strokes.length>strokeLimit||strokes.reduce((n,s)=>n+s.points.length,0)>pointLimit){
   throw Error('还原后笔触会超出上限，请先减少另一层的笔触')
 }
 const pattern=hair?layer.pattern:original.pattern
 if(!pattern&&!strokes.length&&!source?.details)delete data.details
 else data.details={pattern,strokes}
}
