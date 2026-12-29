// Standalone until the main native queue owns the ecology action.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {fileURLToPath} from 'node:url'
import {reserve} from './test-slot.mjs'

const [mode='Rules']=process.argv.slice(2)
if(!['Rules','Assets','Check','Map'].includes(mode))throw Error('Expected Rules, Assets, Check or Map')
const lock=await reserve()
try{
  const file=fileURLToPath(new URL('./native-ecology.ps1',import.meta.url))
  const job=spawn('pwsh',['-NoProfile','-File',file,'-Mode',mode],{windowsHide:true,stdio:'inherit'})
  const [status]=await once(job,'close')
  process.exitCode=status??1
}finally{
  lock?.close()
}
