import {visitGarden,gardenState,tools,work,practice,difficulty} from '../core/garden.js'
import {canReadStats} from '../core/skills.js'
import {energyLimit} from '../core/stamina.js'
import {msg} from '../languages.js'
import {fx} from '../ambience.js'
import {toast} from './paper.js'
import {gardenView} from '../render/garden-view.js'

const t=k=>msg('garden.'+k)
const packets=['greens','tomato']
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const node=(tag,cls,text='')=>{
  const el=document.createElement(tag)
  el.className=cls;el.textContent=text
  return el
}
const local=['127.0.0.1','localhost','[::1]'].includes(location.hostname)
function measures(root,s,p,g,save,update){
  const xp=practice(s,p)
  const box=node('aside','gardenMeasures')
  const title=node('button','gardenTitle',t('edit')+'　P')
  const list=node('div','gardenFields')
  box.append(title,list);root.append(box)
  box.hidden=!local&&!canReadStats(p)
  const toggle=()=>{list.hidden=!list.hidden}
  title.onclick=toggle
  let index=0
  const fields=[]
  function field(key,obj,max,step=1){
    const row=node('label','')
    const input=node('input','')
    input.type='number';input.min=0;input.step=step
    input.disabled=!local
    input.dataset.value=key
    if(max)input.max=max
    const refresh=()=>{if(document.activeElement!==input)input.value=Number(obj()[key].toFixed(2))}
    input.onchange=()=>{
      if(!local||!input.value||!Number.isFinite(input.valueAsNumber)){input.value=obj()[key];return}
      const next=clamp(input.valueAsNumber,0,max||Number.MAX_SAFE_INTEGER-1)
      input.value=obj()[key]=step===1?Math.floor(next):next
      update();save()
    }
    row.append(node('span','',t(key)),input)
    list.append(row)
    fields.push(refresh)
  }
  list.append(node('b','',t('level')))
  for(const key of work)field(key,()=>xp)
  const block=node('b','')
  list.append(block)
  for(const key of ['moisture','growth'])field(key,()=>g.beds[index],100,.1)
  field('speed',()=>g,10000,.1);field('energy',()=>s.people[p.id],energyLimit(s.people[p.id]),.25)
  field('delay',()=>g,14400);field('penalty',()=>g,100)
  const guide=node('div','gardenGuide')
  list.append(guide)
  const recent=node('div','gardenDelta')
  list.append(recent)
  return {toggle,update(i){
    if(box.hidden||list.hidden)return
    if(i>=0&&i!==index&&!document.activeElement.matches('.gardenFields input'))index=i
    block.textContent=t('bed')+'　'+(index+1)
    for(const f of fields)f()
    guide.textContent=t('range')+' '+difficulty(s,p,'till').distance+'　'+t('wet')+' '+g.water+'/4'
    const h=g.history[0]
    recent.textContent=h?t(h.key)+' +1　'+t('energy')+' −'+h.cost:t('help')
  }}
}

