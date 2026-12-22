import {msg,promptFor} from '../languages.js'
import {belongings,searchPocket} from '../core/search.js'
import {$,heading,btn,handoff} from './controls.js'
import {displayName} from './dialogue.js'
import {fx} from '../ambience.js'

const label=id=>msg('inspect.'+id)
const duration=1.36
const tile=(id,n)=>'<div class="inspect-print '+id+'" style="background-position:'+(n%2*100)+'% '+(n>>1)*100+'%"></div>'

// A change of clothes lasts for one inspection. Evidence lives on the
// original person and is checkpointed immediately, even if we leave early.
export function inspection(canvas,controls){
  const choices=$('#choices')
  let loading,renderer,session,revision=0
  const live=()=>!!session?.live
  const gear=()=>belongings(session.person.profile,session.part)
  function stop(){
    revision++
    renderer?.cancel()
    session=null
    delete document.body.dataset.orbit
    delete canvas.dataset.sculpt
  }
  function decorate(){
    const s=session
    if(!s)return
    document.body.dataset.orbit=s.busy&&!s.photo?'pending':String(live())
    if(s.live)canvas.dataset.sculpt=renderer.origin
    else delete canvas.dataset.sculpt
    if(s.live||s.busy)$('#help').innerHTML=label('orbitHelp')
    const toggle=s.busy?'<span>'+label('loading')+'</span>':btn('orbit',handoff(label(s.live?'portrait':'orbit'),'F'))
    const dress=s.removed&&s.live&&s.changing==null?btn('dress',label('putOn')):''
    $('#action').insertAdjacentHTML('afterbegin',dress+toggle)
  }
  function changeMode(on){
    const s=session
    if(!s)return
    s.live=on
    s.photo=!on
    s.changing=null
    controls.clear()
    controls.refresh()
  }
  function prepare(){
    loading??=import('../render/inspection-stage.js').then(m=>m.inspectionStage(canvas))
      .catch(error=>{loading=null;throw error})
    return loading
  }
  async function begin(person,rear,place){
    stop()
    const token=revision,model=person.profile.appearance.model
    if(!person.profile.appearance.search)return
    session={person,place,live:false,busy:true,part:null,removed:false,changing:null}
    controls.refresh()
    try{
      const stage=await prepare()
      if(revision!==token||!await stage.show(model,rear,place)||revision!==token)return
      renderer=stage
      session.ready=true
      session.busy=false
      session.live=!session.photo
      controls.refresh()
    }catch(e){
      if(revision!==token)return
      console.warn('Orbit unavailable',e)
      session.busy=false
      session.failed=true
      controls.refresh();controls.warn(label('photoError'))
    }
  }
  function photo(){
    if(!session)return
    session.photo=true
    changeMode(false)
  }
  function open(content){
    controls.open()
    choices.innerHTML=content
    choices.dataset.kit='true'
    choices.hidden=false
    choices.scrollTop=0
  }
  function showKit(){
    const kit=gear()
    open(heading(label(kit.id))+tile('kit',kit.tile)+'<p aria-live="polite">'+label('pockets')+'</p>'+
      (session.removed?btn('dress',label('putOn')):''))
    const image=choices.querySelector('.kit')
    image.onclick=event=>{
      if(controls.blocked()||!live())return
      const r=image.getBoundingClientRect()
      const result=searchPocket(session.person,session.part,(event.clientX-r.left)/r.width,(event.clientY-r.top)/r.height)
      fx('page')
      if(!result?.topic){
        choices.querySelector('p').textContent=label(result?.id||'nothing')
        return
      }
      controls.save()
      const p=session.person
      const questions=p.memory.relatedTopics(result.topic).filter(controls.allowed).map(t=>btn('ask-'+t,promptFor(p,t),'next')).join('')
      open(heading(label(result.id))+tile('find',result.tile)+questions+btn('kit',label('search')))
    }
  }
  function change(){
    session.changing=controls.now()
    controls.clear()
    fx('page')
    controls.refresh()
  }
  function point(x,y){
    if(!live()||session.changing!=null)return
    const part=renderer.hit(x,y)
    const p=session.person
    if(part==='face'||part==='hand'||part==='shoe'){
      renderer.lens.focus(x,y,part)
      if(session.place)return
    }
    if(part==='hand'){
      controls.detail(null,'hand')
      return
    }
    if(part==='shoe'&&p.profile.dialogue.shoe){controls.detail(null,'shoe');return}
    if(part==='face')return
    session.part=part==='shirt'?'coat':part
    const kit=gear()
    if(!kit)return
    if(kit.remove&&session.removed){showKit();return}
    const text=kit.remove?'remove':part==='pack'?'unpack':'pocket'
    open(heading(displayName(p))+btn('kit',label(text),'next')+btn('close',label('cancel')))
  }
  function command(id){
    if(!session)return false
    if(id==='orbit'){
      if(session.changing!=null)return true
      if(session.failed)begin(session.person,false,session.place)
      else if(session.live)photo()
      else if(session.ready)changeMode(true)
      else photo()
      return true
    }
    if(['left','right','up','down'].includes(id)){
      if(session.live){renderer.lens.turn(id);return true}
      if(session.busy&&!session.photo)return true
      return false
    }
    if(!live())return false
    if(id==='dress'){
      if(session.removed&&session.changing==null)change()
      return true
    }
    if(id==='kit'){
      if(!gear()||session.changing!=null)return true
      if(gear().remove&&!session.removed)change()
      else showKit()
      return true
    }
    return false
  }
  function paint(t,talking){
    const s=session
    let progress=0
    if(s.changing!=null){
      progress=(t-s.changing)/duration
      if(progress>=1){
        s.removed=!s.removed
        progress=0
        s.changing=null
        controls.refresh()
        if(s.removed&&!controls.occupied())showKit()
      }
    }
    renderer.paint(s.person,t,talking,s.removed,progress)
  }
  return {begin,stop,decorate,command,point,paint,live,prepare,
    get active(){return !!session},get pending(){return session?.busy&&!session.photo},get lens(){return renderer.lens}}
}
