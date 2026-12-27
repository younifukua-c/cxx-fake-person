import {record} from '../core/estate.js'
import {currentMeal,lightFire,switchOn} from '../core/temperature.js'
import {tuneIn} from '../core/conversation.js'
import {word} from './question-book.js'
import {toast} from './paper.js'
import {icon} from '../icons.js'
import {fx} from '../ambience.js'
import {stops,facing} from '../core/room.js'
import {tasks} from '../core/actions.js'
import {caption,msg} from '../languages.js'
import {$,btn} from './controls.js'
import {papers} from './dialogue.js'

// Both the front desk shortcuts and clicking a prop use the same arrival
// actions. Only the walking route waits for the actor to reach the object.
export function roomObjects(world,run,props,flags,{camp,life,visit,panels}){
  const actor=world.player,scene=world.people.gu.person.memory
  const {focus,select,awaken,showActions}=visit
  const {ask}=visit.dialogue
  const {note,subtitle,hidePanel}=panels
  function stock(){
    if(run){camp?.changed();return}
    $('#food').innerHTML=icon('rice')+(8+Number(props.box.taken)-Number(props.soup.delivered))
  }
  function signal(item){
    if(item==='hinge')fx('page')
    if(item==='clink')fx('tick')
    if(item==='supply'){
      if(run){run.stock.food++;record(run,{kind:'supply'})}
      stock();fx('accept')}
    if(run&&(item==='empty'||item==='stored')){camp.show('warehouse');return}
    if(item==='empty')note(msg('supplyBox'),msg('emptyBox'))
    if(item==='stored')note(msg('supplyBox'),msg('stored'))
    if(item==='served'){
      if(run)run.stock.food=Math.max(0,run.stock.food-1)
      stock();awaken()
      scene.state.patience=Math.max(0,scene.state.patience-3)
      showActions(true);visit.overlay.align()
      note(msg('soup'),msg('served'))
    }
  }
  function openLedger(){
    if(!scene.state.asked.has('sign'))ask('sign')
    else note(msg('ledger'),papers(world.people.gu.person).text,btn('decide',msg('decideGuest')))
  }
  function walkTo(id,intent){
    if(focus.view!=='room'||scene.state.over&&!focus.left)return

    if(life&&id==='kitchen'&&currentMeal(run)){life.command('kitchen');return}
    if(life&&!life.free())return
    if(life?.gatePending()){
      if(id==='visitor'&&life.addressed()){life.command('gate');return}
      if(id==='ledger'||id==='rates'){
        if(life.addressed()){camp.show('log');return}
        select('gu');awaken()
        if(id==='rates'){ask('price');return}
        openLedger()
        return
      }
      if(id==='kitchen'){camp.show('warehouse');return}
    }
    if(life&&id==='exit'){life.command('yard');return}
    if(life&&actor.person.zone==='yard'&&!['visitor','mom','dad'].includes(id)){
      life.cross('hall',()=>walkTo(id,intent));return
    }
    if((focus.left||world.people.gu.person.absent)&&['visitor','ledger','rates'].includes(id)){camp.show('log');return}
    if(run&&id==='kitchen'&&(world.people.mom.person.absent||world.people.gu.person.absent)){camp.show('warehouse');return}
    hidePanel()
    props.cancel()
    if(actor.person.holding){
      if(id==='visitor'||id==='kitchen'){select('gu');props.deliver()}
      else note(msg('soup'),msg('carrying'),btn('soup',msg('continueSoup')))
      return
    }
    if(id==='store'){showActions(false);props.openBox();return}
    if(focus.rounds&&(id==='ledger'||id==='rates')){
      note(msg('registered'),papers(world.people.gu.person).text,btn('notes',msg('testimony')))
      select('gu')
      return
    }
    if(id==='visitor'||id==='dad'||id==='mom'){
      select(id==='visitor'?'gu':id,true)
      if(actor.person.walking)actor.stop()
      return
    }
    if(id==='rates'||id==='ledger'){
      select('gu')
    }
    const [x,y]=stops[id==='kitchen'?'mother':id]
    showActions(false)
    const ignite=id==='stove'&&!run?.life?.fire
    const arrive=()=>onArrival(id,intent,ignite)
    const work={radio:'radio',tv:'look',phone:'phone',drawer:'search',ledger:'inspect',stove:'warm'}
    actor.go([x,y],()=>{
      actor.person.target=facing[id]??-1.55
      if(!work[id])return arrive()
      actor.perform(work[id],id==='radio'||id==='tv'?1.46:.88,arrive)
    })
  }
  function onArrival(id,intent,ignite){
    if(id==='rates'||id==='ledger')actor.face(focus.person)

    if(['visitor','rates','ledger'].includes(id))awaken()
    if(id==='rates'){ask('price');note(msg('rates'),msg('rateList'),btn('ask-room',msg('stay')));return}
    if(id==='ledger'){
      openLedger()
      return
    }
    fx('page')
    if(id==='drawer'){
      const clockReady=run&&!run.clock&&!run.foundClock
      note(msg('drawer'),(flags.hasKey?msg('emptyDrawer'):msg('keyDetail'))+(clockReady?'<br>'+msg('house.clockClue'):''),
        (flags.hasKey?'':btn('take',msg('takeKey')))+(clockReady?btn('clock',msg('house.windClock')):''))
    }
    if(id==='stove'){
      if(run){
        if(!lightFire(run,ignite))return note(msg('stove'),msg('yard.noWood'))
        stock()
      }else{
        flags.coals=!flags.coals
        note(msg('stove'),flags.coals?msg('fireOn'):msg('fireOff'))
      }
      fx('step')
    }
    if(id==='radio'||id==='tv'){
      switchOn(run,id)
      if(id==='radio'){fx('radio');flags.radio=true;scene.notice('bridge')}
      const fresh=tuneIn(run,actor.person,id)
      const report=(id==='radio'?msg('bulletin')+'<br><br>':'')+word('report.'+id)
      note(word(id+'Name'),report+(fresh?'<br><br>'+word('learn'):''))
      camp?.save()
    }
    if(id==='map'){scene.notice('water');if(run){camp.show('map');return}note(msg('tableMap'),msg('route')+(flags.radio?msg('bridgeClosed'):''))}
    if(id==='kitchen'&&run&&(focus.left||!run.stock.food))return camp.show('warehouse')
    if(id==='kitchen')note(msg('mother'),props.soup.delivered?msg('warmSoup'):msg('giveSoup'),props.soup.delivered?'':btn('soup',msg('sendSoup')))
    if(id==='phone'){
      if(intent==='directory'){life.command('town-book');return}
      const dad=world.people.dad.person
      fx('radio')
      const status=dad.absent?msg('house.lineNoise'):msg('dadDuty').replace('{action}',
        dad.walking?msg('walkingIndoor'):msg('action.'+dad.task,tasks[dad.task]))
      note(msg('switchboard'),status,(dad.absent?'':btn('call',msg('call')))+(life?btn('life-town-book',msg('town.name')):''))
    }
    if(id==='exit'){
      const facts=world.events.facts
      const marks=facts.has('printsInside')?msg('printsIndoor'):msg('printsOutdoor')
      note(msg('porch'),marks+(facts.has('latched')?msg('secured'):''),facts.has('latched')?'':btn('secure',msg('lockDoor')))
    }
  }
  function command(id){
    if(!['secure','take','soup','call'].includes(id))return false
    interact(id)
    return true
  }
  function interact(id){
    if(id==='secure'){
      hidePanel()
      actor.person.target=.2
      actor.perform('watch',1.25,()=>{
        world.events.apply({add:['latched']},actor.person.id)
        fx('tick')
        note(msg('porch'),msg('locked'))
      })
      return
    }
    if(id==='take'){flags.hasKey=true;fx('accept');camp?.save()
      note(msg('keyName'),msg('storedKey'),run&&!run.clock&&!run.foundClock?btn('clock',msg('house.windClock')):'');return}
    if(id==='soup'){
      if(actor.person.cupId||actor.person.cupMotion||world.people.mom.person.cupId||world.people.mom.person.cupMotion)return toast(msg('cup.hands'))
      if(run&&(!run.stock.food||world.people.gu.person.absent||world.people.mom.person.absent)){camp.show('warehouse');return}
      hidePanel()
      select('gu')
      props.deliver()
      return
    }
    if(id==='call'){
      fx('radio')
      const own=actor.person
      const reply=own.memory.say('duty',true)
      if(reply)subtitle(caption(own,reply),msg('person.'+own.profileId,own.name))
      note(msg('attendance'),world.all.filter(p=>!p.absent&&(p.id!=='gu'||run?.guest==='admit')).map(p=>
        msg('person.'+p.profileId,p.name)+'　·　'+(p.walking?msg('walking'):msg('action.'+p.task,tasks[p.task]))).join('<br>'))
      return
    }
  }
  return {stock,signal,walkTo,command}
}
