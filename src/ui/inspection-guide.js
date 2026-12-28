import {msg} from '../languages.js'
import {$,btn,heading} from './controls.js'
import {W,H} from '../render/lens.js'
import {icon} from '../icons.js'

const label=id=>msg('inspect.'+id)
const angles=['front','oblique','profile','turned','back']
const shots=['full','face','rightHand','leftHand','showPalm','print','lowerPalm']
const shotIcons=['<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5M9 18l3-6 3 6M8 11l4-2 4 2"/><circle cx="12" cy="6" r="2"/></svg>',
  icon('face'),icon('hand'),icon('hand'),icon('hand'),icon('eye'),icon('back')]

// Draw the two sides about the spine. The crown and soles share the
// same 54-unit vertical scale as the camera's projected framing.
const figureSide=`
  <path d="M13.5 7.3 Q13.9 9.2 11.2 9.8 Q7.6 10 7.2 13.2
    L6.5 17.8 Q5 19.9 4.7 22 L3.4 26.6 Q1.8 28.1 2.3 31.3
    Q3.6 31.8 4.4 29.2 L5 28.5 5 26.7 Q7.6 23.3 8.1 20.2
    L10 15.9 Q11.8 21.3 10 24 Q8 28 9.5 34 L10.7 39.4
    Q9.1 42.2 11.2 47.8 L11.8 51.4 10 54 Q10 55 13.7 55
    L13.6 51.8 14 44.2 13.6 39 Q15 33.2 15 28"/>
  <path d="M8 12 Q10 11 15 12.5 M10 16 Q12.5 17.3 15 16
    M11 21 L13 19.6 15 19 M10 24 Q13 24.8 15 28
    M10.6 26 Q13.6 30 12.3 37 M10.7 39.4 Q12 41.5 13.6 39 M11 41 L13 50
    M10 12 L7.3 19 5.4 24.2"/>`

// The observer stays at the bottom of the dial. The notch follows the
// subject's nose, including turns that happen without a pointer event.
export function bearingGuide(inset){
  const dial=document.createElement('div')
  dial.id='inspectionBearing'
  dial.hidden=true
  dial.innerHTML=`<svg viewBox="0 0 50 50" aria-hidden="true">
    <circle cx="25" cy="24" r="20" fill="none" stroke="currentColor" opacity=".42"/>
    <path d="M21 44 L25 40 L29 44 L25 48 Z" fill="currentColor"/>
    <g fill="currentColor">
      <ellipse cx="25" cy="22" rx="13" ry="5.5" opacity=".5"/>
      <circle cx="25" cy="24" r="6.4"/>
      <path d="M21 30 L25 36 L29 30Z"/>
    </g></svg><div class="bearing-angle"><b></b><small></small></div>
    <canvas width="512" height="288" aria-hidden="true"></canvas>
    <svg class="outline" viewBox="0 0 30 58" aria-hidden="true">
      <path d="M12 4 Q12 1 15 1 Q18 1 18 4 Q17.5 8 15 8 Q12.5 8 12 4Z
        M12 4.6H18 M15 2V7 M15 12.5V24"/>
      <g>${figureSide}</g><g transform="translate(30 0) scale(-1 1)">${figureSide}</g>
      <rect x="1" width="28" rx="1.8" stroke-width=".7" fill="currentColor" fill-opacity=".24"/>
      <circle class="region" cx="15" cy="4" r="2.2"/>
    </svg>
    <div class="study-rail">
      ${shots.map((id,i)=>btn('study-'+id,shotIcons[i]+'<span></span>')).join('')}
    </div>
    <output aria-live="off"></output>`
  $('#game').append(dial)
  const arrow=dial.querySelector('g'),name=dial.querySelector('b'),help=dial.querySelector('small')
  const band=dial.querySelector('rect'),dot=dial.querySelector('.region')
  const buttons=[...dial.querySelectorAll('.study-rail button')],power=dial.querySelector('output')
  let labels
  let previous,last=-Infinity,actor
  function update(sight,yaw,framing,frame={},palm=''){
    dial.hidden=!sight
    if(!sight){actor=undefined;last=-Infinity;return}
    const degrees=Math.round(yaw*180/Math.PI)
    const mode=sight.max===sight.min?'fixed':'arc'
    const top=Math.round(framing[0]*54),bottom=Math.round(framing[1]*54)
    const lang=document.documentElement.lang
    if(labels!==lang){
      labels=lang
      buttons.forEach((button,i)=>{button.querySelector('span').textContent=label(shots[i])})
    }
    const ratio=(frame.ratio??1).toFixed(1)
    const key=[degrees,mode,lang,top,bottom,frame.region,ratio,palm].join('/')
    if(previous===key)return
    previous=key
    band.setAttribute('y',String(top+1))
    band.setAttribute('height',String(Math.max(1,bottom-top)))
    arrow.setAttribute('transform','rotate('+degrees+' 25 24)')
    const angle=Math.abs(Math.atan2(Math.sin(yaw),Math.cos(yaw)))
    name.textContent=label(angles[Math.round(angle*4/Math.PI)])
    help.textContent=label(mode)
    power.textContent=ratio+'×'
    const side=frame.region==='rightHand'?-1:frame.region==='leftHand'?1:0
    dot.style.display=side||frame.region==='face'?'':'none'
    dot.setAttribute('cx',15+side*12)
    dot.setAttribute('cy',side?29:4)
    for(const [i,button] of buttons.entries()){
      const id=shots[i]
      if(i<4)button.setAttribute('aria-pressed',String(id===frame.region))
      else button.hidden=!(id==='showPalm'?palm==='free':id==='print'?palm==='open':palm==='open'||palm==='lifting')
    }
  }
  const canvas=dial.querySelector('canvas')
  update.preview=(sight,p,t)=>{
    if(!inset||!sight||actor===p&&t>=last&&t-last<1/15)return
    if(canvas.checkVisibility?.({visibilityProperty:true})===false)return
    actor=p
    last=t
    inset(canvas,p,t)
  }
  return update
}

// Keep authored object evidence discoverable without putting a second
// portrait behind the model. A crop is inspected only by an explicit click.
export function detailCrops(visit){
  const boxes=Object.entries(visit?.portrait.evidence??{}).filter(([name])=>name!=='strap')
  function open(){
    const cards=boxes.map(([,box],i)=>{
      const [x,y,u,v]=box,w=u-x,h=v-y
      const crop='background-image:url(/art/'+visit.portrait.shot+'.webp);'+
        'aspect-ratio:'+w+'/'+h+';max-width:'+22*w/h+'cqw;background-size:'+100*W/w+'% '+100*H/h+'%;'+
        'background-position:'+100*x/(W-w)+'% '+100*y/(H-h)+'%'
      return btn('trace-'+i,'<span style="'+crop+'"></span><small>'+label('examine')+' '+(i+1)+'</small>')
    })
    return heading(label('objects'))+'<div class="inspectionObjects">'+cards.join('')+'</div>'
  }
  return {open,available:boxes.length>0,choose(i,look){
    const box=boxes[i]?.[1]
    if(box)look((box[0]+box[2])/2,(box[1]+box[3])/2)
  }}
}
