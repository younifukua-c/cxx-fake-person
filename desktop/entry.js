// Save transfers are local to the desktop build. Language selection is
// shared with the browser through the title and pause settings.
import {currentLocale,msg} from '../src/languages.js'

const cover=document.querySelector('#cover')
const link=document.createElement('a')
link.id='transfer'
link.style.cssText='position:absolute;right:3.2%;bottom:4%;font:1.08cqw var(--ui);color:#eee5d5;text-decoration:none;text-shadow:0 1px 4px #000;padding:.6em'
link.addEventListener('keydown',event=>{if(event.key==='Enter')event.stopPropagation()})
function attach(){
  link.href='/transfer.html?lang='+encodeURIComponent(currentLocale())
  link.textContent=msg('transfer.title')
  if(!link.isConnected&&cover.querySelector('.mainMenu'))cover.append(link)
  link.hidden=cover.dataset.page!=='main'
}
const watch=new MutationObserver(attach)
watch.observe(cover,{childList:true,attributes:true,attributeFilter:['data-page']})
watch.observe(document.documentElement,{attributes:true,attributeFilter:['lang']})
attach()
