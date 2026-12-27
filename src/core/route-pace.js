import {hurry} from './exertion.js'

// A second click changes the pace of that route. Shift is temporary and
// must never slow down or accelerate an unrelated destination on release.
export function routePace(run,p){
  let goal=null,held=false,jogging=false
  function eligible(){
    return p.walking&&p.goal&&!p.seatGoal&&!p.serving&&!p.holding&&!p.transfer&&!p.cupMotion&&!p.active
  }
  function jog(){
    if(!eligible()||p.running)return
    if(!hurry(run,p))return
    goal=p.goal
    jogging=true
    held=false
  }
  function hold(){
    if(!eligible()||p.sprinting)return
    const wasJogging=!!p.running
    if(!hurry(run,p,true))return
    goal=p.goal
    jogging=wasJogging
    held=true
  }
  function release(){
    if(held&&goal===p.goal&&p.sprinting){
      p.sprinting=false
      p.running=jogging
    }
    held=false
    if(!jogging)goal=null
  }
  function crossed(threshold){
    if(!threshold||threshold!==goal)return
    goal=eligible()&&hurry(run,p,held)?p.goal:null
  }
  return {jog,hold,release,crossed}
}
