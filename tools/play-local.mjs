// The Windows launcher keeps the same origin so automatic and manual saves remain available.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {setTimeout as delay} from 'node:timers/promises'
import {fileURLToPath} from 'node:url'

const url='http://127.0.0.1:2050/'
const probeOnly=process.argv.includes('--check')
// Both names and languages share the same playable page. Other entry points
// (including the studio and save transfer) may also display the game's name.
export async function ready(request=fetch){
  try{
    const result=await request(url,{signal:AbortSignal.timeout(4000),redirect:'error'})
    const html=result.ok&&/^text\/html(?:;|$)/i.test(result.headers.get('content-type'))?
      (await result.text()).replace(/<!--[\s\S]*?-->/g,''):''
    if(!html.includes('<main id="game">')||!html.includes('<canvas id="stage"')||
      !html.includes('<script type="module" src="/src/vigil.js"></script>')){
      throw Error('2050 端口正在运行其他服务，已保留原进程。')
    }
    return true
  }catch(e){
    if(e.cause?.code==='ECONNREFUSED')return false
    throw e
  }
}
async function play(){
  let host
  if(!await ready()){
    if(probeOnly)throw Error('游戏服务尚未启动。')
    host=spawn(process.execPath,['server.mjs'],{
      cwd:fileURLToPath(new URL('../',import.meta.url)),env:{...process.env,PORT:'2050'},stdio:'inherit'
    })
    for(let i=0;i<50;i++){
      await delay(150)
      if(host.exitCode!==null)throw Error('未能启动庄园。')
      if(await ready())break
    }
    if(!await ready()){host.kill();throw Error('游戏服务未就绪。')}
    console.log('游戏运行期间请保留这个窗口。退出游戏后可关闭。')
  }
  console.log('共生  '+url)
  if(!probeOnly)await once(spawn('explorer.exe',[url],{windowsHide:true,stdio:'ignore'}),'spawn')
}
if(import.meta.main??(process.argv[1]===fileURLToPath(import.meta.url))){
  play().catch(e=>{console.error(e.message);process.exitCode=1})
}
