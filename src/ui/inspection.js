import {msg} from '../languages.js'
import {phoneSide} from '../core/actor-spec.js'
import {$,btn} from './controls.js'
import {inspectionItems} from './inspection-items.js'
import {inspectionBearing} from '../core/inspection-bearing.js'
import {holdExchange} from '../core/inspection-handoff.js'
import {bearingGuide,detailCrops} from './inspection-guide.js'
import {previewPalm} from '../render/inspection-preview.js'
import {watchLive} from './watch-live.js'

const label=id=>msg('inspect.'+id)
const transitionsEnabled=()=>!document.body.classList.contains('still')&&!matchMedia('(prefers-reduced-motion: reduce)').matches

// A change of clothes lasts for one inspection. Evidence lives on the
// original person and is checkpointed immediately, even if we leave early.
export function inspection(canvas,controls){
  const choices=$('#choices')
  const {eyes}=controls
  let loading,renderer,session,revision=0
  const guide=eyes?null:bearingGuide(controls.inset&&((canvas,p,t)=>session.walk?
    session.walk.inset(canvas,t):controls.inset(canvas,p,t))),studio=location.pathname==='/play'
  const walking=()=>session?.walk&&!session.items.holding&&!['open','lifting'].includes(renderer.study?.status)
  const live=()=>!!session?.live
  function stop(){
    revision++
    session?.walk?.stop()
    renderer?.cancel()
    guide?.(null)
    delete canvas.dataset.full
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
    if(!eyes)$('#help').innerHTML=label('orbitHelp')
    const wait=s.busy?'<span>'+label('loading')+'</span>':''
    const dress=s.items?.actions()??''
    const details=s.live&&s.crops.available?btn('surroundings',label('objects')):''
    $('#action').insertAdjacentHTML('afterbegin',details+dress+wait)
  }
  function prepare(){
    loading??=import('../render/inspection-stage.js').then(m=>m.inspectionStage(canvas,eyes))
      .catch(error=>{loading=null;throw error})
    return loading
  }
  function direction(s){
    if(studio)return
    const viewer=controls.viewer()
    const sight=inspectionBearing(viewer,s.person,!eyes)
    // A table can stop the orbit but need not hide the person. Retain
    // only the actual sight line, never the sweep behind the obstacle.
    return !sight.visible&&(s.walk||controls.walkWorld?.())?inspectionBearing(viewer,s.person,false):sight
  }
  async function begin(person,visit){
    const place=visit?.portrait.shot
    stop()
    const token=revision,model=person.profile.appearance.model
    session={person,place,crops:detailCrops(visit),first:true,live:false,busy:true}
    controls.refresh()
    try{
      const stage=await prepare()
      if(revision!==token)return
      const bearing=direction(session)
      const outdoor=person.zone?person.zone!=='hall':!place&&!person.memory?.state.admitted&&person.profile.visits?.length>0
      const observer={height:controls.viewer().height,subjectHeight:person.height,hand:phoneSide(person),bearing,outdoor,subject:person}
      // Esc must invalidate the stage's own pending model, even on first entry.
      renderer=stage
      if(!await stage.show(model,false,place,observer)||revision!==token)return
      session.items=inspectionItems(person,stage,choices,controls,open,studio)
      const world=!studio&&controls.walkWorld?.()
      if(world)session.walk=watchLive(world,person,controls)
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
  function point(x,y){
    if(!live()||session.items.busy||session.walk?.blind)return
    const part=renderer.hit(x,y)
    const p=session.person
    if(!part)return
    if(part==='strap'&&session.place&&controls.strap())return
    if(['face','hand','shoe','leg','phone'].includes(part)){
      renderer.lens.focus(x,y,part,transitionsEnabled()?270:0)
      if(session.place&&part==='hand'){controls.inspectHand(renderer.grippingThumb(x,y));return}
      if(session.place||part==='leg'||part==='phone')return
    }
    if(part==='hand'){
      controls.detail('hand',renderer.grippingThumb(x,y))
      return
    }
    if(part==='shoe'&&p.profile.dialogue.shoe){controls.detail('shoe');return}
    if(part==='face')return
    session.items.point(part==='shirt'?'coat':part==='strap'?'pack':part)
  }
  function command(id){
    if(!session)return false
    if(session.walk?.blind&&id!=='back'&&id!=='escape')return true
    if(['left','right','up','down'].includes(id)){
      if(session.live){renderer.lens.turn(id);return true}
      if(session.busy)return true
      return false
    }
    if(!live())return false
    if(id.startsWith('study-')&&renderer.study){
      if(session.items.busy||controls.occupied())return true
      if(id==='study-showPalm'&&(renderer.study.status!=='free'||controls.attend()===false))return true
      renderer.study.focus(id.slice(6),!transitionsEnabled())
      return true
    }
    if(id==='surroundings'&&session.crops.available){
      open(session.crops.open())
      return true
    }
    if(id.startsWith('trace-')&&choices.querySelector('.inspectionObjects')){
      session.crops.choose(Number(id.slice(6)),controls.roomClue)
      return true
    }
    return session.items.command(id)
  }
  function paint(t,talking,lit,props){
    const s=session
    const sight=direction(s)
    if(s.walk){
      const state=s.walk.step(t,sight,walking())
      if(state==='lost'||state==='hidden'&&s.items.holding){controls.unavailable(label('lost'));return}
      if(state==='hidden'){
        guide.preview(sight,controls.viewer(),t)
        return
      }
    }else if(sight&&!sight.visible){controls.unavailable(label('lost'));return}
    renderer.lens.track(sight)
    const exchange=s.items.step(t,sight)
    if(exchange)exchange.still=!transitionsEnabled()
    if(exchange?.view)exchange.view.still=exchange.still
    const progress=exchange?.remove?Math.min(1,exchange.progress/.67):0
    const study=renderer.study
    const palm=study?.step(s.person,t,exchange,!transitionsEnabled())
    if(study?.status==='open'||study?.status==='lifting')holdExchange(controls.viewer(),s.person)
    if(guide)previewPalm(s.person,palm,()=>s.items.preview(guide,sight,t))
    renderer.paint(s.person,t,talking,progress===1,progress===1?0:progress,s.display,lit,props,exchange)
    if(eyes)return
    const frame=renderer.lens.frame()
    guide(sight,frame.yaw,sight&&renderer.lens.framing(),frame,study?.status)
    canvas.toggleAttribute('data-full',frame.scale<.66)
    if(s.first){
      s.first=false
      if(transitionsEnabled()){
        canvas.animate([{filter:'blur(5px) brightness(.66)'},{filter:'none'}],{duration:250,easing:'ease-out'})
      }
    }
  }
  return {begin,stop,decorate,command,point,paint,live,prepare,transitionsEnabled,
    get walkAngle(){return walking()?0:undefined},
    get obscured(){return !!session?.walk?.blind},
    get phoneView(){return live()?renderer.phoneView():null},
    get offered(){return !!session?.offered},
    get display(){return session?.display},
    offer(display){if(session){session.offered=true;session.display=display}},
    get pending(){return !!session?.busy},get lens(){return renderer.lens}}
}
