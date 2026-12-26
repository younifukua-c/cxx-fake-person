import {loadSlot} from './library.js'
import {backupPrefix,slots,parseTransfer,exportSaves,prepareTransfer,importSaves} from './save-exchange.js'
import {currentLocale,msg} from '../languages.js'
import {applyLanguage} from './display-settings.js'

await applyLanguage(new URL(location.href))
const find=id=>document.querySelector(id)
const status=find('output'),apply=find('#import'),file=find('#file')
find('#back').textContent=msg('transfer.back')
find('#back').href='/?lang='+encodeURIComponent(currentLocale())
find('h1').textContent=msg('transfer.title')
find('#intro').textContent=msg('transfer.intro')
find('#export').textContent=msg('transfer.export')
find('.pick span').textContent=msg('transfer.choose')
apply.textContent=msg('transfer.import')
const describe=(slot,save)=>msg('front.'+slot)+' · '+(save?msg('front.day').replace('{n}',save.estate.day):msg('front.empty'))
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
  catch{status.textContent=msg('transfer.readError')}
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
      row.append(check,id==='collection'?msg('transfer.merge'):describe(id,data[id]))
      if(conflict)row.append(' · '+msg('transfer.conflict'))
      find('#choices').append(row)
      pending.push({...item,check})
    }
    apply.hidden=!pending.length
    if(!pending.length)status.textContent=msg('transfer.noData')
  }catch{status.textContent=msg('transfer.invalid')}
}
apply.onclick=()=>{
  const chosen=pending.filter(item=>item.check.checked)
  if(!chosen.length){status.textContent=msg('transfer.select');return}
  const replace=chosen.some(item=>item.conflict)
  if(replace){
    if(!confirm(msg('transfer.confirm')))return
  }
  try{
    if(!importSaves(chosen,localStorage,replace)){
      status.textContent=msg('transfer.changed')
      return
    }
    if(replace)listBackups()
    summary()
    apply.hidden=true
    find('#choices').replaceChildren()
    status.textContent=msg('transfer.success')
  }catch{
    status.textContent=msg('transfer.writeError')
  }
}
function listBackups(){
  let keys
  try{keys=Object.keys(localStorage).filter(k=>k.startsWith(backupPrefix)).sort().reverse()}
  catch{status.textContent=msg('transfer.readError');return}
  const section=find('#backups')||document.createElement('section')
  section.id='backups'
  section.replaceChildren()
  for(const key of keys){
    const button=document.createElement('button')
    const date=new Date(Number(key.split('.').pop())).toLocaleString(currentLocale())
    button.textContent=msg('transfer.backup').replace('{date}',date)
    button.onclick=()=>download(JSON.parse(localStorage.getItem(key)))
    section.append(button)
  }
  if(keys.length)find('main').append(section)
}
listBackups()
