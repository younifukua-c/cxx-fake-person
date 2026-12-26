// Build a local contact sheet from verified frames without resizing the originals.
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'

const root=process.argv[2]
const archive=process.argv.includes('--archive')
const frames=JSON.parse(readFileSync(join(root,archive?'player-audit.json':'draw-audit.json'),'utf8'))
const names={hall:'起居室',porch:'门廊',unlit:'门廊关灯',kitchen:'餐厨',rug:'地毯',woods:'林间',
  ridge:'山坡',chair:'炉边单椅',hearth:'壁炉石面',plaster:'壁炉上方',floor:'餐厅地板',table:'餐桌',
  mantel:'炉台',gable:'前窗',brick:'山墙砖面',steps:'门前石阶',entry:'屋檐外观',door:'门框',latch:'筒仓门闩',
  sidewall:'炉台侧墙',apple:'餐桌果盘',
  linen:'织物',logs:'炉边木柴',roof:'西侧小屋瓦面',stones:'菜园边石块',reed:'谷仓草料',
  trail:'林道砾石',grassland:'林外草甸',earth:'菜畦土壤',pearwood:'梨树干',peachwood:'桃树干',litter:'林地落叶',
  pear:'枝头的梨',pine:'松树干',carpet:'馆藏地毯',floorleaves:'院内落叶层',
  pinestand:'西侧松林',apron:'井边排水石面',drain:'井边辘轳下方',
  trough:'牛棚水槽',paddock:'牛棚地面',oakwood:'橡树基部',sprays:'东侧松枝',
  silo:'筒仓',barn:'谷仓',orchard:'果园',pen:'牛棚',leaves:'果树叶片',cask:'雨水桶'}
