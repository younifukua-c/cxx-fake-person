import {readSelf} from '../core/self-knowledge.js'
import {msg} from '../languages.js'

const label=k=>msg('self.'+k)
function point(i,r){
  const angle=i*Math.PI/3
  return [(160+73*r*Math.sin(angle)).toFixed(1),(110-73*r*Math.cos(angle)).toFixed(1)]
}
const hex=r=>Array.from({length:6},(_,i)=>point(i,r).join(',')).join(' ')
const locations=[[160,12],[269,63],[269,139],[160,201],[51,139],[51,63]]

// Only a five-step projection reaches the DOM for an uncertain dimension.
// Coordinates, accessible labels and the visible graph use the same data.
export function selfRadar(s,p,developer){
  const fields=readSelf(s,p,developer)
  const reading=f=>f.value==null?label(f.band):Math.round(f.value)
  const description=fields.map(f=>label('axis.'+f.key)+' '+reading(f)).join(' · ')
  const rings=[1,.75,.5,.25].map(r=>'<polygon points="'+hex(r)+'"/>').join('')
  const lines=fields.map((_,i)=>'<path d="M160 110 L'+point(i,1).join(' ')+'"/>').join('')
  const outline=fields.map((f,i)=>point(i,f.radius).join(',')).join(' ')
  const marks=fields.map((f,i)=>{
    const [x,y]=point(i,f.radius),[tx,ty]=locations[i]
    const known=f.value!=null
    const dot=f.radius?'<circle cx="'+x+'" cy="'+y+'" r="3" fill="'+(known?'#ffe1a1':'#92c7bb')+'"/>':''
    return dot+'<text x="'+tx+'" y="'+ty+'" fill="#eddbb8">'+label('axis.'+f.key)+'</text>'+
      '<text x="'+tx+'" y="'+(ty+14)+'" fill="'+(known?'#ffdb85':'#95b9b2')+'">'+reading(f)+'</text>'
  }).join('')
  return `<svg role="img" aria-label="${description}" viewBox="0 0 320 220" width="100%" text-anchor="middle" font-size="12">
    <g fill="none" stroke="#d6be8d" stroke-opacity=".29" stroke-width=".8">${rings}${lines}</g>
    <polygon points="${outline}" fill="#73bcaa" fill-opacity=".23" stroke="#8ecabc" stroke-width="1.4"/>
    <circle cx="160" cy="110" r="2" fill="#d6be8d"/>${marks}
  </svg><small>${label(developer?'truth':'rule')}</small>`
}
