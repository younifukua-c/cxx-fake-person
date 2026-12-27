import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {roomPoints} from '../src/core/interaction-range.js'
import {actionBubbles} from '../src/ui/action-bubbles.js'
import {actionGlyph} from '../src/ui/action-glyph.js'
import {placeMenu} from '../src/ui/place-menu.js'

const css=readFileSync(new URL('../public/action-glyph.css',import.meta.url),'utf8')
const mark=id=>actionGlyph('hand',id)

test('取放、盛水、喝水、树木与地面动作在静止模式下仍有不同轮廓',()=>{
  const gestures={
    'cup-take':'hoist','cup-drop':'place','cup-fill':'stream','cup-drink':'sip','cup-wash':'suds','cup-pump':'pump',
    pickUp:'hoist',dropHeld:'place',climb:'clamber',fell:'strike',waterRoots:'pour',
    pickLeaf:'hoist',dropLeaf:'place',sweepLeaves:'brush',pileHere:'gather',pull:'lift',
    'care-hair':'suds','care-bathe':'suds','care-rinse':'pour','care-full':'pour'
  }
  const silhouettes=new Set()
  for(const [id,motion] of Object.entries(gestures)){
    const glyph=mark(id)
    assert.ok(glyph.includes('class="ag-'+motion+'"'),id)
    for(const [,name] of glyph.matchAll(/class="ag-(\w+)"/g))assert.ok(css.includes('.ag-'+name+' '),name)
    const still=glyph.replaceAll(/ class="[^"]*"/g,'')
    assert.ok(!silhouettes.has(still),id)
    silhouettes.add(still)
  }
  assert.ok(mark('cup-fill').includes('ag-level'))
  assert.ok(mark('fell').includes('ag-chips'))
})

test('杯子按动作取图，杯号和水源均不改变手势',()=>{
  for(const source of ['basin','well','bathVanity','familyBasin','river','kitchen','porchWater']){
    assert.equal(actionGlyph('drop','cup-fill-'+source),mark('cup-fill'))
  }
  for(const id of ['cup-take-cup1','cup-pick-cup2'])assert.equal(mark(id),mark('cup-take'))
  for(const id of ['cup-table','cup-floor'])assert.equal(mark(id),mark('cup-drop'))
})

test('同一柜内的装备和烟机各挡位可从形状直接区分',()=>{
  const ids=['hood-low','hood-high','hood-off','hood-dark','hood-light','hood-auto']
  for(const key of ['umbrella','raincoat','flashlight'])ids.push('take-'+key,'store-'+key)
  const still=ids.map(id=>mark(id).replaceAll(/ class="[^"]*"/g,''))
  assert.equal(new Set(still).size,ids.length)
})

function scene(t){
  const {window,document}=globalThis
  const element=()=>({
    style:{setProperty(){}},dataset:{},classList:{toggle(){}},children:[],
    setAttribute(){},removeAttribute(){},addEventListener(){},remove(){},
    clientWidth:1440,offsetWidth:112,offsetHeight:56,
    getBoundingClientRect:()=>({width:1440,height:810}),
    append(child){this.children.push(child)},
    replaceChildren(...children){this.children=children}
  })
  const game=element(),menu=element()
  globalThis.window={innerWidth:1440,innerHeight:810,addEventListener(){}}
  globalThis.document={createElement:element,addEventListener(){},querySelector:id=>id==='#placeMenu'?menu:element(),
    getElementById:id=>id==='game'?game:element()}
  t.after(()=>{actionBubbles(false);Object.assign(globalThis,{window,document})})
  return {game,menu}
}

function iconOnly(button,id,label){
  assert.equal(button.innerHTML,mark(id))
  assert.deepEqual(button.children,[])
  assert.equal(button.ariaLabel,label)
  assert.ok(!button.title&&!button.textContent)
}

test('悬停只给可用图标，点击重新核对杯子状态，重复取放不被隐藏',t=>{
  const {game}=scene(t)
  let held=false,count=0
  const take={id:'cup-take-cup1',label:'拿杯子',hint:'水 × 8',run:()=>{held=true;count++}}
  const drop={id:'cup-floor',label:'放下',run:()=>{held=false}}
  const menu=actionBubbles(true,()=>({key:'cups',rows:[
    {id:'empty'},{id:'used',done:true},{id:'cup-drink',blocked:true},held?drop:take
  ]}),()=>true)
  const [root]=game.children
  const hover=()=>{
    menu.hover(340,290)
    assert.equal(root.children.length,1)
    const [button]=root.children
    iconOnly(button,held?drop.id:take.id,held?drop.label:take.label)
    return button
  }
  const stale=hover()
  held=true
  stale.onclick()
  assert.equal(count,0)
  hover().onclick()
  hover().onclick()
  hover().onclick()
  hover().onclick()
  assert.ok(held&&count===2)
})

test('地点与二级菜单显示图标，空组收回，旧按钮无法触发已失效的动作',t=>{
  const {menu}=scene(t)
  const item={id:'cup-fill-basin',label:'接水',hint:'100'}
  const options=()=>[{id:'empty'},{id:'held',done:true},{id:'missing',blocked:true},
    {id:'group',shape:'cup',label:'杯子',children:[item,{id:'closed',blocked:true}]}]
  const calls=[]
  const panel=placeMenu({},{player:{person:{}}},options,(...args)=>calls.push(args))
  panel.open('basin')
  assert.equal(menu.children[1].children.length,1)
  panel.command('group-group')
  const [head,rows]=menu.children
  assert.deepEqual(head.children.map(el=>el.dataset.do),['life-up','life-dismiss'])
  assert.equal(rows.children.length,1)
  iconOnly(rows.children[0],item.id,item.label)
  item.blocked=true
  panel.command('choose-'+item.id)
  assert.deepEqual(calls,[])
  assert.ok(menu.hidden&&!panel.showing())
  item.blocked=false
  panel.open('basin','group')
  panel.command('choose-'+item.id)
  assert.deepEqual(calls,[['basin',item.id]])
})

test('斜俯视逐杯逐瓶拾取，眼高保留原架子入口',t=>{
  scene(t)
  const hero={id:'zhou',zone:'hall',height:214,heading:0,visibility:1}
  const menu=placeMenu({},{player:{person:hero,available:()=>true},all:[hero]},()=>[],()=>{})
  const hall={x:0,y:0,scale:1}
  for(const id of ['cups','pantry']){
    const [x,y]=roomPoints[id]
    Object.assign(hero,{x,y})
    menu.update({hall,yard:hall},true,false,false,false)
    assert.equal(menu.shown(id),false,id)
    menu.update({hall,yard:hall,eyes:true},true,false,false,false)
    assert.equal(menu.shown(id),true,id)
  }
})
