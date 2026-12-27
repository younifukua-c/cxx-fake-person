import {icon} from '../icons.js'

// All SVG fragments and motion names are local constants. Targets supply lookup keys only.
const svg=content=>'<svg class="actionGlyph" aria-hidden="true" focusable="false" viewBox="0 0 24 24">'+content+'</svg>'
const line=d=>'<path d="'+d+'"/>'
const move=(motion,content)=>'<g class="ag-'+motion+'">'+content+'</g>'
const dot=(x,y,r=1.1)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="currentColor" stroke="none"/>'
const arrow=(x,y,up)=>line('M'+x+' '+y+'v'+(up?'-6m-2 2 2-2 2 2':'6m-2-2 2 2 2-2'))

function switchLamp(on){
  const bulb=line('M5 15c0-2-2.5-3.1-2.5-6a5.5 5.5 0 0 1 11 0c0 2.9-2.5 4-2.5 6zM5.5 18h5M7 21h2')
  const toggle=line('M17 6q0-2 2-2h1q2 0 2 2v12q0 2-2 2h-1q-2 0-2-2z')
  const filament=on?move('glow',line('M8 15v-4L6 9m2 2 2-2')+dot(8,8,1.65)):line('M2 15 13 3')
  return svg(bulb+filament+toggle+move(on?'on':'off',dot(19.5,on?7.5:16.5,1.55)))
}

function candle(lit){
  const base=line('M8 11h8v10H8zM5 21h14M12 11V9')
  return svg(base+(lit?move('glow',line('M13 2c-1 2-4 3-3 5a2.3 2.3 0 0 0 4-2z')):
    move('breeze',line('M2 5h8q3 0 2-3M6 8h10q4 0 3-3'))))
}

function torch(lit,drop=false){
  const grip=line('M3 17 12 8l-1-3 1-1 7 7-1 1-3-1-9 9zM8 15l2-2')
  if(drop)return svg(move('lower',grip)+line('M4 22h16'))
  const beam=lit?move('glow',line('M16 5V2m3 4 2-3m-1 5h3')):line('M17 2l5 5M22 2l-5 5')
  return svg(grip+beam)
}

function bottle(take){
  const flask=line('M8 5h7M9 5v2l-2 2v5h9V9l-2-2V5M8 10h7')
  // Palm supports the base. Both move together, leaving the shelf behind.
  const palm=line('M2 15h2l4 2h5q2 0 2 1l5-3q2-1 2 1l-6 5H8l-4-2H2')
  return svg(arrow(20,take?10:4,take)+move(take?'lift':'lower',flask+palm))
}

function season(){
  const pot=line('M2 15h20M5 15v3a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3v-3')
  const shaker=line('M5 2 13 6l-3 6-8-4zM10 5 7 10M15 5l2-2')
  return svg(pot+move('tip',shaker)+move('pour',dot(14,10)+dot(17,11.5,.85)))
}

function words(thought){
  const cloud=thought?line('M7 16a4.5 4.5 0 0 1-2-8.5A5 5 0 0 1 14 5a4 4 0 0 1 6 3 4.3 4.3 0 0 1-2 8z')+
    dot(7,19,1.2)+dot(3.8,21.5,.9):line('M5 4h14q2 0 2 2v9q0 2-2 2h-8l-6 4v-4q-2 0-2-2V6q0-2 2-2z')
  return svg(cloud+[8,12,16].map(x=>move('word',dot(x,10))).join(''))
}

function seat(rise){
  const chair=line('M3 8v8h12M5 16v5M13 16v5')
  const body=line('M9 7a2.2 2.2 0 1 1 0-4.4A2.2 2.2 0 1 1 9 7zM8 9v4.2h8l2 7h2M9 9l3 2h3')
  return svg(chair+arrow(19,rise?10:4,rise)+move(rise?'stand':'sit',body))
}

function doorway(open){
  const frame=line('M4 21V3h13v18M2 21h18')
  const panel=line(open?'M4 3l8 3v13l-8 2z':'M4 3h13v18H4z')+dot(open?9.5:14,12)
  return svg(frame+move(open?'open':'close',panel)+(open?line('M15 12h7l-2-2m2 2-2 2'):''))
}

function drapes(open){
  const rod=line('M2 3h20')
  const side=line(open?'M4 4h6Q9 12 6 13l2 7H3zM3 13h3':'M3 4h9v16H3zM6 5v14M9 5v14')
  const cloth=move(open?'part':'draw',side)
  return svg(rod+cloth+'<g transform="translate(24 0) scale(-1 1)">'+cloth+'</g>')
}

