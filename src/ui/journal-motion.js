const still=()=>document.body.classList.contains('still')||matchMedia('(prefers-reduced-motion:reduce)').matches
const soft='cubic-bezier(.22,.72,.19,1)'
const swing='cubic-bezier(.44,.04,.22,1)'

// The closed book occupies the right half of its open spread. Move its
// centre from the actual shelf item, then release the clasp before turning.
export function openJournal(journal,source){
  if(still())return
  const origin=source?.getBoundingClientRect()
  const r=journal.getBoundingClientRect()
  const x=(origin?.width?origin.left+origin.width*.5:r.left+r.width*.5)-r.left-r.width*.5
  const y=(origin?.height?origin.top+origin.height*.4:r.top+r.height*.5)-r.top-r.height*.5
  const cover=document.createElement('div')
  cover.className='journalBoard'
  cover.innerHTML='<b></b><i></i>'
  journal.querySelector('.binding').append(cover)
  journal.animate([
    {transform:'translate('+x+'px,'+y+'px) scale(.18) rotate(-11deg) translateX(-25%)',opacity:.38,easing:soft},
    {transform:'translateX(-25%) scale(.88) rotate(-3deg)',opacity:1,offset:.38,easing:swing},
    {transform:'none',opacity:1}
  ],{duration:970})
  cover.querySelector('i').animate([
    {transform:'rotateY(0)'},{transform:'rotateY(-146deg)',opacity:0}
  ],{duration:260,delay:156,fill:'both',easing:soft})
  const flip={duration:659,delay:336,fill:'both',easing:swing}
  const left=journal.querySelector('.leftLeaf')
  left.animate([{transform:'rotateY(180deg)'},{transform:'rotateY(-2deg)',offset:.91},{transform:'none'}],flip)
  const opened=cover.animate([{transform:'rotateY(0)'},{transform:'rotateY(-182deg)',offset:.91},{transform:'rotateY(-180deg)'}],flip)
  opened.finished.then(()=>cover.remove(),()=>cover.remove())
  journal.querySelector('.rightLeaf').animate([{filter:'brightness(.54)'},{filter:'none'}],flip)
  for(const item of journal.querySelectorAll('.dividers,.closePage')){
    item.animate([{opacity:0,transform:'translateX(2%)'},{opacity:1,transform:'none'}],
      {duration:240,delay:805,easing:soft,fill:'backwards'})
  }
}

function snapshot(page){
  const copy=page.cloneNode(true)
  copy.removeAttribute('style')
  for(const b of copy.querySelectorAll('button')){
    const row=document.createElement('div')
    row.innerHTML=b.innerHTML
    row.className=b.className
    b.replaceWith(row)
  }
  return copy
}

// A sheet curls around the spine. Each narrow strip shares its edge with
// the next one. The reverse carries the arriving page, with mirrored offsets.
export function turnJournal(binding,reverse,render){
  if(still())return render()
  binding.querySelector('.turnLeaf')?.remove()
  const left=binding.querySelector('.leftLeaf'),right=binding.querySelector('.rightLeaf')
  const front=snapshot(reverse?left:right)
  render()
  const back=snapshot(reverse?right:left)
  const page=document.createElement('div')
  page.inert=true
  page.className='turnLeaf'
  page.setAttribute('aria-hidden','true')
  const n=12,width=binding.clientWidth*.5/n
  const strips=[]
  for(let i=0;i<n;i++){
    const strip=document.createElement('div')
    const slice=reverse?n-1-i:i
    for(const [copy,index] of [[front,slice],[back,n-1-slice]]){
      const face=document.createElement('div')
      const leaf=copy.cloneNode(true)
      leaf.style.width=(n*width)+'px'
      leaf.style.left=(-width*index)+'px'
      face.append(leaf);strip.append(face)
    }
    strip.style.width=(width+.6)+'px'
    page.append(strip)
    strips.push(strip)
  }
  binding.append(page)
  const start=performance.now(),sign=reverse?-1:1
  function curl(now){
    if(!page.isConnected)return
    const u=Math.min(1,Math.max(0,(now-start)/535))
    if(u===1||still())return page.remove()
    const a=Math.PI*(u*u*(3-2*u)),curve=Math.sin(a)
    let x=0,z=0
    for(let i=0;i<n;i++){
      const angle=a+curve*(.58-1.16*i/(n-1))
      const shade=Math.max(.61,1-curve*(.12+.21*Math.cos(angle)))
      const style=strips[i].style
      style.transformOrigin=reverse?'right':'left'
      style.transform='translate3d('+(sign*x-(reverse?width:0))+'px,0,'+z+'px) rotateY('+(-sign*angle)+'rad)'
      style.setProperty('--shade',1-shade)
      x+=Math.cos(angle)*width
      z+=Math.sin(angle)*width
    }
    requestAnimationFrame(curl)
  }
  curl(start)
}
