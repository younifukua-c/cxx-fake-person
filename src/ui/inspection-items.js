import {msg,promptFor} from '../languages.js'
import {phoneSide} from '../core/actor-spec.js'
import {belongings} from '../core/search.js'
import {handoffBlock,handsUnavailable,pocketSearch,visiblePhone} from '../core/inspection-handoff.js'
import {fx} from '../ambience.js'
import {btn,heading} from './controls.js'
import {displayName} from './dialogue.js'
import {previewHandoff} from '../render/inspection-preview.js'

const label=id=>msg('inspect.'+id)
const settleSeconds=.52
const print=n=>'<div class="inspect-print find" style="background-position:'+(n%2*100)+'% '+(n>>1)*100+'%"></div>'

function searchView(choices,search,controls){
  const canvas=choices.querySelector('canvas'),hint=choices.querySelector('p')
  const take=choices.querySelector('[data-do=take-out]')
  const state={canvas,search,tilt:0,opened:0}
  const point=e=>{
    const r=canvas.getBoundingClientRect()
    return [(e.clientX-r.left)/r.width,(e.clientY-r.top)/r.height]
  }
  let drag
  function slide(u){
    search.slide(u>.975?1:u)
    hint.textContent=label(search.zip===1?'lift':'unzip')
    canvas.setAttribute('aria-label',hint.textContent)
    canvas.dataset.open=String(search.zip===1)
    take.hidden=!search.selected
  }
  canvas.onpointerdown=e=>{
    if(!state.ready||controls.blocked()||e.button!==0||drag!=null)return
    const [x,y]=point(e)
    if(search.kit.id==='satchel'&&Math.abs(x-(.36+.32*search.zip))<.068&&Math.abs(y-.45)<.072){
      drag=e.pointerId
      canvas.setPointerCapture(drag)
      fx('page')
    }
  }
  canvas.onpointermove=e=>{
    if(controls.blocked())return
    const [x]=point(e)
    if(drag===e.pointerId)slide((x-.36)/.32)
    state.tilt=Math.max(-1,Math.min(1,x*2-1))
  }
  canvas.onpointercancel=canvas.onlostpointercapture=()=>{drag=undefined}
  canvas.onpointerup=e=>{
    if(!state.ready||e.button!==0||controls.blocked())return
    if(drag!=null){drag=undefined;return}
    const [x,y]=point(e)
    const result=search.open(x,y)
    if(!result)return
    state.opened=controls.now()
    hint.textContent=label(result)
    take.hidden=!search.selected
    fx('page')
  }
  canvas.onkeydown=e=>{
    if(!state.ready||controls.blocked()||!['ArrowLeft','ArrowRight'].includes(e.key)||search.kit.id!=='satchel')return
    e.stopPropagation()
    e.preventDefault()
    slide(search.zip+(e.key==='ArrowRight'?.2:-.2))
  }
  slide(search.zip)
  return state
}

