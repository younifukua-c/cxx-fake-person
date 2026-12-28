import {createServer} from 'node:net'
import {once} from 'node:events'
import {setTimeout as wait} from 'node:timers/promises'

// A named pipe is released by Windows even if a developer cancels a run.
// There is no TCP listener and no stale PID file after a crash.
export async function reserve(){
  if(process.platform!=='win32')return
  const lock=createServer(socket=>socket.destroy())
  let waiting=false
  for(;;){
    try{
      lock.listen(String.raw`\\.\pipe\pineveil-quiet-node-tests`)
      await once(lock,'listening')
      return lock
    }catch(e){
      if(e.code!=='EADDRINUSE')throw e
      if(!waiting)console.info('另一组测试正在运行，等待空闲')
      waiting=true
      await wait(1500)
    }
  }
}
