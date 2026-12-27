import {msg} from '../languages.js'

// View controls share the game's normal command checks. The north marker
// turns with the map, never with the character or a separate close-up.
export function planCompass(stage,plan){
  const bar=document.createElement('div')
  bar.id='planCompass'
  const turn='<path d="M7 6 3 10l4 4M3 10h10a5 5 0 0 1 0 10H9"/>'
  const needle='<circle cx="12" cy="12" r="10"/><path d="m12 3 3 9-3 9-3-9Z"/><path d="M9 12h6l-3-9Z" fill="currentColor"/>'
  const options=['turnLeft','north','turnRight']
  bar.innerHTML=options.map(id=>'<button type="button" data-do="plan-'+id+'"><svg viewBox="0 0 24 24" aria-hidden="true">'+
    (id==='north'?needle:turn)+'</svg></button>').join('')
  stage.parentNode.append(bar)
  const dial=bar.querySelector('[data-do=plan-north] svg')
  const step=plan.step
  let lang,previous
  plan.step=dt=>{
    step(dt)
    const angle=plan.frame().angle??0
    if(lang!==document.documentElement.lang){
      lang=document.documentElement.lang
      for(const [i,button] of [...bar.children].entries()){
        button.title=msg('plan.'+options[i])
        button.setAttribute('aria-label',button.title)
      }
    }
    if(previous===angle)return
    previous=angle
    dial.style.transform='rotate('+angle+'rad)'
    bar.toggleAttribute('data-turned',!!angle)
  }
}