if(!archive&&process.argv.includes('--previous-rug')){
  const earlier=JSON.parse(readFileSync(join(root,'..','draw-audit.json'),'utf8'))
  const previous=earlier.find(f=>f.shot==='sweep-native10/rug')
  assert.ok(previous&&frames.some(f=>f.shot.endsWith('/rug')),'Both rug captures are required')
  frames.push({...previous,baseline:true})
}
const data=frames.map(({shot,period,metadata,items,counts,shadow,lamps,cameraLayers,exposure,baseline})=>{
  assert.match(shot,/^[\w-]+\/[\w-]+$/)
  const [tag,id]=shot.split('/')
  const {sceneTime,penWater,wetness,leafWater}=metadata.conditions??{}
  const label=baseline||id==='rug'&&period==='parent'?'原地毯':id==='rug'?'换毯后':names[id]??id
  const prefix=period?period==='current'?'本轮　':'历史　':''
  const state=[]
  if(id==='trough'&&penWater)state.push(penWater.open?'供水中':'阀门关闭','槽内 '+penWater.tub.toFixed(2)+' L')
  if(id==='apron'&&Number.isFinite(wetness))state.push('地表湿度 '+Math.round(wetness*100)+'%')
  if(id==='leaves'&&Number.isFinite(leafWater))state.push('叶面积水 '+Math.round(leafWater*100)+'%')
  if(metadata.steady){
    const {fps,p95,samples}=metadata.steady
    state.push('固定机位后 '+samples+' 帧均值 '+fps.toFixed(1)+' FPS，p95 '+p95.toFixed(1)+' ms')
  }
  const rows=new Map()
  const size=o=>!o?'—':(o.canvas?'画布 ':'')+o.width+'×'+o.height
  for(const m of items){
    const row=[m.name||m.kind,m.material||m.type,m.albedo?.file?.split('/').pop()||'—',
      m.status,size(m.albedo),size(m.normal),size(m.roughness),size(m.dye),size(m.displacement),
      size(m.mask),size(m.ao),size(m.metal),m.cast?'投影':'—',m.receive?'接收':'—']
    const k=JSON.stringify(row)
    if(!rows.has(k))rows.set(k,[...row,0])
    rows.get(k)[row.length]++
  }
  const lights=lamps.filter(l=>l.intensity>0).map(l=>[l.name||l.kind,l.kind,'#'+l.color,
    +l.intensity.toFixed(3),l.range??'—',l.shadow?(l.map??'开启'):'—',l.at?.map(x=>x.toFixed(1)).join(', ')??'—'])
  return {shot,path:(baseline||period==='parent'?'../':'')+shot,title:[prefix+label,sceneTime??'时刻未记录',tag].join(' · '),state,high:metadata.high,counts,shadow,exposure,
    cameraLayers,lights,rows:[...rows.values()]}
})
const starts=archive?0:data.findIndex(i=>i.shot.endsWith(process.argv.includes('--previous-rug')?'/rug':'/unlit'))
writeFileSync(join(root,archive?'player-review.html':'review.html'),`<!doctype html>
<html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>雾松庄园 · 正篇原图核验</title>
<style>
*{box-sizing:border-box}body{font:15px/1.55 system-ui,sans-serif;background:#101618;color:#e7e6de;margin:1.3em 3%}
header,nav{display:flex;gap:10px;align-items:center;flex-wrap:wrap}h1{font-size:21px}header small{color:#a6bbba}
nav{margin-bottom:12px}button,input,select{background:#202c30;color:inherit;border:1px solid #536463;
font:inherit;padding:6px 11px;border-radius:5px;max-width:100%}button,select{cursor:pointer}button:hover{border-color:#ffda9f}
#photo{position:relative;aspect-ratio:16/9;width:min(100%,126vh);background:#090e10;overflow:hidden;margin:auto}
img{display:block;width:100%;height:auto;cursor:zoom-in}#photo.zoom{overflow:auto}#photo.zoom img{width:auto;cursor:zoom-out}
a,#active{color:#f6cc8b}#tags{color:#bad3cf}p{margin:.55em 0}.wide{overflow:auto;max-height:53vh}
table{font-size:13px;border-collapse:collapse;width:100%}th{position:sticky;top:0;background:#263536}
td,th{text-align:left;padding:6px 10px;border-bottom:1px solid #384142;white-space:nowrap}small{color:#b2bdba}
</style>
<header><h1>雾松庄园 · 正篇实机核验</h1><small>WebGL　7680 × 4320　点击图像按原始像素查看</small></header>
<nav><select aria-label="原图" id="choose"></select><button id="other">切换对照</button>
<a id="original" target="_blank">打开原图</a><a id="detail" target="_blank">材质与灯光明细</a></nav>
<div id="photo"><img id="view" alt="当前实机原图"></div>
<p id="active"></p><p id="state"></p><p id="tags"></p>
<details><summary id="lighting"></summary><div class="wide"><table><thead><tr>
<th>光源路径</th><th>类型</th><th>颜色</th><th>强度</th><th>范围</th><th>阴影</th><th>世界坐标</th>
</tr></thead><tbody id="lights"></tbody></table></div></details>
<p><input id="filter" placeholder="物体 材质 尺寸" aria-label="筛选记录">
<button id="next" disabled>下一张匹配原图</button> <span id="hits" aria-live="polite"></span></p><p>
<small>用空格组合条件，如 oak-bark 8192。按基础色贴图分类。次数含同一物件的多个绘制批次及被遮挡的几何体。破折号表示该项未记录或没有贴图。</small></p>
<div class="wide"><table><thead><tr><th>场景路径</th><th>材质</th><th>图像</th><th>分类</th><th>底色</th>
<th>法线</th><th>粗糙度</th><th>染色</th><th>位移</th><th>透明遮罩</th><th>环境遮蔽</th><th>金属度</th>
<th>投射阴影</th><th>接收阴影</th><th>次数</th></tr></thead><tbody id="rows"></tbody></table></div>
<script>
const records=${JSON.stringify(data).replaceAll('<','\\u003c')}
const byId=id=>document.getElementById(id)
const picker=byId('choose'),box=byId('photo'),photo=byId('view'),search=byId('filter')
records.forEach((r,i)=>picker.add(new Option(r.title,i)))
const keywords=records.map(r=>r.rows.map(fields=>fields.join(' ').toLowerCase()))
function showRows(){
  const filter=search.value.trim().toLowerCase()
  const words=filter.split(/\\s+/)
  const matches=text=>words.every(word=>text.includes(word))
  const indices=[]
  if(filter)keywords.forEach((rows,i)=>{if(rows.some(matches))indices.push(i)})
  const target=indices.find(i=>i>picker.selectedIndex)??indices[0]
  const next=byId('next')
  next.disabled=target==null||target===picker.selectedIndex
  next.onclick=()=>{box.classList.remove('zoom');show(target)}
  byId('hits').textContent=filter?'匹配 '+indices.length+' 张，共 '+records.length+' 张':'共 '+records.length+' 张'
  const body=byId('rows')
  body.replaceChildren()
  for(const [index,fields] of records[picker.selectedIndex].rows.entries()){
    if(!matches(keywords[picker.selectedIndex][index]))continue
    const row=body.insertRow()
    for(const v of fields)row.insertCell().textContent=v
  }
}
function show(i){
  picker.selectedIndex=i
  const r=records[i],key=r.shot.split('/')[1]
  const pair=key==='porch'?'unlit':key==='unlit'?'porch':null
  let match=pair?records.findIndex(s=>s.shot===r.shot.split('/')[0]+'/'+pair):-1
  if(match<0)match=records.findIndex((s,j)=>j>i&&s.shot.split('/')[1]===key)
  if(match<0)match=records.findIndex((s,j)=>j<i&&s.shot.split('/')[1]===key)
  const other=byId('other')
  other.hidden=match<0
  if(match>=0)other.textContent='对照　'+records[match].title
  other.onclick=()=>show(match)
  const x=box.scrollLeft,y=box.scrollTop
  photo.onload=()=>box.scrollTo(x,y)
  photo.src=byId('original').href=r.path+'.png'
  byId('detail').href=r.path+'.json'
  byId('state').textContent=r.state.join('　·　')
  byId('active').textContent='焦点材质　'+(r.high||[]).join('　')+'　·　主阴影 '+(r.shadow||'未记录')
  byId('tags').textContent=Object.entries(r.counts).map(([k,v])=>k+' '+v).join('　/　')
  const scope=r.cameraLayers===undefined?'早期记录含未参与照明的灯具，无法统计实际亮灯数':'相机图层内强度大于零的光源 '+r.lights.length+' 个'
  byId('lighting').textContent='光源明细　·　曝光 '+r.exposure+'　·　'+scope
  const lights=byId('lights')
  lights.replaceChildren()
  for(const fields of r.lights){
    const row=lights.insertRow()
    for(const value of fields)row.insertCell().textContent=value
  }
  showRows()
}
picker.onchange=()=>{box.classList.remove('zoom');show(picker.selectedIndex)}
photo.onclick=e=>{
  const x=e.offsetX/photo.clientWidth,y=e.offsetY/photo.clientHeight
  if(box.classList.toggle('zoom'))box.scrollTo(x*photo.naturalWidth-box.clientWidth/2,y*photo.naturalHeight-box.clientHeight/2)
}
search.oninput=showRows
show(${Math.max(0,starts)})
</script></html>`,'utf8')
