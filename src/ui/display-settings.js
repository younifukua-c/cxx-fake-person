import {loadLanguage,msg,currentDescriptor,nextLocale} from '../languages.js'
import {refreshViews} from './localized-view.js'
import {toggleMute} from '../ambience.js'
import {pick,toast} from './paper.js'
import {translateOverlay} from './overlay.js'
import {installSensitivity,sensitivityRow} from './mouse-sensitivity.js'

// Device preferences outlive the current story and are never part of a save.
function preference(key){
  try{return localStorage.getItem('pineveil.'+key)}catch{return null}
}
function remember(key,value){
  try{localStorage.setItem('pineveil.'+key,String(value))}catch{}
}
export function rememberSound(muted){
  remember('muted',muted)
  return muted
}
// Called once at boot, before the first animation or audio unlock.
export function restorePreferences(){
  installSensitivity(preference('lookSpeed'),value=>remember('lookSpeed',value))
  document.body.classList.toggle('still',preference('still')==='true')
  return preference('muted')==='true'&&toggleMute()
}
export async function applyLanguage(query,options){
  const lang=await loadLanguage(query.searchParams.get('lang')||preference('language')||preference('desktop.locale'),options)
  document.documentElement.lang=lang
  document.documentElement.dir=currentDescriptor().direction||'ltr'
  document.title=msg('title')
  return lang
}

export function displaySettings(muted){
  const label=id=>msg('front.'+id)
  const row=(id,on)=>pick(id,label(id)+'<small class="settingValue" data-on="'+on+'">'+
    label(on?'on':'off')+'</small>','','row')
  const language=currentDescriptor().name
  return pick('language',label('language')+'<small class="settingValue">'+language+'</small>','','row')+
    row('sound',!muted)+row('full',!!document.fullscreenElement)+row('motion',!document.body.classList.contains('still'))+
    (document.body.dataset.eyes?sensitivityRow(label('lookSpeed')):'')
}

export const isSetting=id=>['language','sound','full','motion'].includes(id)

export async function changeSetting(id,muted,inGame=false){
  if(id==='sound')return rememberSound(toggleMute())
  if(id==='motion')remember('still',document.body.classList.toggle('still'))
  if(id==='full'){
    try{
      if(document.fullscreenElement)await document.exitFullscreen()
      else await document.getElementById('game').requestFullscreen()
    }catch{toast(msg('front.noFull'))}
  }
  if(id==='language'){
    const query=new URL(location.href)
    const lang=nextLocale()
    query.searchParams.set('lang',lang)
    if(await applyLanguage(query,{keepCurrent:true})===lang){
      remember('language',lang)
      history.replaceState(null,'',query)
      if(inGame){
        translateOverlay()
        refreshViews()
        document.querySelector('.archiveKey').title=msg('management.archiveKey','收藏册 · B')
        delete document.getElementById('dock').dataset.trader
      }
    }else toast(msg('front.translationFailed'))
  }
  return muted
}
