import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,readdirSync,unlinkSync,rmdirSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {EventEmitter} from 'node:events'
import {PassThrough} from 'node:stream'
import {runExclusiveRemote,reconcileRemote} from '../tools/test-slot.mjs'
import {probeStation} from '../tools/private-probe.mjs'

function fixture(t){
  const path=mkdtempSync(join(tmpdir(),'pineveil-slot-'))
  t.after(()=>{
    for(const name of readdirSync(path))unlinkSync(join(path,name))
    rmdirSync(path)
  })
  return pathToFileURL(path+'/')
}

const host='test-machine'
const ready={expectedHost:host,preflight:()=>({host})}
const done=({id})=>({id,host,state:'finished',exit:0})
const journal=dir=>JSON.parse(readFileSync(new URL('remote-pending.json',dir),'utf8'))

test('办公保护先于私网检查，等候期间撤销授权也不能发包，查回执不能派发',async t=>{
  const dir=fixture(t)
  const office=value=>writeFileSync(new URL('office.lock',dir),value)
  office('unknown')
  await assert.rejects(probeStation({testPC:assert.fail,runJob:assert.fail},host,dir),/办公保护/)
  office('private-runner-idle')
  await assert.rejects(runExclusiveRemote({...ready,preflight(){office('unknown');return {host}},submit:assert.fail},dir),/办公保护/)
  assert.deepEqual(readdirSync(dir),['office.lock'])
  office('private-runner-idle')
  await assert.rejects(runExclusiveRemote({...ready,submit(){throw Error('lost')}},dir),/lost/)
  await assert.rejects(reconcileRemote({...ready,preflight:assert.fail},dir),/办公保护/)
  office('private-runner-lookup')
  await reconcileRemote({...ready,lookup:id=>done({id})},dir)
  await assert.rejects(runExclusiveRemote({...ready,preflight:assert.fail},dir),/办公保护/)
})

test('三方争用期间只允许一次派发，第二份提交与同步都被拦住',async t=>{
  const dir=fixture(t)
  let dispatched=0
  const first=await runExclusiveRemote({...ready,async submit(job){
    dispatched++
    assert.equal(journal(dir).id,job.id)
    const blocked={...ready,submit(){dispatched++;return done(job)}}
    await Promise.all([2,3].map(()=>assert.rejects(runExclusiveRemote(blocked,dir),/状态未知/)))
    return done(job)
  }},dir)
  const second=await runExclusiveRemote({...ready,submit:done},dir)
  assert.notEqual(first.id,second.id)
  assert.equal(dispatched,1)
})

test('超时或断线后保留任务，其他主机、串号和非终态回执均不能放行',async t=>{
  const dir=fixture(t)
  await assert.rejects(runExclusiveRemote({...ready,submit(){throw Error('timed out')}},dir),/timed out/)
  const job=journal(dir)
  await assert.rejects(runExclusiveRemote({...ready,submit:assert.fail},dir),/状态未知/)
  for(const bad of [{host:'wrong'},{id:'stale'},{state:'running'},{exit:null}]){
    await assert.rejects(reconcileRemote({...ready,lookup:()=>({...done(job),...bad})},dir),/结束回执/)
    assert.equal(journal(dir).id,job.id)
  }
  const verified=await reconcileRemote({...ready,lookup:id=>({...done({id}),exit:1})},dir)
  assert.equal(verified.exit,1)
  assert.equal(verified.id,job.id)
  await runExclusiveRemote({...ready,submit:done},dir)
})

test('私网无权确认或未关闭本机回退时不提交、不重试',async t=>{
  const dir=fixture(t)
  let checks=0
  for(const probe of [()=>{throw Error('denied')},()=>({host,offlineFallback:true}),()=>({host:'other',offlineFallback:false})]){
    await assert.rejects(probeStation({testPC(){checks++;return probe()},runJob:assert.fail},host,dir))
  }
  assert.equal(checks,3)
  assert.deepEqual(readdirSync(dir),[])
})

test('模拟单次回执只含机器名、流水号与常量运算，日志不带源文件、认证或输出',async t=>{
  const dir=fixture(t)
  const remote={testPC:()=>({host,offlineFallback:false}),runJob(peer,code){
    assert.ok(code.length<256)
    assert.doesNotMatch(code,/readFile|fetch|http|require\('(?!node:os')|process\./)
    const stub=Object.assign(new EventEmitter(),{stdout:new PassThrough(),kill:assert.fail})
    queueMicrotask(()=>{
      const id=code.match(/id:'([^']+)'/)[1]
      stub.stdout.end(JSON.stringify({...done({id}),value:42,unused:'private'}))
      stub.emit('close',0)
    })
    return stub
  }}
  const receipt=await probeStation(remote,host,dir)
  assert.equal(receipt.host,host)
  assert.equal(receipt.exit,0)
  assert.doesNotMatch(readFileSync(new URL('remote-'+receipt.id+'.done.json',dir),'utf8'),/private|unused/)
})
test('独立进程退出不释放未确认任务，其他两组重启读取同一记录',async t=>{
  const {spawnSync}=await import('node:child_process')
  const dir=fixture(t)
  const api=new URL('../tools/test-slot.mjs',import.meta.url)
  const env={...process.env}
  delete env.NODE_TEST_CONTEXT
  const run=()=>spawnSync(process.execPath,['--input-type=module','-e',`
    import {runExclusiveRemote} from '${api}'
    try{
      await runExclusiveRemote({expectedHost:'fixture',preflight:()=>({host:'fixture'}),
        submit:()=>process.exit(42)},new URL('${dir}'))
    }catch(error){
      if(!error.message.includes('状态未知'))throw error
      process.exitCode=43
    }
  `],{timeout:5000,windowsHide:true,encoding:'utf8',env})
  for(const expected of [42,43,43]){
    const proc=run()
    assert.equal(proc.status,expected,proc.stderr)
  }
  assert.equal(journal(dir).host,'fixture')
})
