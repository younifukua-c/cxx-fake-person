import {titleScreen} from './title.js'
import {night} from '../core/catalog.js'
import {prepareAudio} from '../ambience.js'
import {picture} from '../render/illustration.js'
import {preloadEstate} from '../render/lodge-style.js'
import {msg} from '../languages.js'
import {applyLanguage,restorePreferences} from './display-settings.js'
import {threshold} from './threshold.js'
import {$} from './controls.js'
import {mountOverlay} from './overlay.js'

export const newSeed=()=>Math.floor(Math.random()*1e9)
export async function gameStart(query,stage){
  const muted=restorePreferences()
  const entry=threshold()
  let seed=/^\d{1,9}$/.test(query.searchParams.get('seed'))?Number(query.searchParams.get('seed')):newSeed()
  await applyLanguage(query)
  prepareAudio()
  const classic=query.searchParams.has('seed')&&!query.searchParams.has('campaign')
  // Use time on the title for the shared portraits and outfits. Starting a
  // story still owns the renderer, the save and the first simulation tick.
  if(!classic&&query.searchParams.get('style')!=='woodcut'){
    const hint=document.createElement('link')
    hint.rel='modulepreload'
    hint.href='/src/render/estate-view.js'
    hint.fetchPriority='low'
    document.head.append(hint)
    if(!query.searchParams.has('new')){
      import('../render/cast.js').then(m=>m.preloadCast()).catch(()=>{})
      preloadEstate().catch(()=>{})
    }
  }
  const start=classic||query.searchParams.has('new')?{muted}:await titleScreen(muted)
  query.search=location.search
  mountOverlay(Object.keys(night.cast))
  if(query.searchParams.has('new')){query.searchParams.delete('new');history.replaceState(null,'',query)}
  if(start.save)seed=start.save.estate.seed
  else if(/^\d{1,9}$/.test(query.searchParams.get('campaign')))seed=Number(query.searchParams.get('campaign'))
  const loadingStep=entry.loading(!start.save&&!classic)
  loadingStep('cast')
  if(!document.hidden)await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
  const draw=await picture(stage,!classic).catch(entry.failure)
  async function ready(people,paint){
    try{
      loadingStep('estate')
      await draw.prepare(people,loadingStep)
      paint()
      await entry.reveal()
    }catch(error){entry.failure(error)}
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
