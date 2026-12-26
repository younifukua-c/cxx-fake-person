// Recreate saves from the shipped rules in Git objects, without checking
// out an old worktree or touching a player's local storage.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {registerHooks} from 'node:module'
import {posix} from 'node:path'
import {checkpoint,restoreWorld} from '../src/core/checkpoint.js'
import {initLife} from '../src/core/daily-life.js'
import {areas} from '../src/core/grounds.js'

const git=(args,options={})=>execFileSync('git',args,{maxBuffer:16*1024*1024,...options})
const revisions=git(['log','--format=%H','d32083f','--','src/core','src/stories']).toString().trim().split('\n')
const files=new Map()
registerHooks({
  resolve(specifier,context,next){
    if(specifier.startsWith('save:'))return {url:specifier,shortCircuit:true}
    if(!context.parentURL?.startsWith('save:')||!specifier.startsWith('.'))return next(specifier,context)
    return {url:posix.join(posix.dirname(context.parentURL),specifier),shortCircuit:true}
  },
  load(url,context,next){
    if(!url.startsWith('save:'))return next(url,context)
    const name=url.slice(url.indexOf('/')+1)
    const source=files.get(name)
    if(!source)throw Error('Historical dependency not found '+name)
    return {shortCircuit:true,format:name.endsWith('.json')?'json':'module',source}
  }
})
let count=0
for(const revision of revisions){
  const paths=git(['ls-tree','-r','--name-only',revision,'--','src/core','src/stories']).toString().trim().split('\n')
  if(!paths.includes('src/core/checkpoint.js'))continue
  const input=paths.map(path=>revision+':'+path+'\n').join('')
  const blobs=git(['cat-file','--batch'],{input})
  let cursor=0
  files.clear()
  for(const name of paths){
    const end=blobs.indexOf(10,cursor)
    const length=Number(blobs.toString('utf8',cursor,end).split(' ')[2])
    assert.ok(Number.isInteger(length),name)
    files.set(name,blobs.toString('utf8',end+1,end+1+length))
    cursor=end+length+2
  }
  const old=id=>import('save:'+revision+'/src/core/'+id+'.js')
  const {household,newHousehold}=await old('household')
  const {estate,decision}=await old('estate')
  const {checkpoint:save}=await old('checkpoint')
  const init=files.has('src/core/daily-life.js')?(await old('daily-life')).initLife:null
  for(const [seed,guest] of [[0,'waiting'],[6811,'admit'],[14712,'refuse']]){
    const world=(newHousehold??household)(seed)
    const state=estate(world)
    init?.(state,world)
    if(guest!=='waiting')decision(state,guest)
    const props={box:{taken:true},soup:{delivered:false}}
    const snapshot=JSON.parse(JSON.stringify(save(state,world,props,{})))
    const prior=structuredClone(snapshot.estate)
    const restored=restoreWorld(snapshot)
    const s=snapshot.estate
    initLife(s,restored,true)
    const updated=checkpoint(s,restored,props,snapshot.flags)
    const resumed=restoreWorld(JSON.parse(JSON.stringify(updated)))
    assert.equal(s.seed,prior.seed)
    assert.equal(s.minute,prior.minute)
    assert.equal(s.guest,prior.guest)
    assert.deepEqual(s.stock,prior.stock)
    assert.equal(updated.box,true)
    assert.equal(s.life.drinking.cups.length,4)
    for(const p of resumed.all){
      assert.equal(p.profileId,prior.people[p.id].profile)
      assert.deepEqual([...p.traits],prior.people[p.id].traits)
      assert.ok(Number.isFinite(p.x+p.y+p.heading))
      if(p.id==='zhou')assert.ok(areas[p.zone].walkable([p.x,p.y]))
    }
    for(let i=0;i<60;i++)resumed.tick(1/60)
    count++
  }
  console.log('PASS',revision.slice(0,10),count)
}
assert.ok(count>=12)
console.log('PASS',count,'historical saves')
