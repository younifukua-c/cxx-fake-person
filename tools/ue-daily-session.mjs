// One isolated, in-memory household per UE preview. All input and output points
// are projected boot positions in the continuous estate, including in the yard.
import {createInterface} from 'node:readline'
import {readFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife,advanceLife,hurry} from '../src/core/daily-life.js'
import {checkpoint,restoreWorld} from '../src/core/checkpoint.js'
import {cupSize,handleWater} from '../src/core/drinking.js'
import {door,enterZone,farmGrounds,moveZone} from '../src/core/grounds.js'
import {onEstate,groundPoint,worldLimits} from '../src/core/property-space.js'
import {feet,walkY} from '../src/core/walk-plane.js'
import {facing,stops} from '../src/core/room.js'
import {depth,settled} from '../src/core/gait.js'

const standard=JSON.parse(await readFile(new URL('../Unreal/Content/Python/daily_standard.json',import.meta.url),'utf8'))
const {unitCm}=standard.camera
const projection={hall:{x:0,y:0,scale:1}}
// Dusk's baked barn, pen and east wall still border the original apron.
const duskYard=farmGrounds([[922,266],[1097,298],[1190,358],[1316,392]])
const stand=stops.map
const step=1/90
// These are clip markers, not simulation deadlines. The household decides
// when the hand closes, hydration changes and ownership returns to the table.
const clips={pick:[2.4,3],lift:[3,3.5],drink:[3.5,5.5],lower:[5.5,6.58],table:[6.58,7.4],release:[7.4,8.2]}
const afterPose={lift:'drink',lower:'table',release:''}
const walkLoop=1.6

export function dailySession(){
  let world=newHousehold(0),s=estate(world)
  initLife(s,world)
  let dad,person,cup,save,stage='',issue=null,poseTime=0,walkTime=0,travelCm=0
  const position=()=>onEstate(person.zone,person.x,feet(person))
  function isolate(){
    dad=world.people.dad
    person=dad.person
    person.daily=true
    for(const p of world.all)p.absent=p!==person
    s.life.gate=false
    cup=s.life.drinking.cups[0]
  }
  isolate()
  moveZone(dad,'hall',[1020,674],-2.48)
  Object.assign(cup,{place:'table',x:stand[0],y:stand[1],ml:cupSize})

  function stop(){
    dad.stop()
    person.target=person.heading
    person.cupMotion=''
    person.cupProgress=0
    stage=''
    walkTime=poseTime=0
  }
  function fail(reason){
    stop()
    issue=reason
  }
  // Let enterZone carry the planted foot across the sill in one relocation.
  function relocate(area,zone,at,heading){
    dad.relocate(zone==='yard'?duskYard:area,zone,at,heading)
  }
  function go(zone,point,run){
    const crossing=person.zone!==zone
    const destination=crossing?door[person.zone]:point
    const goal=dad.go(destination,()=>{
      if(crossing){
        if(!enterZone(world,{person,relocate},zone))return fail('blocked')
        go(zone,point,run)
      }else if(stage==='approach')person.target=facing.map
    })
    if(!goal)return fail('busy')
    if(run&&!hurry(s,person))issue='tired'
  }
  function move({x,y,run=false}){
    if(!Number.isFinite(x)||!Number.isFinite(y)||typeof run!=='boolean'||
       x<worldLimits.left||x>worldLimits.right||y<worldLimits.top||y>worldLimits.bottom){
      issue='point'
      return
    }
    const {zone,local:[u,v]}=groundPoint(projection,x,y)
    // A mid-walk redirect keeps the motor's current speed and support foot.
    if(!person.walking)stop()
    stage=''
    go(zone,[u,walkY(u,v,zone)],run)
  }
  function approach(){
    if(stage){issue='busy';return}
    if(cup.place==='table'&&!cup.ml){issue='empty';return}
    stage='approach'
    go('hall',stand,false)
  }
  function action(name){
    stage=name
    const blocked=handleWater(s,dad,name,cup.id,error=>{
      if(error)return fail(error)
      // Let the actor lift or lower the vessel between two committed actions.
      // No second action exists until its pose is reached.
      stage=name==='pick'?'lift':name==='drink'?'lower':'release'
      poseTime=0
    })
    if(blocked)fail(blocked)
  }
  function advance(dt){
    if(!Number.isFinite(dt)||dt<0||dt>60){issue='dt';return}
    const count=Math.ceil(dt/step)
    let previousPoint=position()
    for(let i=0;i<count;i++){
      const slice=dt/count
      advanceLife(s,world,slice)
      const previous=stage
      world.tick(slice)
      // Measure the path along the floor, including bends within a long frame.
      // Both sides of a doorway project to the same point in this space.
      const point=position()
      travelCm+=unitCm*Math.hypot(point[0]-previousPoint[0],(point[1]-previousPoint[1])/depth)
      previousPoint=point
      walkTime=person.walking?(walkTime+slice*(person.running?1.72:1))%walkLoop:0
      if(stage==='approach'&&settled(person)){
        if(person.zone!=='hall'||Math.hypot(person.x-stand[0],person.y-stand[1])>1)return fail('near')
        action(cup.holder===person.id?(cup.ml?'drink':'table'):'pick')
      }else if(previous===stage&&stage in afterPose){
        poseTime+=slice
        if(poseTime>=clips[stage][1]-clips[stage][0]){
          const next=afterPose[stage]
          if(next)action(next)
          else stage=''
        }
      }
    }
  }
  function clipTime(){
    if(!clips[stage])return walkTime
    const [from,to]=clips[stage]
    if(stage in afterPose)return from+poseTime
    return from+(to-from)*person.phase/person.active.duration
  }
  return command=>{
    issue=null
    switch(command?.op){
      case 'tick':advance(command.dt);break
      case 'move':move(command);break
      case 'cup':approach();break
      case 'stop':stop();break
      case 'save':
        save=JSON.stringify(checkpoint(s,world,{box:{},soup:{}},{}))
        break
      case 'load':
        if(!save){issue='no-save';break}
        // As in the campaign, never replay a partially performed callback.
        const snapshot=JSON.parse(save)
        s=snapshot.estate
        world=restoreWorld(snapshot)
        isolate()
        if(person.zone==='yard'){
          const {x,y,heading}=snapshot.activities.dad
          dad.relocate(duskYard,'yard',[x,y],heading)
        }
        stop()
        travelCm=0
        break
      default:issue='command'
    }
    const [x,y]=position()
    return {actor:person.id,x,y,travelCm,heading:person.heading,zone:person.zone,stand:[...stand],
      walking:person.walking,running:!!person.running,phase:clips[stage]?'drink':person.walking?'walk':'idle',
      time:clipTime(),water:s.people[person.id].water,ml:cup.ml,place:cup.place,holder:cup.holder,id:cup.id,issue}
  }
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const send=dailySession()
  const lines=createInterface({input:process.stdin,crlfDelay:Infinity})
  for await(const line of lines){
    let command
    try{command=JSON.parse(line)}catch{command=null}
    process.stdout.write(JSON.stringify(send(command))+'\n')
  }
}
