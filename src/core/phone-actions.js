// Shared phone action. Time keys here are independent of the shoulder
// poses. "use" holds the screen towards its owner, "phone" offers it.
const readPose=1.82
export const offerPose=2.97
const ease=(t,a,b)=>{
  const x=Math.min(1,Math.max(0,(t-a)/(b-a)))
  return x*x*(3-2*x)
}
export function phoneAction(){
  const state={pose:0,phase:'rest',reach:0,press:0,swipe:0,wake:0,page:0}
  // The clock alone writes progress. Both renderers retain one live reader.
  const frame={}
  for(const key of Object.keys(state))Object.defineProperty(frame,key,{enumerable:true,get:()=>state[key]})
  Object.freeze(frame)
  let reading=0
  function reset(){
    reading=state.pose=state.reach=state.press=state.swipe=0
    state.wake=state.page=0
    state.phase='rest'
  }
  function advance(dt,action){
    const speed=.74+.26*ease(state.pose,.25,.72)
    if(action!=='phone'&&action!=='use'){
      // Release the screen before stowing. Never play the tap backwards.
      state.press=0
      state.wake=Math.min(state.wake,ease(state.pose,1.19,1.62))
      if(state.reach>0)state.reach=Math.max(0,state.reach-dt*5)
      else state.pose=Math.max(0,state.pose-dt*speed*1.21)
      state.phase='stow'
      if(!state.pose)reset()
      return frame
    }
    // Reaching for the phone again after it went dark starts a fresh use.
    if(state.phase==='stow'&&state.pose<1.62)reading=state.page=state.swipe=state.wake=0
    if(state.pose<readPose){
      state.pose=Math.min(readPose,state.pose+dt*speed)
      state.phase=state.pose<.76?'reach':'draw'
    }else if(reading<1.95){
      reading+=dt
      state.reach=ease(reading,.08,.42)*(1-ease(reading,1.46,1.84))
      state.press=ease(reading,.39,.49)*(1-ease(reading,.62,.73))+
        ease(reading,.86,.98)*(1-ease(reading,1.36,1.47))
      state.swipe=ease(reading,.99,1.36)
      // The page tracks the pad while in contact, then settles by inertia.
      state.wake=ease(reading,.51,.68)
      state.page=.19*state.swipe+.81*ease(reading,1.27,1.72)
      state.phase=reading<.39?'look':reading<.73?'tap':reading<.86?'wait':reading<1.48?'swipe':'check'
    }else{
      if(action==='phone')state.pose=Math.min(offerPose,state.pose+dt)
      state.phase=state.pose===readPose?'check':state.pose<offerPose?'turn':'present'
    }
    return frame
  }
  return {advance,reset}
}

// One clock per actor, independent of the number of render passes. Only a
// live performance owns a track. No renderer, save or character RNG owns it.
const tracks=new WeakMap()
export function stepPhone(person,dt){
  const intent=person.gesture
  let track=tracks.get(person)
  if(!track){
    if(intent!=='phone'&&intent!=='use')return
    track=phoneAction()
    tracks.set(person,track)
  }
  const frame=track.advance(Math.min(.12,dt),intent)
  if(frame.phase==='rest'||(intent&&intent!=='use'&&intent!=='phone')){
    tracks.delete(person)
    delete person.phonePose
  }else person.phonePose=frame
}

// Don't time out an onlooker who is still facing the glass. Wait for
// actual separation and an uninterrupted spell outside the usable view.
// A return toward the phone cancels the pending withdrawal immediately.
const driftTolerance=.12
const askAfter=2.4,withdrawAfter=5.6,finishedAfter=3
export function phoneOffer(){
  let missed=0,dwell=0,read=false,asked=false,done=false
  let closest=Infinity,furthest=0
  return function step(dt,view,canSpeak=true){
    if(done||!view)return
    const {focus,distance}=view
    dwell=focus==='reading'?dwell+dt:0
    if(dwell>=.28)read=true
    closest=Math.min(closest,distance)
    if(focus!=='away'||distance<furthest-driftTolerance){
      if(missed>0)closest=distance
      missed=furthest=0
      return
    }
    // Ignore breathing and slight adjustments of the offered hand.
    if(!missed&&distance-closest<driftTolerance)return
    furthest=Math.max(furthest,distance)
    // Never spend the reminder while another line owns the subtitles.
    // Still process returns above, including during his own question.
    if(!read&&!canSpeak&&!asked)return
    missed+=dt
    if(read){
      if(missed<finishedAfter)return
      done=true
      return 'lower'
    }
    if(!asked&&missed>=askAfter){
      asked=true
      return 'offer'
    }
    if(missed>=withdrawAfter){
      done=true
      return 'withdraw'
    }
  }
}
