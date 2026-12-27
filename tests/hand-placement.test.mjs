import {test} from 'node:test'
import assert from 'node:assert/strict'
import {newHousehold} from '../src/core/household.js'
import {estate} from '../src/core/estate.js'
import {initLife} from '../src/core/daily-life.js'
import {moveZone} from '../src/core/grounds.js'
import {takeFeed,feedStatus,feedLimit} from '../src/core/livestock.js'
import {heldForPlacement,placementStand,setDown,retrieve} from '../src/core/hand-placement.js'
import {handPlacement,tableLanding} from '../src/ui/hand-placement.js'
import {placeLeaf,leavesNear} from '../src/core/leaf-litter.js'
import {finishLeaf} from '../src/core/leaf-gather.js'
import {feet} from '../src/core/walk-plane.js'
import {depth} from '../src/core/country-space.js'
import {planPoint} from '../src/core/plan-angle.js'
import {tableFoot,diningTableHeight} from '../src/render/cup-positions.js'
import {storeAxe} from '../src/core/timber.js'
import {coatStand} from '../src/core/home-gear.js'

const spot={zone:'hall',x:960,y:670,height:0}
function game(zone='hall'){
  const w=newHousehold(2),s=estate(w),p=w.player.person
  initLife(s,w)
  moveZone(w.player,zone,zone==='hall'?[1250,685]:[-1120,670],0)
  const stand=target=>{
    const at=placementStand(p,target)
    assert.ok(at)
    moveZone(w.player,zone,at,0)
  }
  return {s,p,w,life:s.life,stand}
}
test('桌面投影跟随八个朝向，放杯只在选中图标后发出，离开原杯不重放',()=>{
  const {s,p}=game(),lift=diningTableHeight*Math.sqrt(1-depth*depth)
  const [x,y]=tableFoot()
  let selected,count=0
  p.cupId='cup3'
  for(let i=0;i<8;i++){
    const hall={angle:i*Math.PI/4,x:-100,y:-80,scale:1.9,cx:880,cy:367}
    const [u,v]=planPoint(hall,x,y+lift,lift)
    const pos=tableLanding(hall,u,v)
    assert.ok(Math.abs(pos.x-x)<.001&&Math.abs(feet(pos)-y-lift)<.001)
    assert.ok(placementStand(p,pos))
    assert.ok(placementStand({...p,x:726,y:355},pos))
    const life={free:()=>true,menu:{hiddenByWall:()=>false},work:{valid:()=>false},water:{
      put:([a,b],h)=>{assert.ok(Math.hypot(a-x,b-y)<.01);assert.equal(h,diningTableHeight);count++}
    }}
    const field={pin:(_,rows)=>{[selected]=rows;return true},leaves:{aiming:()=>false}}
    const hand=handPlacement(s,{frame:()=>({hall})},{person:p},life,field)
    assert.equal(hand.pin(u,v,'hall',[x,y],true),true)
    assert.equal(count,i)
    assert.equal(selected.glyph,'cup-drop')
    selected.run()
    p.cupId='cup4'
    selected.run()
    p.cupId='cup3'
    assert.equal(count,i+1)
  }
})
test('调料、斧和清洁工具保留原身份，重复回调和隔区放置不生效',()=>{
  for(const id of ['pepper','axe','broom','mop']){
    const {s,p,life,stand}=game()
    if(id==='pepper')life.pantry={held:id,left:{pepper:9}}
    else if(id==='axe')storeAxe(life,true)
    else{
      life.housekeeping={tools:{[id]:{holder:p.id}}}
      p.houseCarry=id
    }
    const held=heldForPlacement(life,p)
    assert.equal(held.id,id)
    assert.equal(setDown(s,p,held,spot),false)
    stand(spot)
    assert.equal(setDown(s,p,held,{...spot,zone:'yard'}),false)
    assert.ok(setDown(s,p,held,spot))
    assert.equal(setDown(s,p,held,spot),false)
    assert.equal(heldForPlacement(life,p),undefined)
    const item=life.placed[id]
    assert.equal(item.x,spot.x)
    assert.ok(retrieve(s,p,item))
    assert.equal(retrieve(s,p,item),false)
    assert.deepEqual(heldForPlacement(life,p),held)
    if(id==='pepper')assert.equal(life.pantry.left.pepper,9)
  }
})
test('手中落叶点到另一片草地，仍是原叶，室内也能放下取回',()=>{
  const {s,w,p,life}=game('yard')
  const leaf={id:'red/8',kind:'leaf',zone:'yard',x:p.x+50,y:p.y,height:1,born:s.minute-60,species:'maple',angle:.6,size:14}
  assert.ok(placeLeaf(s,leaf,leaf.x,leaf.y))
  assert.ok(finishLeaf(s,p,'pickLeaf',leaf))
  const dest={zone:'yard',x:p.x-52,y:p.y,height:0}
  const held=heldForPlacement(life,p)
  assert.ok(setDown(s,p,held,dest))
  assert.equal(p.heldLeaf,undefined)
  const moved=leavesNear(s,dest.x,dest.y,2).find(l=>l.id===leaf.id)
  assert.ok(moved)
  assert.ok(finishLeaf(s,p,'pickLeaf',moved))
  moveZone(w.player,'hall',[1250,685],0)
  moveZone(w.player,'hall',placementStand(p,spot),0)
  assert.ok(setDown(s,p,held,spot))
  assert.ok(retrieve(s,p,life.placed[leaf.id]))
  assert.equal(p.heldLeaf.id,leaf.id)
  assert.equal(p.heldLeaf.born,leaf.born)
})
test('散放的饲料不会在跨日补货时复制',()=>{
  const {s,p,life,stand}=game()
  stand(spot)
  assert.ok(takeFeed(life,s.day,'grain'))
  p.feedCarry='grain'
  assert.ok(setDown(s,p,heldForPlacement(life,p),spot))
  assert.equal(feedStatus(life,s.day+1).stock.grain,feedLimit-1)
  assert.ok(retrieve(s,p,life.placed.grain))
  assert.equal(life.livestock.held,'grain')
  assert.equal(p.feedCarry,'grain')
})
test('改点或物件易手后不能隔空放下，持书或手电沿用原物件位置',()=>{
  const {s,p,life,stand}=game()
  life.houseItems={fieldGuide:{carrier:p.id}}
  p.houseCarry='fieldGuide'
  stand(spot)
  const held=heldForPlacement(life,p)
  p.walking=true
  assert.equal(setDown(s,p,held,spot),false)
  p.walking=false
  assert.ok(setDown(s,p,held,spot))
  assert.equal(life.houseItems.fieldGuide.x,spot.x)
  Object.assign(coatStand(life).flashlight,{held:true,hanging:false,on:true})
  assert.equal(setDown(s,p,held,spot),false)
  assert.ok(setDown(s,p,heldForPlacement(life,p),spot))
  assert.equal(life.gear.flashlight.y,spot.y)
  assert.equal(life.gear.flashlight.on,false)
})
