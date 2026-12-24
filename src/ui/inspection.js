import {msg,promptFor} from '../languages.js'
import {phoneSide} from '../core/actor-spec.js'
import {belongings,searchPocket} from '../core/search.js'
import {$,heading,btn} from './controls.js'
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
    document.body.dataset.orbit=s.busy?'pending':'true'
    if(s.live)canvas.dataset.sculpt=renderer.origin
    else delete canvas.dataset.sculpt
    $('#help').innerHTML=label('orbitHelp')
    const wait=s.busy?'<span>'+label('loading')+'</span>':''
    const dress=s.removed&&s.live&&s.changing==null?btn('dress',label('putOn')):''
    $('#action').insertAdjacentHTML('afterbegin',dress+wait)
  }
  function prepare(){
    loading??=import('../render/inspection-stage.js').then(m=>m.inspectionStage(canvas))
      .catch(error=>{loading=null;throw error})
    return loading
  }
  async function begin(person,rear,place){
    stop()
    const token=revision,model=person.profile.appearance.model
    session={person,place,live:false,busy:true,part:null,removed:false,changing:null}
    controls.refresh()
    try{
      const stage=await prepare()
      const observer={height:controls.viewerHeight(),subjectHeight:person.height,hand:phoneSide(person)}
      if(revision!==token||!await stage.show(model,rear,place,observer)||revision!==token)return
      renderer=stage
      session.busy=false
      session.live=true
      controls.refresh()
    }catch(e){
      if(revision!==token)return
      console.warn('Orbit unavailable',e)
      controls.unavailable(label('error'))
    }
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
      if(result.id==='phone')controls.showPhone()
      open(heading(label(result.id))+(result.id==='phone'?'':tile('find',result.tile))+questions+btn('kit',label('search')))
    }
  }
  function change(){
    controls.lower()
    session.changing=controls.now()
    controls.clear()
    fx('page')
    controls.refresh()
  }
  function point(x,y){
    if(!live()||session.changing!=null)return
    const part=renderer.hit(x,y)
    const p=session.person
    if(session.place&&!part){
      const xy=renderer.roomPoint(x,y)
      if(xy)controls.roomClue(...xy)
      return
    }
    if(part==='strap'&&session.place&&controls.strap())return
    if(['face','hand','shoe','leg','phone'].includes(part)){
      renderer.lens.focus(x,y,part)
      if(session.place&&part==='hand'){controls.inspectHand(renderer.grippingThumb(x,y));return}
      if(session.place||part==='leg'||part==='phone')return
    }
    if(part==='hand'){
      controls.detail('hand',renderer.grippingThumb(x,y))
      return
    }
    if(part==='shoe'&&p.profile.dialogue.shoe){controls.detail('shoe');return}
    if(part==='face')return
    session.part=part==='shirt'?'coat':part==='strap'?'pack':part
    const kit=gear()
    if(!kit)return
    if(kit.remove&&session.removed){showKit();return}
    const text=kit.remove?'remove':session.part==='pack'?'unpack':'pocket'
    open(heading(displayName(p))+btn('kit',label(text),'next')+btn('close',label('cancel')))
  }
  function command(id){
    if(!session)return false
    if(['left','right','up','down'].includes(id)){
      if(session.live){renderer.lens.turn(id);return true}
      if(session.busy)return true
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
  function paint(t,talking,lit){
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
    renderer.paint(s.person,t,talking,s.removed,progress,s.display,lit)
  }
  return {begin,stop,decorate,command,point,paint,live,prepare,
    get phoneView(){return live()?renderer.phoneView():null},
    get offered(){return !!session?.offered},
    get display(){return session?.display},
    offer(display){if(session){session.offered=true;session.display=display}},
    get pending(){return !!session?.busy},get lens(){return renderer.lens}}
}