function sash(open){
  const frame=line('M2 21h20M4 21V3h16v18M12 3v8')
  const pane=line(open?'M4 8h16M4 14h16M12 8v6':'M4 11h16M12 11v10')
  return svg(frame+move(open?'lift':'lower',pane))
}

function valve(open){
  const tap=line('M2 8h12q6 0 6 6h-5q0-2-2-2H2M10 8V4')
  const handle=move(open?'openTap':'shutTap',line('M5 4h10M5 3v2M15 3v2'))
  const flow=open?move('pour',dot(17.5,17)+dot(17.5,20,.9)):line('M15 17l5 5m0-5-5 5')
  return svg(tap+handle+flow)
}

function grain(pour){
  const scoop=line('M2 6l8 4 1-2 9 4q-3 7-11 0l1-2')+dot(15,7)+dot(19,8)
  const seed=dot(11,17)+dot(15,18)+dot(18,16)
  return svg(arrow(5,pour?12:18,!pour)+move(pour?'tilt':'lift',scoop)+(pour?move('pour',seed):seed)+line('M6 21h15'))
}

// The shelf and direction remain readable even when the player disables motion.
const mug=(x,y)=>line('M'+x+' '+y+'h10v6q0 2-2 2h-6q-2 0-2-2zM'+(x+10)+' '+(y+1)+'h1a2.5 2.5 0 0 1 0 5h-1')
const palm=line('M2 14h1l3 2h5q2 0 2 1l2-1q2-1 2 1l-5 3H6l-3-2H2')
const parcel=line('M5 9l5-2 5 2v4l-5 2-5-2zm0 0 5 2 5-2m-5 2v4')
const leaf=line('M4 18q-3-9 11-12 1 12-9 12m-4 2 9-9')
function carry(item,take){
  return svg(line('M2 22h16')+arrow(20,take?13:7,take)+move(take?'hoist':'place',item))
}

const equipment={
  flashlight:line('M2 18l9-8-1-2 1-1 6 6-1 1-2-1-8 7zM8 16l3-3'),
  umbrella:line('M2 13a7 6 0 0 1 14 0Q13 11 9 13q-4-2-7 0M9 13v5a2 2 0 0 1-4 0M9 7v6'),
  raincoat:line('M6 9q3-5 6 0l3 1 2 7-3 1-2-6 1 8H5l1-8-2 6-3-1 2-7zM6 9l3 2 3-2M9 11v8')
}

function fan(speed){
  const blade=line('M8 12C1 8 9 1 10 7q0 2-2 5 7-6 7 1-2 3-7-1 1 8-4 6-4-4 4-6z')+dot(8,12)
  if(!speed)return svg(move('stopFan',blade)+line('M17 10h5v5h-5z'))
  const air=speed===1?'M17 12h4':'M17 9h3m-3 3h5m-5 3h3'
  return svg(move(speed===1?'slowFan':'fastFan',blade)+line(air))
}

function fillCup(){
  const tap=line('M2 5h5q4 0 4 4H8Q8 8 6 8H2M5 5V2M3 2h4')
  return svg(tap+mug(5,13)+move('stream',line('M9.5 10v3'))+move('level',line('M7 16q1.5-1 3 0t3 0')))
}

function sip(){
  const profile=line('M5 2v3l3 4H5v3h2m-2 3v1q0 2-3 2')+dot(3,5,.85)
  return svg(profile+move('sip',mug(9,12)+line('M11 15h6')))
}

function toss(){
  const flight=line('M7 6q7-7 14 3m-5-1 5 1V4')
  return svg(palm+flight+move('toss',dot(8,12,2.4)))
}

function storeSupply(){
  const grip=line('M3 2h6l6 1q3 1 2 5l-1 1-2-4h-4L8 8q-2 1-2-1l1-3H3')
  const box=line('M4 14v7h16v-7H4l-2-4m18 4 2-4m-12 7h4')
  return svg(move('stow',grip)+move('pack',dot(12,9,2.65))+box)
}

function bite(fruit){
  const face=line('M6 2v3l3 5H6v2h3')+dot(4,6,.85)
  const jaw=move('chew',line('M9 16H6v2q0 3-4 3'))
  const food=fruit?'M16 10c-6-3-6 9 0 8 6 1 7-11 0-8zm0 0q0-3 3-4':
    'M12 15Q11 7 21 6q1 10-9 9zm-1 2 6-6'
  return svg(face+jaw+move('bite',line(food)))
}

function climb(){
  const trunk=line('M16 22V7l-3-4m8 19V2M16 15l2-1')
  const climber=dot(8,7,2.35)+line('M8 11l4-1 3-4M8 11l-2 5 6-1 2 2M6 16l-3 5h3')
  return svg(trunk+move('clamber',climber))
}

