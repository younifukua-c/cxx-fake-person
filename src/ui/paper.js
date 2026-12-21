import {icon} from '../icons.js'
import {msg} from '../languages.js'
import {goods} from '../core/provisions.js'
import {profiles} from '../core/catalog.js'
export const t=(key,value)=>msg('estate.'+key,value)
export const svg=icon
export const art=(id,style='')=>/^\d$/.test(id)?
  '<div class="photo atlas '+style+'" style="background-position:'+Number(id)%3*50+'% '+(Number(id)>2?100:0)+'%"></div>':
  '<div class="photo '+style+'" style="background-image:url(/art/'+id+'.webp)"></div>'
export const who=(s,id)=>id==='zhou'?t('me','周野 · 我'):id==='gu'&&s.guest==='waiting'?t('visitor','来客'):profiles[s.people[id].profile].identity.title
export const pick=(cmd,text,iconName='',style='',reason='')=>'<button data-cmd="'+cmd+'" class="'+style+'"'+(reason?' disabled title="'+reason+'"':'')+'>'+(iconName?icon(iconName):'')+text+'</button>'
export const sum=(items,signed=false)=>Object.entries(items||{}).map(([k,n])=>'<span class="amount">'+icon(goods[k].icon)+t(k,goods[k].name)+' <b>'+(signed&&n>0?'+':'')+n+'</b></span>').join('')
export const time=n=>String(Math.floor(n/60)%24).padStart(2,'0')+':'+String(Math.floor(n%60)).padStart(2,'0')
export const day=s=>'第 '+s.day+' 天　'+(s.minute<720?'清晨':s.minute<1080?'午后':s.minute<1260?'傍晚':'深夜')
export const title=(tag,label,sub='')=>'<div class="eyebrow">'+tag+'</div><h2>'+label+'</h2>'+(sub?'<p class="sub">'+sub+'</p>':'')
export const meter=(id,n,label)=>'<span class="meter '+id+(n<30?' low':'')+'" title="'+label+' '+Math.round(n)+'">'+icon(({health:'heart',energy:'bolt',full:'rice',water:'drop'})[id])+'<span>'+label+' <b>'+Math.round(n)+'</b><i style="--value:'+n+'%"></i></span></span>'
export const vitals=p=>Object.entries({health:'生命',energy:'精力',full:'饱食',water:'水分'}).map(([id,label])=>meter(id,p[id],t(id,label))).join('')
let timer
export function toast(message){
  const node=document.getElementById('toast')
  clearTimeout(timer);node.textContent=message;node.hidden=false
  timer=setTimeout(()=>{node.hidden=true},2700)
}
