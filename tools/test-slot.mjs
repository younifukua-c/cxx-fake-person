import {createServer} from 'node:net'
import {once} from 'node:events'
import {setTimeout as wait} from 'node:timers/promises'
import {randomUUID} from 'node:crypto'
import {existsSync,readFileSync,renameSync,writeFileSync} from 'node:fs'

const work=new URL('../.work/',import.meta.url)
const pending=dir=>new URL('remote-pending.json',dir)

// Entrypoints that can spawn local work must stop before probing the network.
// Check again after waiting, since office hours can begin while queued.
function guard(dir,mode){
  if(mode!=='lookup'&&existsSync(pending(dir)))throw Error('远端任务状态未知，须由原执行端核实结束。禁止重投或本机回退。')
  const office=new URL('office.lock',dir)
  if(!existsSync(office))return
  if(mode==='local')throw Error('办公保护生效，普通测试队列已停用。仅可直接执行事先核对的短小专项。')
  const approval=readFileSync(office,'utf8').trim()
  if(approval!==(mode==='lookup'?'private-runner-lookup':'private-runner-idle'))
    throw Error('办公保护生效，远端执行条件未确认。')
}

async function acquire(dir,mode){
  guard(dir,mode)
  if(process.platform!=='win32')return
  const lock=createServer(socket=>socket.destroy())
  // Isolate fixture journals from their parent npm test process.
  const suffix=dir===work?'':'-'+dir.pathname.split('/').filter(Boolean).at(-1)
  let waiting=false
  for(;;){
    try{
      lock.listen(String.raw`\\.\pipe\pineveil-quiet-node-tests`+suffix)
      await once(lock,'listening')
      break
    }catch(e){
      if(e.code!=='EADDRINUSE')throw e
      if(!waiting)console.info('另一组测试正在运行，等待空闲')
      waiting=true
      await wait(1500)
      guard(dir,mode)
    }
  }
  try{guard(dir,mode);return lock}
  catch(error){lock.close();throw error}
}

export function reserve(){
  return acquire(work,'local')
}

// The private runner adapter owns peer authentication and completion evidence.
// A timeout, process death or broken connection leaves the ticket in place.
// Never infer termination from the local SSH exit code or ticket age.
export async function runExclusiveRemote(runner,dir=work){
  const lock=await acquire(dir,'submit')
  try{
    const {host}=await runner.preflight()
    if(typeof host!=='string'||!/^[a-z0-9-]+$/.test(host)||host!==runner.expectedHost)throw Error('测试机身份不符')
    guard(dir,'submit')
    const job={host,id:randomUUID(),started:new Date().toISOString()}
    writeFileSync(pending(dir),JSON.stringify(job),{flag:'wx',flush:true})
    const result=await runner.submit({...job})
    return confirmFinished(job,result,dir)
  }finally{lock?.close()}
}

function confirmFinished(job,result,dir){
  if(result?.host!==job.host||result?.id!==job.id||result?.state!=='finished'||
     !Number.isSafeInteger(result.exit)||result.exit<0)throw Error('缺少同一执行端的结束回执，保留远端任务槽')
  const receipt={...job,finished:new Date().toISOString(),exit:result.exit}
  // No raw stdout, profile, private address, credentials or payload in the journal.
  writeFileSync(pending(dir),JSON.stringify(receipt),{flush:true})
  renameSync(pending(dir),new URL('remote-'+job.id+'.done.json',dir))
  return receipt
}

// Only the authenticated runner's read-only lookup may reconcile an interrupted
// job. This path cannot submit or retry anything.
export async function reconcileRemote(runner,dir=work){
  const lock=await acquire(dir,'lookup')
  try{
    const prior=JSON.parse(readFileSync(pending(dir),'utf8'))
    if(prior.host!==runner.expectedHost||!/^[a-f0-9-]{36}$/.test(prior.id))throw Error('任务记录不匹配')
    const {host}=await runner.preflight()
    if(host!==prior.host)throw Error('执行端不匹配')
    guard(dir,'lookup')
    return confirmFinished(prior,await runner.lookup(prior.id),dir)
  }finally{lock?.close()}
}
