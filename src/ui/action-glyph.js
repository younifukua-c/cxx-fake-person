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

const actions={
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
  drink:svg(move('sip',line('M3 7h14v10q0 3-3 3H6q-3 0-3-3zM17 9h2a3 3 0 1 1 0 6h-2M4 11h12'))),
  mop:svg(move('lift',line('M13 16 19 5M7 13l11 6M8 14 3 17l10 5 4-4M10 16 7 18m6-1-3 3'))),
  eat:svg(line('M2 13h20c-1 5-4 7-10 7s-9-2-10-7zM8 22h8')+
    move('lift',line('M4 9h8q-4 5-8 0zm8 0 9-4'))),
  'cup-fill':svg(line('M3 11h14v7q0 3-3 3H6q-3 0-3-3zM17 13h2a3 3 0 1 1 0 6h-2M4 16h12')+
    move('pour',line('M10 2Q5 8 10 8 15 8 10 2z'))),
}

const verbs={
  'hood-light':'switchOn','hood-dark':'switchOff',on:'switchOn',off:'switchOff',
  nature:'status',mirror:'observe',patrol:'observe',inspect:'observe',
  pick:'pull',pluck:'pull',flower:'pull',grass:'pull',
  scoop:'grain',returnGrain:'scatter',pour:'scatter',stack:'wood',manger:'feed',
  sit:'seat',pass:'openDoor','care-cross':'openDoor','cup-drink':'drink','cup-quench':'drink',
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
  'hood-off':'coast','hood-high':'fast','cup-table':'lower','cup-floor':'lower','cup-take':'lift',
  broom:'lift',takeItem:'lift',dropHeld:'lower',returnItem:'lower',useHeld:'reach',
  rinse:'sweep',serve:'lift',fieldaxe:'lift',rackAxe:'lower',takeAxe:'lift',eggs:'lift',
  straw:'lift',loft:'lift',returnHay:'lower',descend:'lower',
  pickUp:'lift',takeTool:'lift',open:'lift',close:'lower'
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
  if(key.startsWith('spice-take-'))return actions.takeBottle
  if(key.startsWith('spice-return-'))return actions.returnBottle
  if(key.startsWith('spice-add-'))return actions.addSpice
  if(Object.hasOwn(actions,key))return actions[key]
  if(Object.hasOwn(verbs,key))return actions[verbs[key]]
  if(key.startsWith('cup-pick-'))return stock('cup','lift')
  if(key.startsWith('take-'))return stock('hand','lift')
  if(key.startsWith('store-'))return stock('hand','lower')
  if(key==='hangTool')return stock('broom','lower')
  if(key==='cleanFloor')return stock('broom','sweep')
  if(typeof shape!=='string')shape='hand'
  if(Object.hasOwn(motions,key))return stock(shape,motions[key])
  if(Object.hasOwn(illustrations,shape))return actions[illustrations[shape]]
  if(Object.hasOwn(actions,shape))return actions[shape]
  return stock(shape,Object.hasOwn(gestures,shape)?gestures[shape]:'focus')
}
