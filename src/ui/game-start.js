import {titleScreen} from './title.js'
import {night} from '../core/catalog.js'
import {prepareAudio} from '../ambience.js'
import {picture} from '../render/illustration.js'
import {msg,loadLanguage} from '../languages.js'
import {$} from './controls.js'
import {mountOverlay} from './overlay.js'

export const newSeed=()=>Math.floor(Math.random()*1e9)
export async function gameStart(query,stage){
  let seed=/^\d{1,9}$/.test(query.searchParams.get('seed'))?Number(query.searchParams.get('seed')):newSeed()
  document.documentElement.lang=await loadLanguage(query.searchParams.get('lang'))
  document.title=msg('title')
  mountOverlay(Object.keys(night.cast))
  prepareAudio()
  const classic=query.searchParams.has('seed')&&!query.searchParams.has('campaign')
  const start=classic||query.searchParams.has('new')?{}:await titleScreen()
  if(query.searchParams.has('new')){query.searchParams.delete('new');history.replaceState(null,'',query)}
  if(start.save)seed=start.save.estate.seed
  else if(/^\d{1,9}$/.test(query.searchParams.get('campaign')))seed=Number(query.searchParams.get('campaign'))
  // Announce actual stages, including cold starts from a saved game.
  const loading=document.createElement('p')
  loading.className='estateLoading'
  loading.setAttribute('role','status')
  const openingPanel=$('#cover').hidden?$('#opening'):$('.coverPanel')
  openingPanel.append(loading)
  function loadingStep(id){
    loading.textContent=msg('loading.'+id)
  }
  loadingStep('cast')
  const draw=await picture(stage,!classic)
  async function ready(people){
    loadingStep('estate')
    await draw.prepare(people,loadingStep)
    loading.remove()
    $('#cover').hidden=true
    $('#opening').hidden=true
  }
  return {classic,start,seed,draw,ready}
}

export function previewVisitor(query,visit,act,clearLine){
  const inspectionTarget=query.searchParams.get('inspect')
  if(['gu','dad','mom'].includes(inspectionTarget)){
    visit.select(inspectionTarget)
    act('watch')
    // Single-night motion preview only. It doesn't ask a question, inspect
    // a pocket or mark the phone as discovered.
    if(inspectionTarget==='gu'&&query.searchParams.get('demo')==='phone'&&visit.focus.view==='close'){
      clearLine()
      const album=query.searchParams.get('device')==='working'
      visit.showPhone(album?'album':undefined)
      const entry=document.createElement('a')
      entry.id='storyEntry'
      entry.href=query.searchParams.has('lang')?'/?lang='+encodeURIComponent(document.documentElement.lang):'/'
      entry.textContent=msg('inspect.play')
      if(album)entry.dataset.preview=msg('inspect.demoPhone')
      $('#game').append(entry)
    }
  }
}