function fell(){
  const trunk=line('M16 2v7l3 2-3 2v9M21 2v20')
  const axe=line('M3 21 12 8m-3-1 2-3 3 2 1 7q-4 0-6-3l1-2z')
  return svg(trunk+move('strike',axe)+move('chips',line('M15 15l-2 2m1-3h-2')))
}

function rake(pile){
  const scatter=move('gather',line('M2 18q1-4 5-2-1 4-5 2zm5 3 2-1'))
  if(pile)return svg(scatter+line('M10 21q4-13 12 0zM15 19l1-2M10 14l-2-2m2 2-2 2m2-2H2'))
  const broom=line('M14 13 20 3M11 11l6 4M11 11l-3 6 8 4 1-6M12 16l-1 2m3-1-1 2')
  return svg(scatter+move('brush',broom))
}

function bath(mode){
  const spray=move('pour',line('M6 7v2m4-2v2m4-2v2'))
  const shower=line('M2 2h6q6 0 8 3H5l2-3')+spray
  const tub=line('M2 15h20q-1 6-5 6H7q-4 0-5-6zM6 21l-1 1m13-1 1 1')
  const foam=move('suds',line('M6 14q-1-5 3-4 3-6 6 0 5-1 4 4')+dot(10,5))
  if(mode==='hair')return svg(foam+line('M3 21q2-12 14-6l4 4h-4v3m-4-3-2-2'))
  if(mode==='rinse')return svg(shower+line('M4 16v4m5-5v6m5-6v3m5-5v5'))
  return svg(tub+(mode==='full'?shower:foam))
}

const actions={
  'hood-off':fan(0),'hood-low':fan(1),'hood-high':fan(2),
  'hood-auto':svg(line('M8 14c0-2-2-2-2-5a5 5 0 0 1 10 0c0 3-2 3-2 5zM9 17h4')+
    move('glow',line('M20 6A10 10 0 1 1 3 5m0 5V5h5'))),
  climb:climb(),fell:fell(),pickUp:carry(parcel+palm,true),dropHeld:carry(parcel+palm,false),
  throwItem:toss(),storeSupply:storeSupply(),eatPlant:bite(false),eatFruit:bite(true),
  pickLeaf:carry(leaf,true),dropLeaf:carry(leaf,false),sweepLeaves:rake(false),pileHere:rake(true),
  'cup-take':carry(mug(3,11),true),'cup-drop':carry(mug(3,11),false),'cup-fill':fillCup(),drink:sip(),
  'cup-wash':svg(move('swayCup',mug(5,10))+move('suds',dot(9,6,1.7)+dot(14,3)+dot(17,6))+
    line('M2 21q2-2 5 0t5 0t5 0t5 0')),
  'cup-pump':svg(line('M8 21V7h6v14M5 21h12M14 9h5v3M8 13h6')+
    move('pump',line('M11 7V3L2 8'))+move('pour',dot(19,15)+dot(19,18))),
  waterRoots:svg(line('M11 14v5l-4 3m4-3 4 3M10 14q-6 0-6-6 6 0 6 6m2-3q0-7 7-7 0 7-7 7')+
    move('pour',dot(18,13)+dot(20,16)+dot(4,16))),
  'care-hair':bath('hair'),'care-bathe':bath('bathe'),'care-rinse':bath('rinse'),'care-full':bath('full'),
  switchOn:switchLamp(true),switchOff:switchLamp(false),light:candle(true),blow:candle(false),
  torchOn:torch(true),torchOff:torch(false),dropTorch:torch(false,true),
  takeBottle:bottle(true),returnBottle:bottle(false),addSpice:season(),
  think:words(true),talk:words(false),seat:seat(false),stand:seat(true),
  openDoor:doorway(true),closeDoor:doorway(false),
  openValve:valve(true),shutValve:valve(false),
  grain:grain(false),scatter:grain(true),
  harvest:svg(line('M3 4q8-2 18 0M12 3v4')+
    move('lower',line('M12 10q-6-3-7 2c-1 4 2 11 7 9 5 2 8-5 7-9q-1-5-7-2zM12 10q0-5 5-5-1 4-5 5'))),
  wood:svg(move('lift',line('M7 21a4 4 0 1 1 0-8 4 4 0 1 1 0 8zm-2-7L15 6a4 4 0 0 1 5 6L9 20M11 14l7-5')+dot(7,17))),
  feed:svg(line('M2 13h20l-3 6H5zM5 22l2-3m12 3-2-3')+
    move('lower',line('M6 12 4 8m5 4L8 6m4 6 2-7m1 7 4-5'))),
  openSash:sash(true),closeSash:sash(false),openCurtain:drapes(true),closeCurtain:drapes(false),
  status:svg(move('beat',line('M12 21S2 14 2 8a5.4 5.4 0 0 1 10-2 5.4 5.4 0 0 1 10 2c0 6-10 13-10 13z'))+
    line('M5 12h4l2-4 2 7 2-3h4')),
  observe:svg(line('M1.5 12Q12-3 22.5 12 12 27 1.5 12z')+
    move('scan',line('M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0')+dot(12,12))),
  pull:svg(line('M2 21q8-2 16 0')+arrow(20,14,true)+
    move('lift',line('M10 16V9M10 13q-7 0-7-7 7 0 7 7M10 9q0-6 7-6 0 6-7 6M7 18l3-3 3 3'))),
  mop:svg(move('lift',line('M13 16 19 5M7 13l11 6M8 14 3 17l10 5 4-4M10 16 7 18m6-1-3 3'))),
  eat:svg(line('M2 13h20c-1 5-4 7-10 7s-9-2-10-7zM8 22h8')+
    move('lift',line('M4 9h8q-4 5-8 0zm8 0 9-4'))),
}

