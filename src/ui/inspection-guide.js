import {msg} from '../languages.js'
import {$,btn,heading} from './controls.js'
import {W,H} from '../render/lens.js'

const label=id=>msg('inspect.'+id)
const angles=['front','oblique','profile','turned','back']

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
    </g></svg><div><b></b><small></small></div>
    <canvas width="512" height="288" aria-hidden="true"></canvas>
    <svg class="outline" viewBox="0 0 30 58" aria-hidden="true">
      <circle cx="15" cy="6" r="4.2"/>
      <path d="M12 11L6 14 2 33 5 34 10 20 9 33 10 55 13 55 15 37 17 55 20 55 21 33 20 20 25 34 28 33 24 14 18 11Z"/>
      <path d="M10 15L15 17 20 15M15 17V29M10 28L15 32 20 28M10 42H14M16 42H20"/>
      <rect x="1" width="28" rx="1.8" fill="currentColor" fill-opacity=".32"/>
    </svg>`
  $('#game').append(dial)
  const arrow=dial.querySelector('g'),name=dial.querySelector('b'),help=dial.querySelector('small')
  const band=dial.querySelector('rect')
  let previous,last=-Infinity,actor
  function update(sight,yaw,framing){
    dial.hidden=!sight
    if(!sight){actor=undefined;return}
    const degrees=Math.round(yaw*180/Math.PI)
    const mode=sight.max===sight.min?'fixed':'arc'
    const top=Math.round(framing[0]*54),bottom=Math.round(framing[1]*54)
    const key=[degrees,mode,document.documentElement.lang,top,bottom].join('/')
    if(previous===key)return
    previous=key
    band.setAttribute('y',String(top+1))
    band.setAttribute('height',String(Math.max(0,bottom-top)))
    arrow.setAttribute('transform','rotate('+degrees+' 25 24)')
    const angle=Math.abs(Math.atan2(Math.sin(yaw),Math.cos(yaw)))
    name.textContent=label(angles[Math.round(angle*4/Math.PI)])
    help.textContent=label(mode)
  }
  const canvas=dial.querySelector('canvas')
  update.preview=(sight,p,t)=>{
    if(!inset||!sight||actor===p&&t>=last&&t-last<1/15)return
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
