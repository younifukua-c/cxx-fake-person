import {loadSlot} from './library.js'
import {backupPrefix,slots,parseTransfer,exportSaves,prepareTransfer,importSaves} from './save-exchange.js'

const en=new URLSearchParams(location.search).get('lang')==='en-US'
const word=(zh,english)=>en?english:zh
const find=id=>document.querySelector(id)
const names={auto:word('自动存档','Automatic'),manual:word('手动存档','Manual')}
const status=find('output'),apply=find('#import'),file=find('#file')
document.documentElement.lang=en?'en-US':'zh-CN'
find('#back').textContent=word('← 返回庄园','← Return to manor')
if(en)find('#back').href='/?lang=en-US'
find('h1').textContent=word('迁移存档','Transfer saves')
find('#intro').textContent=word('先在原来的游戏里保存并退出到标题页。导出后，在另一端选择同一个文件。照片和录像留在原相册。只导入你信任的本机存档。',
  'Save and return to the title screen first. Export here and choose the same file on your other device. Photos and videos stay in their original album. Only import trusted saves.')
find('#export').textContent=word('导出本机存档','Export local saves')
find('.pick span').textContent=word('选择存档文件','Choose a file')
apply.textContent=word('导入选中内容','Import selected data')
const describe=(slot,save)=>names[slot]+' · '+(save?word('第 '+save.estate.day+' 天','Day '+save.estate.day):word('空白','Empty'))
function summary(){
  find('#current').textContent=slots.map(slot=>describe(slot,loadSlot(slot))).join('　 /　')
}
function download(data){
  const url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}))
  const link=document.createElement('a')
  link.href=url
  link.download='Pineveil-'+new Date().toISOString().replace(/\D/g,'')+'.json'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}
find('#export').onclick=()=>{
  try{download(exportSaves(localStorage))}
  catch{status.textContent=word('无法读取本机存档。','Could not read the local saves.')}
}
summary()

let pending=[]
file.onchange=async()=>{
  const source=file.files[0]
  status.textContent=''
  pending=[]
  find('#choices').replaceChildren()
  apply.hidden=true
  if(!source)return
  try{
    if(source.size>5*1024*1024)throw Error()
    const text=await source.text()
    if(source!==file.files[0])return
    const data=parseTransfer(text)
    for(const item of prepareTransfer(data,localStorage)){
      const {id,conflict}=item
      const row=document.createElement('label')
      const check=document.createElement('input')
      check.type='checkbox'
      check.checked=!conflict
      row.append(check,id==='collection'?word('合并收藏册','Merge collection'):describe(id,data[id]))
      if(conflict)row.append(word('　· 已有记录，选中将替换',' · Existing save will be replaced'))
      find('#choices').append(row)
      pending.push({...item,check})
    }
    apply.hidden=!pending.length
    if(!pending.length)status.textContent=word('这个文件没有可导入的记录。','This file contains no saves.')
  }catch{status.textContent=word('文件无效或版本不兼容。未修改本机记录。','Invalid or incompatible file. No saves changed.')}
}
apply.onclick=()=>{
  const chosen=pending.filter(item=>item.check.checked)
  if(!chosen.length){status.textContent=word('请先勾选要导入的内容。','Select data to import.');return}
  const replace=chosen.some(item=>item.conflict)
  if(replace){
    if(!confirm(word('已勾选替换现有存档。导入前将保留一份本机备份。是否继续？','Replace the selected saves? A local backup will be retained first.')))return
  }
  try{
    if(!importSaves(chosen,localStorage,replace)){
      status.textContent=word('存档刚有变动。请重新选择文件。','Saves have changed. Please choose the file again.')
      return
    }
    if(replace)listBackups()
    summary()
    apply.hidden=true
    find('#choices').replaceChildren()
    status.textContent=word('导入成功。返回庄园后从游戏记录中读取。','Imported. Return to the manor and load your save.')
  }catch{
    status.textContent=word('写入失败。请检查本地存储空间。','Could not write the save. Check available storage.')
  }
}
function listBackups(){
  const keys=Object.keys(localStorage).filter(k=>k.startsWith(backupPrefix)).sort().reverse()
  const section=find('#backups')||document.createElement('section')
  section.id='backups'
  section.replaceChildren()
  for(const key of keys){
    const button=document.createElement('button')
    button.textContent=word('导出替换前备份 ','Export backup ')+new Date(Number(key.split('.').pop())).toLocaleString()
    button.onclick=()=>download(JSON.parse(localStorage.getItem(key)))
    section.append(button)
  }
  if(keys.length)find('main').append(section)
}
listBackups()