// One temporary exchange per observation, with no changes to wardrobe
// ownership, the phone track or the player's persistent inventory.
export function inspectionItems(person,renderer,choices,controls,open,preview){
  const viewer=controls.viewer()
  const title=()=>heading(displayName(person))
  const gear=part=>belongings(person.profile,part)
  const block=sight=>preview?undefined:handoffBlock(viewer,person,sight,controls.access())
  let requested,exchange,phone
  const glassVisible=()=>{
    const view=renderer.phoneView()
    return view&&view.focus!=='away'
  }
  const panel=()=>choices.dataset.kit&&!choices.hidden
  const available=part=>gear(part)&&(part!=='pack'||renderer.hasPack())
  const phoneOption=()=>visiblePhone(person,'coat')?btn('present-phone',label('presentPhone')):''
  function actions(){
    if(exchange?.remove)return exchange.progress===1?btn('dress',label('putOn')):''
    if(exchange)return ''
    return available('pack')||available('coat')?btn('belongings',label('belongings')):''
  }
  function menu(){
    open(title()+(available('pack')?btn('inspect-pack',label('requestPack')):'')+
      (available('coat')?btn('inspect-coat',label(gear('coat').remove?'requestCoat':'pocket')):'')+phoneOption())
  }
  function point(part){
    if(!available(part)||exchange&&exchange.part!==part)return
    requested=part
    if(exchange?.progress===1){showKit();return}
    const text=gear(part).remove?'remove':part==='pack'?'unpack':'pocket'
    open(title()+btn('kit',label(text),'next')+(part==='coat'?phoneOption():'')+btn('close',label('cancel')))
  }
  function reveal(item,shown=false){
    if(!item?.topic)return
    controls.save()
    const questions=person.memory.relatedTopics(item.topic).filter(controls.allowed)
      .map(t=>btn('ask-'+t,promptFor(person,t),'next')).join('')
    if(item.id==='phone'&&!shown)controls.showPhone()
    open(heading(label(item.id))+(item.id==='phone'?'':print(item.tile))+questions+
      (shown?'':btn('kit',label('search'))))
  }
  function showKit(){
    if(!exchange||exchange.progress<1||exchange.returning||block())return
    const {search}=exchange
    open(heading(label(search.kit.id))+
      '<canvas class="inspect-print kit" tabindex="0" width="800" height="800" aria-label="'+
      label(search.zip===1?'lift':'unzip')+'"></canvas><p aria-live="polite"></p>'+btn('take-out',label('takeOut'),'next'))
    exchange.view=searchView(choices,search,controls)
  }
  function refuse(reason){
    open(title()+'<p data-blocked="'+reason+'">'+label(reason)+'</p>'+(reason==='reach'?phoneOption():''))
  }
  function request(part){
    if(!available(part)||exchange)return
    const reason=block()
    if(reason)return refuse(reason)
    if(!preview&&controls.attend()===false)return refuse('busyHands')
    controls.lower()
    phone=null
    const search=pocketSearch(person,part,()=>exchange?.search===search&&panel()&&
      !controls.blocked()&&!exchange.returning&&exchange.progress===1&&!block())
    requested=part
    exchange={part,viewer,search,remove:!!search.kit.remove,side:phoneSide(person)==='left'?-1:1,
      progress:0,start:controls.now(),duration:part==='pack'?2.3:search.kit.remove?2.15:1.55}
    open(title()+'<p data-handing>'+label('handing')+'</p>')
    fx('page')
    controls.refresh()
  }
  function giveBack(){
    if(!exchange||exchange.returning)return
    exchange.view=null
    exchange.returning=true
    exchange.start=controls.now()
    exchange.from=exchange.progress
    exchange.lead=exchange.still?0:settleSeconds*(1-(exchange.focus??1))
    controls.refresh()
  }
  function command(id){
    if(id==='belongings')menu()
    else if(id==='inspect-coat'||id==='inspect-pack')request(id.slice(8))
    else if(id==='kit')exchange?showKit():request(requested)
    else if(id==='dress'){controls.lower();controls.clear();giveBack()}
    else if(id==='take-out')reveal(exchange?.view?.search.take())
    else if(id==='present-phone'){
      const item=visiblePhone(person,'coat')
      if(!item||exchange)return true
      if(handsUnavailable(person)||!preview&&controls.attend()===false){refuse('busyHands');return true}
      controls.clear()
      phone=item
      controls.showPhone()
    }else if(id==='inspect-screen'){
      if(phone?.presented&&glassVisible()){
        person.memory.notice(phone.topic)
        reveal(phone,true)
        phone=null
      }
    }else return false
    return true
  }
  function step(t,sight){
    if(phone){
      const button=choices.querySelector('[data-do=inspect-screen]')
      if(person.gesture!=='phone'||phone.presented&&!button){
        if(button)controls.clear()
        phone=null
      }else if(button)button.disabled=!glassVisible()
      else if(glassVisible()&&!controls.occupied()){
        phone.presented=true
        open(title()+btn('inspect-screen',label('examine'),'next'))
      }
    }
    const e=exchange
    if(!e)return
    if(!e.returning){
      const reason=block(sight)
      const cancelled=e.progress<1?!choices.querySelector('[data-handing]'):!e.remove&&!panel()
      if(reason||cancelled){
        if(reason&&panel())refuse(reason)
        giveBack()
      }
    }
    if(e.returning){
      const elapsed=t-e.start-e.lead
      e.focus=Math.min(1,1+elapsed/settleSeconds)
      e.progress=Math.max(0,e.from-Math.max(0,elapsed)/1.47)
      if(!e.progress){exchange=null;controls.refresh();return}
    }else if(e.progress<1){
      if(!e.progress&&!preview&&(person.walking||person.focus&&person.wait>0)){
        e.start=t
        return
      }
      e.progress=Math.min(1,(t-e.start)/e.duration)
      if(e.progress===1){e.delivered=t;showKit();controls.refresh()}
    }else if(e.part==='pack'||e.remove){
      e.focus=Math.max(0,1-(t-e.delivered)/settleSeconds)
    }
    return e
  }
  function previewGuide(guide,sight,t){
    if(!exchange)return guide.preview(sight,person,t)
    return previewHandoff(person,exchange,()=>guide.preview(sight,person,t))
  }
  return {actions,command,point,step,preview:previewGuide,get busy(){return exchange&&exchange.progress<1}}
}
