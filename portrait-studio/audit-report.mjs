// Collate the pixel tests on the workstation. Keep screenshots, test data
// and the generated report on the fitting room's E: storage only.
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {ids,sections,resources,common} from './schema.js'
import {groups,finishes,pieces,jewelrySets} from './ornaments.js'
import {shapeValues,fitFields} from './jewel-fit.js'
import {closet} from './clothes.js'
import {zones} from './beards.js'
import {eyeLooks,lipLooks} from './features.js'

const dir='E:/temp/Pineveil/Studio/'
const read=async name=>JSON.parse(await readFile(dir+name+'.json','utf8'))
const rows=[['类别','名称','编号','最小值变化像素','最大值变化像素','两端差异像素','还原可见差异像素','还原任意差异像素','组内实机画面标识','检查方式','结果']]
function sliders(list,expected,info){
 const seen=[]
 for(const row of list){
   const {key,name,slot,min,max,span,drift}=row
   const code=slot?slot+'.'+key:key
   const values=[min,max,span].map(n=>n.visible??n)
   assert.ok(values.every(n=>n>0)&&drift===0,code)
   seen.push(code)
   rows.push([info(key,slot),name,code,...values,drift,row.raw??drift,'','逐项调至两端并还原，变化阈值为任一通道差异至少 4','通过'])
 }
 assert.deepEqual(seen.sort(),expected.slice().sort())
}
const fieldNames=Object.fromEntries([...sections,['基础','',common]].flatMap(([title,,items])=>items.map(([k])=>[k,title])))
sliders(await read('controls'),ids,key=>fieldNames[key])
const edits=Object.entries(shapeValues()).flatMap(([k,v])=>Object.keys(v).map(id=>k+'.'+id))
sliders(await read('jewel-sliders'),edits,(_,slot)=>{
 const [kind,side]=slot.split('_')
 return groups[kind]+(side==='left'?'·左':side==='right'?'·右':'')
})
function choices(samples,groupNames,lookup){
 for(const [group,label] of Object.entries(groupNames)){
   const subset=samples.filter(row=>(row.group??row.kind)===group)
   const catalog=lookup[group]
   assert.deepEqual(subset.map(r=>r.id).sort(),Object.keys(catalog).sort())
   assert.equal(new Set(subset.map(r=>r.hash)).size,subset.length)
   for(const {id,hash} of subset){
     const item=catalog[id]
     rows.push([label,typeof item==='string'?item:item[0],group+'.'+id,'','','','','','#'+hash.toString(16).padStart(8,'0'),'固定视角，逐件选择并检查组内画面不同','通过'])
   }
 }
}
choices(await read('parts'),{hair:'发型',beard:'胡须',pigment:'肤色',texture:'皮肤表面',skin:'皮肤质感',iris:'虹膜',gender:'性别'},resources)
const names=Object.fromEntries(Object.entries(zones).map(([key,[name]])=>[key,'分区胡型 · '+name]))
const styles=Object.fromEntries(Object.entries(zones).map(([key,[,styles]])=>[key,styles]))
const labels=looks=>Object.fromEntries(Object.keys(looks).map(name=>[name,name]))
choices(await read('features'),{...names,eyeLooks:'眼型',lipLooks:'唇形',study:'组合'},
 {...styles,eyeLooks:labels(eyeLooks),lipLooks:labels(lipLooks),study:{patrol:'雨夜护林'}})
choices(await read('wardrobe'),{set:'服装套装',jacket:'外衣',lining:'内搭',trousers:'裤装',boots:'鞋靴'},{...closet,set:closet.jacket})
choices(await read('accessories'),{...groups,suite:'配饰套组',metal:'金属',stone:'宝石',lens:'镜片'},{...pieces,suite:jewelrySets,...finishes})
console.log('Controls and options',rows.length-1)
const checks=await read('per-piece')
const expected=Object.entries(pieces).flatMap(([kind,list])=>Object.keys(list).flatMap(id=>fitFields(kind,id).map(([key])=>kind+'.'+id+'.'+key)))
assert.deepEqual(checks.map(r=>r.kind+'.'+r.id+'.'+r.key).sort(),expected.sort())
for(const {kind,title,id,name,key,min,max,span,drift,raw} of checks){
 assert.ok(min&&max&&span&&drift===0)
 rows.push([groups[kind]+'·单款',title+' / '+name,kind+'.'+id+'.'+key,min,max,span,drift,raw,'','单独试戴，变化阈值为任一通道差异至少 4，整件还原后精确比对网格和变换','通过'])
}
const csv=rows.map(row=>row.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(',')).join('\r\n')
await writeFile(dir+'造型室逐项验收.csv','\ufeff'+csv+'\r\n')
console.log('Per design',checks.length,'Total',rows.length-1)
