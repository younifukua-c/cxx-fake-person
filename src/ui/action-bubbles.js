import {W,H,clamp} from '../render/lens.js'
import {actionGlyph} from './action-glyph.js'

const pinSelector='#places button'
const bridgeMs=225
const walkingGraceMs=1050
let detach

// The pointer can cross a sibling object on its way to a button. Keep the
// old choices alive for that short crossing, but never change a pressed key.
export function actionBubbles(enabled,resolve,available){
  detach?.()
  if(!enabled)return
  const game=document.getElementById('game'),stage=document.getElementById('stage')
  const root=document.createElement('div')
  root.id='actionBubbles'
  root.hidden=true
  game.append(root)
  const events=new AbortController()
  const listen=(node,event,fn)=>node.addEventListener(event,fn,{capture:true,signal:events.signal})
  let current,next,timer,inside=false,lastRead=0
  function cancel(){
    clearTimeout(timer)
    timer=null
    next=null
  }
  function close(){
    cancel()
    inside=false
    current=null
    root.hidden=true
    root.replaceChildren()
  }
  detach=()=>{close();events.abort();root.remove()}

  function coords(e){
    const box=stage.getBoundingClientRect()
    return [(e.clientX-box.left)*W/box.width,(e.clientY-box.top)*H/box.height]
  }
  function fresh(hit){
    if(!available()||hit.mark?.hidden||hit.mark&&!hit.mark.isConnected)return
    const target=read(hit.u,hit.v,hit.mark)
    if(target?.key===hit.key){
      if(hit.person)hit.seen=performance.now()
      return target
    }
    // The walker may have stepped away from the original pixel while the
    // mouse travels to the bubble. Keep its identity, never retarget a click.
    if(hit.person&&hit.reachable?.()&&performance.now()-hit.seen<walkingGraceMs*(inside?2:1))return hit
  }
  function read(u,v,mark){
    const hit=resolve(u,v,mark)
    return hit&&{...hit,u,v,mark}
  }
  function choose(id){
    const row=current&&fresh(current)?.rows.find(a=>a.id===id)
    close()
    if(row&&!row.blocked&&!row.done)row.run()
  }
  function layout(hit){
    const [x,y]=hit.anchor??[hit.u,hit.v]
    const rect=game.getBoundingClientRect()
    const w=root.offsetWidth*W/rect.width,h=root.offsetHeight*H/rect.height
    // Leave the adjacent row of objects reachable even at full zoom.
    const gap=Math.max(26,(hit.clearance??0)+10)
    const below=y-h-gap<92||!!hit.below&&y+gap+h<H-87
    const left=clamp(x-w/2,10,W-w-10)
    const top=clamp(below?y+gap:y-h-gap,72,H-h-87)
    // Keep a narrow corridor between the hit and the near edge of the
    // controls. A slow hand can stop over either dot without losing them.
    hit.bridge={left,edge:below?top:top+h,w}
    root.style.left=left/W*100+'%'
    root.style.top=top/H*100+'%'
    root.style.setProperty('--tail',clamp(x-left,12,w-12)/w*100+'%')
    root.classList.toggle('below',below)
  }
  function show(hit){
    cancel()
    if(!hit?.rows.length||!available())return close()
    current=hit
    lastRead=performance.now()
    if(hit.person)hit.seen=lastRead
    root.dataset.target=hit.key
    root.dataset.many=String(hit.rows.length>3)
    const buttons=hit.rows.map(({id,shape,label,glyph,hint,blocked,done},i)=>{
      const button=document.createElement('button')
      button.type='button'
      button.dataset.action=id
      button.style.setProperty('--i',i)
      button.innerHTML=actionGlyph(done?'check':shape,done?'check':glyph??id)
      const text=document.createElement('span')
      text.textContent=label
      if(blocked||done)button.disabled=true
      if(hint){
        const note=document.createElement('small')
        note.textContent=hint
        text.append(note)
      }
      button.append(text)
      button.onclick=()=>choose(id)
      return button
    })
    root.replaceChildren(...buttons)
    root.hidden=false
    layout(hit)
  }
  function offer(hit){
    if(inside)return
    if(!current){if(hit)show(hit);return}
    if(current.key===hit?.key){cancel();return}
    if(next?.key===hit?.key&&timer)return
    cancel()
    next=hit
    timer=setTimeout(()=>{
      if(!inside)show(next&&fresh(next))
    },hit?105:bridgeMs)
  }
  function hover(u,v,mark){
    if(!available()){close();return}
    const hit=read(u,v,mark)
    if(current&&!inside&&!hit?.precise&&hit?.key!==current.key){
      const {left,edge,w}=current.bridge
      const t=(v-current.v)/(edge-current.v)
      const dx=u-current.u
      if(t>=0&&t<=1&&dx>=(left-current.u)*t-7&&dx<=(left+w-current.u)*t+7){
        cancel()
        return current
      }
    }
    offer(hit)
    return hit
  }
  function refresh(blocked){
    if(!current)return
    if(blocked||!available())return close()
    if(performance.now()-lastRead<155)return
    lastRead=performance.now()
    const hit=fresh(current)
    if(!hit)return close()
    if(hit.rows.length!==current.rows.length||hit.rows.some(({id,label,blocked,hint},i)=>{
      const old=current.rows[i]
      return id!==old.id||label!==old.label||blocked!==old.blocked||hint!==old.hint
    }))show(hit)
  }

  root.onpointerenter=()=>{inside=true;cancel()}
  root.onpointerleave=()=>{inside=false;offer()}
  listen(document,'pointermove',e=>{
    if(e.target===stage||root.contains(e.target))return
    const mark=e.target.closest?.(pinSelector)
    if(mark&&!e.buttons&&e.pointerType!=='touch')hover(...coords(e),mark)
    else if(current)offer()
  })
  // A displaced menu pin can overlap a projected switch or a tiny bottle.
  // A physical click there has the same priority as a direct canvas hit.
  listen(document,'click',e=>{
    const mark=e.target.closest?.(pinSelector)
    if(!mark||!e.detail||!available())return
    const hit=resolve(...coords(e),mark)
    if(!hit?.precise)return
    e.stopImmediatePropagation()
    hit.tap()
  })
  listen(document,'pointerdown',e=>{if(!root.contains(e.target))close()})
  listen(document,'pointerout',e=>{if(!e.relatedTarget)close()})
  listen(document,'pointercancel',close)
  listen(document,'keydown',e=>{if(e.key==='Escape')close()})
  listen(document,'wheel',e=>{if(!root.contains(e.target))close()})
  // Focus moving from a HUD button to the offer is not leaving the window.
  window.addEventListener('blur',close,{signal:events.signal})
  listen(window,'resize',close)
  return {hover,close,refresh}
}