const verbs={
  'hood-light':'switchOn','hood-dark':'switchOff',on:'switchOn',off:'switchOff',
  nature:'status',mirror:'observe',patrol:'observe',inspect:'observe',
  pick:'pull',pluck:'pull',flower:'pull',grass:'pull',
  scoop:'grain',returnGrain:'scatter',pour:'scatter',stack:'wood',manger:'feed',
  sit:'seat',pass:'openDoor','care-cross':'openDoor','cup-drink':'drink','cup-quench':'drink',
  'cup-table':'cup-drop','cup-floor':'cup-drop','cup-pick':'cup-take',takeItem:'pickUp',
  speak:'talk',chat:'talk',look:'observe',torch:'torchOn'
}
const illustrations={heart:'status',eye:'observe',talk:'talk',door:'openDoor',chair:'seat'}
const gestures={
  hand:'reach',broom:'sweep',axe:'chop',pot:'sway',fan:'spin',fish:'sway',sprout:'grow',
  walk:'step',back:'back',bolt:'step',ladder:'lift',phone:'ring',call:'ring',egg:'sway',
  drop:'fall',soap:'sweep',towel:'sway',pen:'sweep',clock:'sway',refresh:'spin',key:'sway',
  stove:'glow',lamp:'glow',bowl:'lift',crate:'lift',screen:'glow',book:'sway',rice:'sway'
}
const motions={
  broom:'lift',returnItem:'lower',useHeld:'reach',
  rinse:'sweep',serve:'lift',fieldaxe:'lift',rackAxe:'lower',takeAxe:'lift',eggs:'lift',
  straw:'lift',loft:'lift',returnHay:'lower',descend:'lower',
  takeTool:'lift',open:'lift',close:'lower'
}

function stock(shape,motion){
  const symbol=typeof shape==='string'&&/^[a-z]+$/.test(shape)&&!Object.hasOwn(Object.prototype,shape)?icon(shape):''
  const exists=symbol.includes('<path d="M')
  const base=exists?symbol:icon('hand')
  if(!exists&&motion==='focus')motion='reach'
  return base.replace('<svg ','<svg class="actionGlyph ag-'+motion+'" focusable="false" ')
}

/** Match the command before the object so that opposite actions never share a gesture. */
export function actionGlyph(shape,id){
  const key=typeof id==='string'?id:''
  if(key==='eatPlant'&&(shape==='fruit'||shape==='eatFruit'))return actions.eatFruit
  if(key.startsWith('spice-take-'))return actions.takeBottle
  if(key.startsWith('spice-return-'))return actions.returnBottle
  if(key.startsWith('spice-add-'))return actions.addSpice
  if(Object.hasOwn(actions,key))return actions[key]
  if(Object.hasOwn(verbs,key))return actions[verbs[key]]
  if(key.startsWith('cup-pick-')||key.startsWith('cup-take-'))return actions['cup-take']
  if(key.startsWith('cup-fill-'))return actions['cup-fill']
  if(key.startsWith('take-')||key.startsWith('store-')){
    const gear=key.slice(key.indexOf('-')+1)
    return carry(Object.hasOwn(equipment,gear)?equipment[gear]:parcel+palm,key.startsWith('take-'))
  }
  if(key==='hangTool')return stock('broom','lower')
  if(key==='cleanFloor')return stock('broom','sweep')
  if(typeof shape!=='string')shape='hand'
  if(Object.hasOwn(motions,key))return stock(shape,motions[key])
  if(Object.hasOwn(illustrations,shape))return actions[illustrations[shape]]
  if(Object.hasOwn(actions,shape))return actions[shape]
  return stock(shape,Object.hasOwn(gestures,shape)?gestures[shape]:'focus')
}
