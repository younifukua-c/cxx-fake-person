// Keep uncooked UE and packaged checks out of other sessions' quiet-test slots.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {fileURLToPath} from 'node:url'
import {reserve} from './test-slot.mjs'

const [action,...args]=process.argv.slice(2)
if(!['Roots','Map','Contract','Furniture','Crockery','PlaceSetting','Cleaning','ServiceAisle','N01Parts','N01Stock','N01YardParts','N01Build','N01Check','Survey','Verify','Build','Package','Sdk','Rules'].includes(action))throw Error('Unknown native action')
const lock=await reserve()
try{
  const script=fileURLToPath(new URL('./native-pc.ps1',import.meta.url))
  const job=spawn('pwsh',['-NoProfile','-File',script,'-Action',action,...args],{windowsHide:true,stdio:'inherit'})
  const [status]=await once(job,'close')
  process.exitCode=status??1
}finally{
  lock?.close()
}
