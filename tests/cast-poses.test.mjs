import test from 'node:test'
import assert from 'node:assert/strict'
import {castPoses} from '../src/render/cast-poses.js'

function setup(){
  const cache=new Map(),selected=[],updates=[],meals=[]
  const pose=castPoses(p=>{
    selected.push(p)
    if(!cache.has(p))cache.set(p,{
      node:{id:p.id},
      update(person,dt,cups){
        updates.push({person,dt,cups})
        if(person.transfer||person.holding)return {p:person}
      }
    })
    return cache.get(p)
  },pairs=>meals.push(pairs.map(pair=>pair.p)))
  return {pose,selected,updates,meals}
}

test('镜头先筛人再建模，保留原顺序和杯子，空镜头无需造型',()=>{
  const {pose,selected,updates}=setup()
  const people=['a','b','c'].map(id=>({id,elapsed:1})),cups=[]
  const result=pose(people,cups,p=>p.id!=='b')
  assert.deepEqual(selected,[people[0],people[2]])
  assert.deepEqual(result.subset,selected)
  assert.deepEqual(result.figures.map(node=>node.id),['a','c'])
  assert.equal(updates[0].cups,cups)
  assert.deepEqual(pose(people,cups,()=>false),{subset:[],figures:[]})
  assert.deepEqual(pose([],cups),{subset:[],figures:[]})
  assert.equal(selected.length,2)
  assert.deepEqual(pose(people,cups).subset,people)
  assert.equal(selected.length,5)
})

test('交接时同时求解两人握点，只有入镜者挂入场景',()=>{
  const {pose,updates,meals}=setup()
  const giver={id:'a',elapsed:1,transfer:{},holding:true}
  const other={id:'b',elapsed:1}
  const receiver={id:'c',elapsed:1,transfer:{}}
  const people=[giver,other,receiver]
  const {subset,figures}=pose(people,[],p=>p===receiver)
  assert.deepEqual(subset,[receiver])
  assert.deepEqual(figures,[{id:'c'}])
  assert.deepEqual(meals,[[receiver,giver]])
  pose(people,[],p=>p===other)
  assert.equal(meals.length,1)
  assert.equal(updates.length,3)
  pose(people,[])
  assert.deepEqual(meals[1],[giver,receiver])
})

test('回到画面时用离屏时长释放握持，连续帧与读档仍限制步长',()=>{
  const {pose,updates}=setup()
  const [a,b]=[{id:'a',elapsed:1},{id:'b',elapsed:1}]
  pose([a,b],[])
  a.elapsed=b.elapsed=1.5
  pose([a,b],[],p=>p===a)
  a.elapsed=b.elapsed=1.5625
  pose([a,b],[])
  a.elapsed=b.elapsed=0
  pose([a,b],[])
  assert.deepEqual(updates.map(row=>row.dt),[.12,.12,.12,.0625,.5625,.12,.12])
})
