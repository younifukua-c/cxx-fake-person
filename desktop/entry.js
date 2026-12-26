// Keep the transfer shortcut on the title cover only. The story page
// already owns all other buttons, keyboard actions and checkpoint writes.
const cover=document.querySelector('#cover')
const shortcuts=document.createElement('nav')
const link=document.createElement('a')
const language=document.createElement('a')
link.id='transfer'
const params=new URLSearchParams(location.search)
const en=params.get('lang')==='en-US'
const preference='pineveil.desktop.locale'
if(params.has('lang'))localStorage.setItem(preference,en?'en-US':'zh-CN')
else if(localStorage.getItem(preference)==='en-US')location.replace('/?lang=en-US')
link.href='/transfer.html'+(en?'?lang=en-US':'')
link.textContent=en?'Transfer saves':'迁移存档'
language.id='locale'
language.href=en?'/?lang=zh-CN':'/?lang=en-US'
language.textContent=en?'简体中文':'English'
shortcuts.style.cssText='position:absolute;right:3.2%;top:5%;z-index:5;display:flex;gap:1em;align-items:center'
for(const item of [language,link]){
  item.style.cssText='color:#f5dcad;font-size:clamp(14px,1.2cqw,23px);text-decoration:none;background:#080e10c9;border:1px solid #d7b7786b;padding:.48em 1.1em'
  shortcuts.append(item)
}
shortcuts.addEventListener('keydown',event=>{if(event.key==='Enter')event.stopPropagation()})
function attach(){
  if(!shortcuts.isConnected&&cover.querySelector('.mainMenu'))cover.append(shortcuts)
}
const watch=new MutationObserver(attach)
watch.observe(cover,{childList:true})
attach()
