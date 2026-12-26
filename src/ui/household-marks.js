// Incidental sounds share the gold ink of the HUD but have no button rim.
// Each glyph is a small scene. Its working part moves relative to a fixed prop.
const gold='fill="currentColor" stroke="none"'
const pot='<path class="vessel" d="M14 23H50L47 38Q46 42 40 42H24Q18 42 17 38Z M14 27H7M50 27H57M21 29H43"/>'
const steam='<path class="drift" d="M24 18C30 12 19 11 26 4M35 17C41 11 31 11 37 4"/>'
const spark='<path class="spark" d="M8 26l-6-5m5 10H1M8 17l-6-5"/>'
const splash='<path class="spark" d="M15 22l-6-6m40 6 6-6M21 17l-2-7m24 7 3-7"/>'
const pictures={
  hood:`<path class="vessel" d="M23 4h18v6l18 21v8H5v-8l18-21Z M7 31h12m26 0h12"/>
    <circle cx="32" cy="22" r="12"/>
    <g class="tool" ${gold}>${[0,90,180,270].map(angle=>
      '<path transform="rotate('+angle+' 32 22)" d="M32 22C24 16 31 10 35 15Q38 19 32 22Z"/>').join('')}</g>
    <circle cx="32" cy="22" r="2" ${gold}/>`,
  cut:`
    <path class="vessel" d="M9 36H55Q59 36 59 39T55 42H9Q5 42 5 39T9 36Z"/>
    <path d="M42 33q3-9 7 0m1-7q5 1 6 6"/>
    <g class="tool">
      <path ${gold} d="M8 13H39V31H18Q10 29 8 13Z"/>
      <path d="M38 16L59 11" stroke-width="6"/>
      <circle cx="14" cy="18" r="2.2" stroke="none" fill="#51381f"/>
    </g>${spark}`,
  stir:`<path class="tool" stroke-width="5" d="M31 27L45 5"/>
    <path class="drift" d="M17 17Q21 13 17 9M26 16Q30 11 26 6"/>${pot}`,
  serve:`${steam}<path class="vessel" d="M12 23H52Q49 36 32 36T12 23Z"/>
    <path d="M5 40H59" stroke-width="4"/>`,
  eat:`<g class="tool"><path d="M34 17L55 4" stroke-width="4"/>
    <ellipse cx="29" cy="18" rx="8" ry="5" transform="rotate(-15 29 18)" ${gold}/></g>
    <path class="vessel" d="M11 25H53Q50 39 32 39T11 25Z M23 43H41"/>`,
  dishes:`<path class="vessel" d="M8 32Q32 37 56 32Q52 43 32 43T8 32Z"/>
    <g class="tool"><path class="vessel" d="M11 20Q32 24 54 20Q50 30 32 30T11 20Z"/></g>
    <path class="spark" d="M43 14l4-8m2 10 8-5M15 14l-5-6"/>`,
  clean:`<g transform="rotate(-19 32 24)">
    <path class="vessel" d="M4 24H18L25 19H60V25H33L28 30H17L5 36Z M24 30Q29 39 34 27"/>
    <path class="tool" ${gold} d="M29 10L42 12L49 29L34 33Z"/>
    <path class="spark" d="M51 11V3m-4 4h8"/></g>`,
  rummage:`<path class="vessel" d="M12 22H52V42H12Z M25 28H39"/>
    <path class="tool vessel" d="M9 12H55V20H9Z"/>
    <path class="spark" d="M52 8l5-5m0 11h5"/>`,
  tap:`<path class="vessel" d="M7 27V12H31V6M23 6H39M31 12H42Q53 12 53 24H42Q42 20 37 20H16V27Z"/>
    <path class="tool" ${gold} d="M48 24Q38 36 48 36T48 24Z"/>
    <path class="spark" d="M39 37l-5-4m21 3 5-4M36 41q10 4 20 0"/>`,
  flush:`<path class="vessel" d="M7 18C7 5 57 5 57 18Q55 33 41 36L43 43H21L23 36Q9 33 7 18Z"/>
    <ellipse cx="32" cy="18" rx="25" ry="10"/>
    <g transform="translate(32 18) scale(1 .43)"><path class="tool" stroke-width="4.5"
      d="M20 1C17-22-16-19-12 1Q-10 9 0 5M-20-1C-17 22 16 19 12-1Q10-9 0-5"/></g>${splash}`,
  meal:`${steam}<path class="vessel" d="M12 36Q13 19 32 19T52 36Z M5 40H59M30 15H34"/> ${splash}`,
  call:`<path class="vessel" d="M55 21Q55 36 32 36H27L15 43L17 33Q9 29 9 21Q9 6 32 6T55 21Z"/>
    <g class="tool" ${gold}><circle cx="21" cy="21" r="3"/><circle cx="32" cy="21" r="3"/><circle cx="43" cy="21" r="3"/></g>`
}

export function householdMark(kind){
  return pictures[kind]&&`<svg class="foley" viewBox="0 0 64 46" fill="none" stroke="currentColor"
    stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${pictures[kind].replace(/>\s+</g,'><').trim()}</svg>`
}

// Seconds into the actual chop and china takes, including the long pause
// while the cook repositions the food. Muted play keeps a visual rhythm.
const chops=[.12,.40,.68,.92,1.20,2.18,2.36,2.60,2.90,3.16,3.42,3.68,3.96,4.22]
const china=[.18,.56,1.70,2.12,3.28,3.52]
export function workRhythm(kind,time,period){
  if(time<0)return [0,0]
  const beats=kind==='cut'?chops:kind==='dishes'?china:null
  if(beats){
    let lift=0,hit=0
    for(const beat of beats){
      const d=time-beat
      if(d>=0)hit=Math.max(hit,1-d/.14)
      else if(d>-.19)lift=Math.max(lift,Math.sin(Math.PI*(-d/.19)**.65))
    }
    // In the fast double cut, let the blade reach the board before lifting.
    return [lift*Math.min(1,(1-hit)*3),hit]
  }
  const cycle=kind==='tap'?.45:kind==='flush'?.76:period*.72
  const phase=(time%cycle)/cycle
  return [phase,Math.max(0,1-Math.abs(phase-.77)*5)]
}

export function moveTool(el,signal,now){
  const {recognised:kind,period,playhead}=signal
  const loop=kind==='cut'?4.96:kind==='dishes'?4.38:period*18
  const [t,hit]=workRhythm(kind,playhead??now%loop,period)
  const swing=Math.sin(2*Math.PI*t)
  let motion
  switch(kind){
    case 'hood':motion=`rotate(${t*360*(signal.speed===2?2:1)}deg)`;break
    case 'cut':motion=`translateY(${-7*t}px) rotate(${12*t}deg)`;break
    case 'dishes':motion=`translateY(${-8*t}px) rotate(${8*t}deg)`;break
    case 'stir':motion=`rotate(${swing*27}deg)`;break
    case 'eat':motion=`translateY(${swing*5}px)`;break
    case 'clean':motion=`translateX(${swing*8}px)`;break
    case 'rummage':motion=`rotate(${-12*(swing+1)}deg)`;break
    case 'tap':motion=`translateY(${Math.min(6,t*8)}px) scale(${t<.8?1:0})`;break
    case 'flush':motion=`rotate(${t*360}deg)`;break
    case 'call':motion=`translateY(${swing*2}px)`;break
  }
  if(motion)el.style.setProperty('--motion',motion)
  el.style.setProperty('--hit',hit.toFixed(2))
  el.style.setProperty('--drift',(-swing*2.7).toFixed(1)+'px')
}