export function openGarden(s,p,hooks,close){
  const visit=visitGarden(s,p)
  if(!visit){toast(t('away'));return}
  const g=gardenState(s)
  const root=node('section','garden'),canvas=node('canvas','gardenCanvas')
  root.id='garden'
  const exit=node('button','gardenBack','‹　'+t('back')+'　Esc')
  const status=node('div','gardenStatus'),hint=node('div','gardenHint')
  const count=node('div','gardenCount'),tip=node('div','gardenTip',t('turn'))
  const cursor=node('div','gardenPoint')
  const detail=node('span','gardenDetail')
  cursor.append(detail)
  const belt=node('div','gardenBelt')
  const slots=[...tools,'jar'].map((id,i)=>{
    const slot=node('div','gardenSlot')
    const sprite=node('i','')
    sprite.style.backgroundPosition=(i%3)*50+'% '+Math.floor(i/3)*100+'%'
    slot.append(sprite);belt.append(slot)
    return {slot,id}
  })
  root.append(canvas,exit,status,hint,count,tip,cursor,belt)
  const inventory=()=>{
    for(const {slot,id} of slots){
      slot.classList.toggle('held',visit.tool===id||id==='jar'&&g.jar)
      slot.classList.toggle('missing',!!g.rack[id])
    }
  }
  document.querySelector('#game').append(root)
  let view
  try{view=gardenView(canvas,g,visit)}
  catch(e){root.remove();console.error(e);toast(t('fallback'));return}
  const panel=measures(root,s,p,g,hooks.save,view.sync)
  let x=5.42,y=-3.45,hover={},drag=null,raf,until=0,notice='',last=0
  let renderedMinute=g.last
  const move={lift:0,cover:0,catching:false,pulling:0,watering:false}
  const actionKind={till:'till',cover:'cover',water:'water',leaf:'harvest',fruit:'harvest',weed:'weed',pest:'pest',eggs:'pest'}
  const mark=(key,duration=1150)=>{notice=t(key);until=performance.now()+duration}
  function sync(){
    view.sync();inventory();hooks.save()
    hover=view.pick(x,y)
    panel.update(hover.index)
  }
  function cancel(){
    if(drag?.weed)drag.weed.position.y=.018
    if(drag?.crop)drag.crop.position.y=drag.rootHeight
    if(drag?.fruit)drag.fruit.rotation.z=0
    if(drag?.lifted)drag.lifted.visible=true
    drag=null
    Object.assign(move,{bed:null,lift:0,cover:0,catching:false,pulling:0,watering:false})
    cursor.style.removeProperty('--done')
  }
  function leave(){
    cancel()
    if(view.focus&&!p.recovery){view.inspect(null);sync();until=0;return}
    cancelAnimationFrame(raf)
    window.removeEventListener('keydown',key,true)
    window.removeEventListener('blur',cancel)
    root.remove()
    visit.close();view.dispose();hooks.save();close()
  }
  function stow(){
    cancel()
    if(visit.tool){visit.grip('');sync();mark('stash')}
    else if(view.focus)leave()
  }
  function key(e){
    if(e.ctrlKey||e.metaKey||e.altKey)return
    e.stopImmediatePropagation()
    if(e.key==='Escape'){e.preventDefault();leave();return}
    if(e.target.matches('input'))return
    if(e.code==='KeyP'){panel.toggle();return}
    if(e.code==='KeyG'&&!view.focus&&!drag&&visit.tool){
      const pos=view.soilAt(x,y)
      if(pos&&visit.drop(clamp(pos.x,-1.48,1.48),clamp(pos.z,-.95,.91))){mark('drop');sync()}
    }
  }
  function coordinate(e){
    const r=canvas.getBoundingClientRect()
    x=(e.clientX-r.left)*16/r.width-8;y=4.5-(e.clientY-r.top)*9/r.height
    cursor.style.left=(x+8)*6.25+'%';cursor.style.top=(4.5-y)*100/9+'%'
    hover=view.pick(x,y)
    updateTarget()
  }
  function updateTarget(){
    canvas.dataset.hit=hover.item||hover.part||''
    canvas.dataset.index=hover.index??''
    const part=hover.part
    const show=view.focus&&!drag&&['dew','eggs','bug'].includes(part)
    detail.hidden=!show
    if(show){
      detail.textContent=t(part)
      detail.classList.toggle('left',x>6)
    }
  }
  function finish(action,hit,distance=0,jar=false){
    const issue=visit.finish(action,hit.index,distance,jar,hit.x,hit.z)
    if(issue){mark(issue);return false}
    view.settle(action,hit)
    if(action==='harvest'){drag.crop=null;drag.fruit=null}
    sync()
    fx('soil-'+(jar?'jar':action))
    if(action!=='seed'&&action!=='weed')mark(({pest:jar?'jarReady':'clean',eggs:jar?'jarEggs':'eggsGone',till:'ready',cover:'sprout',harvest:'stored'})[action]||action,900)
    return true
  }
  function sow(hit){
    if(!visit.count||hit.index==null||hit.part!=='earth')return
    if(finish('seed',hit)){
      drag.lastX=x;drag.lastY=y
      const grain=node('i','fallingSeed')
      grain.style.cssText=cursor.style.cssText
      root.append(grain);grain.onanimationend=()=>grain.remove()
    }
  }
  const length=()=>Math.hypot(x-drag.x,y-drag.y)*90
  function start(e){
    if(drag||e.button!==0&&e.button!==2)return
    coordinate(e);canvas.setPointerCapture(e.pointerId)
    until=0
    const hit=hover,item=hit.item,tool=visit.tool
    const b=g.beds[hit.index]
    drag={x,y,hit,lastX:x,lastY:y,high:y,id:e.pointerId,action:'turn',pan:e.shiftKey}
    if(e.button===2){drag.right=true;return}
    if(item){
      drag.action=packets.includes(item)?'scoop':'gear'
      return
    }
    if(view.focus){
      if(hit.part==='dew'){
        drag.action='dew'
        if(tool)mark('rest')
      }else if(hit.part==='bug'||hit.part==='eggs'){
        if(tool&&tool!=='tongs'){mark('rest');return}
        drag.action=hit.part==='eggs'?'eggs':'pest'
        drag.lifted=hit.object
        drag.lifted.visible=false
        move.catching=hit.part
      }
      return
    }
    if(!b)return
    if(tool==='hoe'){
      drag.action='till'
      return
    }
    if(tool==='can'){drag.action='water';return}
    if(hit.part==='seed'&&(!tool||packets.includes(tool))){
      drag.action='recover';return
    }
    if(visit.count){
      drag.action='seed';sow(hit)
      return
    }
    if(hit.part==='weed'&&!tool){
      drag.action='weed';drag.weed=viewTarget(hit,'weed')
    }else if(hit.part==='leaf'||hit.part==='bug'){
      drag.action=e.shiftKey&&!tool&&b.seed==='greens'?'leaf':'look'
      if(drag.action==='leaf'){
        drag.crop=viewTarget(hit,'crop')
        drag.rootHeight=drag.crop.position.y
      }
    }else if(hit.part==='fruit'||hit.part==='green'){
      drag.action='fruit';drag.fruit=hit.object
    }else if(b.tilled&&!b.buried&&b.seed&&!tool&&hit.x<-.075)drag.action='cover'
    else if(b.tilled&&!b.buried&&!b.seed)mark('ready')
  }
  function viewTarget(hit,name){
    for(let o=hit.object;o;o=o.parent)if(o.name===name)return o
  }
  function progress(){
    const dx=x-drag.x,dy=y-drag.y
    const b=g.beds[drag.hit.index]
    switch(drag.action){
      case 'till':return Math.max(0,Math.min(drag.high-drag.y,drag.high-y))*90
      case 'cover':return Math.max(0,dx*90)
      case 'water':return Math.max(0,-dy*90)
      case 'weed':return Math.max(0,dy*90)
      case 'leaf':return b?.seed==='greens'?Math.max(0,dy*90):0
      case 'fruit':return Math.abs(dx)*90
      default:return length()
    }
  }
  function moving(e){
    coordinate(e)
    if(!drag||e.pointerId!==drag.id)return
    const dx=x-drag.lastX,dy=y-drag.lastY
    drag.high=Math.max(y,drag.high)
    const n=progress()
    const kind=drag.action
    if(kind==='seed'){
      const steps=Math.floor(Math.hypot(dx,dy)/.27)
      if(steps){
        const u=drag.lastX,v=drag.lastY
        for(let i=1;i<=steps&&visit.count;i++)sow(view.pick(u+dx*i/steps,v+dy*i/steps))
        drag.lastX=x;drag.lastY=y
      }
      return
    }
    if(kind==='turn')view.rotate(dx,dy,drag.pan)
    const skill=actionKind[kind]
    if(skill){
      const distance=difficulty(s,p,skill).distance
      const amount=kind==='till'?.5*clamp((drag.high-drag.y)*90/distance,0,1)+.5*n/distance:n/distance
      cursor.style.setProperty('--done',clamp(amount,0,1)*360+'deg')
    }
    if(kind==='till')move.lift=clamp((y-drag.y)*90/difficulty(s,p,'till').distance,0,1)
    if(kind==='weed'||kind==='leaf'||kind==='fruit'){
      move.pulling=clamp(n/89,.01,1)
      if(drag.weed)drag.weed.position.y=.018+move.pulling*.198
      if(drag.crop)drag.crop.position.y=drag.rootHeight+.086*move.pulling
      if(drag.fruit)drag.fruit.rotation.z=clamp((x-drag.x)*.54,-1.15,1.15)
    }
    if(kind==='cover'){
      move.bed=drag.hit.index
      move.cover=clamp(n/difficulty(s,p,'cover').distance,.01,1)
    }
    if(kind==='water')move.watering=n>12
    drag.lastX=x;drag.lastY=y
  }
  function release(e){
    if(!drag||drag.id!==e.pointerId)return
    moving(e)
    const {hit,action}=drag,n=progress(),b=g.beds[hit.index]
    if(action==='gear'){
      if(visit.grip(hit.item,hit.ground)){sync();fx(hit.item==='jar'?'soil-jar':'tick')}
    }else if(action==='scoop'){
      if(!visit.scoop(hit.item,Math.min(16,1+Math.floor(n/12))))mark(visit.tool&&hit.item!==visit.tool?'rest':visit.count===16?'fill':'noSeed')
      else sync()
    }else if(action==='recover'){
      if(visit.recover(hit.index,hit.grain))sync()
    }else if(action==='till'){
      if(b.seed&&!b.tilled)mark('miss')
      else if(hover.index===hit.index)finish('till',hit,n)
      else mark('further')
    }else if(action==='weed'){
      if(finish(action,hit,n)&&p.heldPlant){
        if(view.focus)view.inspect(null)
        return leave()
      }
    }else if(action==='water')finish(action,hit,n)
    else if(action==='cover'){
      if(hover.index===hit.index&&hover.x>-.045)finish('cover',hit,n)
      else mark('further')
    }else if(action==='dew'){
      if(visit.wipeDew(hit.index,hit.object.userData.droplet)){
        hit.object.removeFromParent()
        sync();mark('dewGone',900)
      }
    }else if(action==='pest'||action==='eggs'){
      if(finish(action,hit,n,hover.item==='jar'&&g.jar)){
        drag.lifted.removeFromParent()
        drag.lifted=null
      }
    }else if(action==='fruit'){
      if(hit.part==='green')mark('unripe')
      else finish('harvest',hit,n)
    }else if(action==='leaf'||action==='look'){
      if(action==='leaf')finish('harvest',hit,n)
      else if(hit.leaf){
        fx('soil-leaf')
        view.inspect(hit)
        hover=view.pick(x,y)
      }
    }else if(drag.right&&length()<5)stow()
    cancel()
  }
  function instructions(){
    if(drag?.action==='scoop')return t(drag.hit.item)+'　× '+Math.min(16-visit.count,1+Math.floor(length()/12))
    if(move.catching)return t(g.jar?'catch':'wipe')
    if(performance.now()<until)return notice
    const {part,item,ground,index,x}=hover
    const b=g.beds[index]
    if(packets.includes(item))return t(item)+'　·　'+t('quantity')+' '+(g.loose[item]+24*s.stock.seed)+'　·　'+t('scoop')
    if(item)return t(item)+'　·　'+t(ground?'lift':item==='jar'?'pickJar':'grip')
    if(view.focus){
      if(part==='dew')return t(visit.tool?'dewTool':'wipeDew')
      if(part==='bug'||part==='eggs')return t(part)+'　·　'+t(g.jar?'tapJar':'wipe')
      return t('rotate')
    }
    if(visit.tool==='hoe')return t('swing')
    if(visit.tool==='can')return t('pour')+'　·　'+t('wet')+' '+g.water+'/4'
    if(part==='seed')return t('recover')
    if(visit.count)return t('sprinkle')
    if(part==='weed')return t('pluck')
    if(part==='fruit')return t('twist')
    if(part==='green')return t('unripe')
    if(part==='leaf'||part==='bug')return t('inspect')+(b.growth>=100&&b.seed==='greens'?' · '+t('pick'):'')
    if(b?.seed&&!b.buried)return t(b.tilled?'bury':'miss')
    if(b?.tilled&&!b.seed)return t('ready')
    return t('bare')
  }
  exit.onclick=leave
  canvas.onpointerdown=start;canvas.onpointermove=moving;canvas.onpointerup=release
  canvas.onpointercancel=canvas.onlostpointercapture=cancel
  canvas.oncontextmenu=e=>e.preventDefault()
  canvas.onwheel=e=>{
    e.preventDefault()
    coordinate(e)
    view.zoom(x,y,Math.exp(clamp(-e.deltaY*.0015,-1.1,1.1)))
    coordinate(e)
  }
  window.addEventListener('keydown',key,true)
  window.addEventListener('blur',cancel)
  const set=(el,text)=>{if(el.textContent!==text)el.textContent=text}
  function draw(ms){
    if(p.recovery)return leave()
    root.classList.toggle('examining',!!view.focus)
    if(ms-last>275){
      if(!drag&&g.last!==renderedMinute){view.sync();renderedMinute=g.last}
      if(view.focus&&!drag){hover=view.pick(x,y);updateTarget()}
      panel.update(hover.index)
      set(count,t('stored')+'  '+g.harvest+'　'+t('caught')+'  '+g.caught+(g.clutches?'　'+t('eggs')+' '+g.clutches:''))
      last=ms
    }
    const name=visit.tool||'hands'
    set(status,t(view.focus?'inspectLeaf':'garden')+'　·　'+t(name)+(visit.count?' × '+visit.count:''))
    set(hint,instructions())
    view.draw(x,y,hover,move)
    raf=requestAnimationFrame(draw)
  }
  inventory();draw(0)
  return {leave}
}
