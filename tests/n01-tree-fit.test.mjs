import test from 'node:test'
import assert from 'node:assert/strict'
import {fruitTrees,treeStand,fruitStage,pickFruit} from '../src/core/orchard.js'
import {fruitMounts,leafRegion} from '../tools/n01-tree-fit.mjs'

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' != '+b)

test('成熟树以树根为原点，结果枝接干，果心与柄座共用实物引用',()=>{
  const mounts=fruitMounts()
  const spurs=mounts.flatMap(t=>t.spurs),slots=spurs.flatMap(s=>s.fruit)
  assert.deepEqual([mounts.length,spurs.length,slots.length],[6,120,140])
  assert.equal(new Set(slots.map(f=>f.sourceId)).size,slots.length)
  const originals=new Map(fruitTrees.flatMap(t=>t.fruit.map(f=>[f.id,f])))
  for(const s of spurs){
    for(const i of [0,1])close(s.shootCm[i],s.chordCm[i])
    close(s.shootCm[2]-s.chordCm[2],2.3*.8*.19/.56)
    for(const slot of s.fruit){
      const f=originals.get(slot.sourceId)
      assert.deepEqual(slot.centreCm,[f.dx*.8,f.dz*.8,f.height*.8])
      assert.ok(s.socketCm[2]>slot.centreCm[2])
    }
  }
})

test('重复或脱离果台的果位不能按坐标就近认领',()=>{
  const t=structuredClone(fruitTrees[0])
  assert.throws(()=>fruitMounts([t,t]),/Invalid fruit/)
  t.fruit[0].anchor=t.fruit[0].anchor.slice()
  assert.throws(()=>fruitMounts([t]),/Invalid fruit/)
  t.arms[0].path[0]=[0,0,0]
  assert.throws(()=>fruitMounts([t]),/Detached/)
})

test('原型同一果台只摘一枚，手满、重复点击及次日不补造',()=>{
  const tree=fruitTrees.find(t=>t.species==='cherry')
  const [a,b]=tree.fruit
  const [x,y]=treeStand(tree,a)
  const p={x,y,id:'worker',zone:'yard',height:225}
  const s={day:1,seed:19,life:{}}
  assert.equal(a.anchor,b.anchor)
  const other=fruitStage(s.life,s.day,b)
  assert.ok(pickFruit(s,p,a.id).ok)
  assert.equal(p.heldPlant.sourceId,a.id)
  assert.equal(pickFruit(s,p,a.id).reason,'picked')
  assert.equal(pickFruit(s,p,b.id).reason,'busy')
  assert.equal(fruitStage(s.life,s.day,b),other)
  assert.deepEqual(s.life.orchard.picked,{[a.id]:1})
  assert.equal(fruitStage(s.life,s.day+1,a),'gone')
})

// UV control grids only. No images, mesh generation or rendering.
const grid=(rows,cols,slot=0)=>Array.from({length:rows*cols},(_,i)=>{
  const row=Math.floor(i/cols)
  if(rows===6){
    const t=[0,.14,.34,.58,.81,1][row],side=[-.5,-.18,0,.18,.5][i%cols]
    const rib=.5+.048*t // Third fruit leaf, from orchard-leaves.js.
    return [(slot+rib+2*Math.abs(side)*((side<0?.007:.993)-rib))/3,.036+.942*t]
  }
  const t=rows===7?[0,.12,.3,.5,.69,.87,1][row]:row/(rows-1)
  const rib=(slot===0?.515:.465)*(1-t)+.5*t
  const side=cols===3?i%cols-1:[-1,-.36,0,.36,1][i%cols]
  return [(slot+rib+Math.abs(side)*((side<0?.006:.994)-rib))/3,.042+.94*t]
})

test('原型三列阔叶映回同一张原图，近远叶柄和叶尖对齐，V 只反转一次',()=>{
  const far=leafRegion('woodland',grid(3,3,1))
  const near=leafRegion('woodland',grid(7,5,1))
  assert.equal(far.slot,1)
  for(const [i,j] of [[1,2],[7,32]])assert.deepEqual(far.sourceUV[i],near.sourceUV[j])
  const q=leafRegion('orchard',grid(6,5,2))
  close(q.sourceUV[2][0]*8192,8*(692+306/2))
  close(q.sourceUV[2][1]*8192,8*(546+432*(1-.036)))
  assert.ok(q.sourceUV[27][1]<q.sourceUV[2][1])
})

test('拒绝旧整幅八点叶、四分格松枝、跨岛和倒向输入',()=>{
  const old=[[.5,1],[0,.67],[.5,.67],[1,.67],[.06,.32],[.5,.32],[.94,.32],[.5,0]]
  assert.throws(()=>leafRegion('orchard',old),/grid/)
  assert.throws(()=>leafRegion('woodland',grid(4,3)),/grid/)
  const uv=grid(3,3)
  uv[3][0]+=.34
  assert.throws(()=>leafRegion('woodland',uv),/island/)
  assert.throws(()=>leafRegion('orchard',grid(6,5).map(([u,v])=>[u,1-v])),/orientation/)
  assert.throws(()=>leafRegion('pine',grid(3,3)),/Unknown/)
})
