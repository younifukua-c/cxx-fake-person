import {spawn} from 'node:child_process'
import {randomInt} from 'node:crypto'
import {access,constants,mkdir,mkdtemp,stat} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createInterface} from 'node:readline'
import {fileURLToPath} from 'node:url'

const viewport={width:7680,height:4320}
const keys=/^(?:[a-z0-9]|Arrow(?:Left|Right|Down|Up)|Escape|Space|Home|BracketLeft|BracketRight|Shift|Enter|Tab)$/
const buttons=['left','right','middle']
const integer=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max

// Only bind primitive input events. An input line cannot select an origin,
// file, script, selector, browser method, attachment, or arbitrary shortcut.
export function readStep(line){
  if(line.length>512)throw Error('输入行过长')
  const a=JSON.parse(line)
  const fields={
    click:['x','y','button'],move:['x','y'],wheel:['dy'],
    press:['key','hold'],down:['key','button'],up:['key','button'],shot:[],exit:[]
  }
  if(!a||typeof a.op!=='string'||!Object.hasOwn(fields,a.op)||
    Object.keys(a).some(k=>k!=='op'&&!(k==='wait'&&a.op!=='exit')&&!fields[a.op].includes(k)))
    throw Error('未知操作或参数')
  if('wait' in a&&!integer(a.wait,0,15000))throw Error('wait 须为 0 至 15000 毫秒')
  if('hold' in a&&!integer(a.hold,0,10000))throw Error('hold 须为 0 至 10000 毫秒')
  if((a.op==='click'||a.op==='move')&&(!integer(a.x,0,viewport.width-1)||!integer(a.y,0,viewport.height-1)))
    throw Error('坐标超出画面')
  if(a.op==='wheel'&&(!integer(a.dy,-4096,4096)||!a.dy))throw Error('滚轮步量错误')
  if((a.op==='down'||a.op==='up')&&('button' in a)===('key' in a))throw Error('指定一个按键或鼠标键')
  if((a.op==='press'||'key' in a)&&(typeof a.key!=='string'||!keys.test(a.key)))throw Error('未知按键')
  if('button' in a&&!buttons.includes(a.button))throw Error('未知鼠标键')
  return a
}

export async function playSteps(page,lines,capture,report){
  await capture(0)
  let n=0
  for await(const line of lines){
    let a
    try{a=readStep(line)}
    catch(error){report({ok:false,error:firstError(error)});continue}
    if(a.op==='exit')break
    const {mouse,keyboard}=page
    if(a.op==='move')await mouse.move(a.x,a.y)
    if(a.op==='click')await mouse.click(a.x,a.y,{button:a.button??'left'})
    if(a.op==='wheel')await mouse.wheel(0,a.dy)
    if(a.op==='press')await keyboard.press(a.key,{delay:a.hold??0})
    if(a.op==='down'||a.op==='up'){
      if(a.key)await keyboard[a.op](a.key)
      else await mouse[a.op]({button:a.button})
    }
    await page.waitForTimeout(a.wait??250)
    await capture(++n)
  }
}

export function firstError(error){
  return String(error?.message||error).trim().split(/\r?\n/)[0].slice(0,400)
}

// Resolve only an installed release. Missing executables are never fetched.
export async function installed(channel,canRun=async file=>{
  try{await access(file,constants.X_OK);return (await stat(file)).isFile()}
  catch{return false}
}){
  const bins=process.platform==='win32'?
    [process.env.PROGRAMFILES,process.env['PROGRAMFILES(X86)'],process.env.LOCALAPPDATA].filter(Boolean):[]
  const options={
    chrome:[...bins.map(b=>join(b,'Google/Chrome/Application/chrome.exe')),
      '/opt/google/chrome/chrome','/usr/bin/google-chrome-stable','/usr/bin/google-chrome',
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'],
    msedge:[...bins.map(b=>join(b,'Microsoft/Edge/Application/msedge.exe')),
      '/opt/microsoft/msedge/msedge','/usr/bin/microsoft-edge-stable',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'],
    chromium:['/usr/bin/chromium','/usr/bin/chromium-browser']
  }
  if(channel&&!Object.hasOwn(options,channel))throw Error('CHROME_CHANNEL 仅接受 chrome、msedge 或 chromium')
  for(const name of channel?[channel]:Object.keys(options)){
    for(const file of options[name]){
      if(process.platform==='win32'&&file.startsWith('/'))continue
      if(await canRun(file))return {name,file}
    }
  }
  throw Error('找不到本机已安装的浏览器 '+(channel||'Chrome、Edge 或 Chromium'))
}

export function localRequest(url,origin){
  const u=new URL(url)
  return u.protocol==='http:'&&!u.username&&!u.password&&u.origin===origin
}

async function localServer(media){
  const port=randomInt(49152,65536)
  const origin='http://127.0.0.1:'+port
  const child=spawn(process.execPath,[fileURLToPath(new URL('../server.mjs',import.meta.url))],{
    stdio:['ignore','pipe','pipe'],windowsHide:true,env:{...process.env,PORT:String(port),PINEVEIL_MEDIA:media}
  })
  const close=()=>{if(child.exitCode===null&&!child.killed)child.kill()}
  process.once('exit',close)
  let problem=''
  child.stderr.on('data',chunk=>{problem=(problem+chunk).slice(0,3000)})
  try{
    // Wait for *this* server's listen callback. On EADDRINUSE never
    // navigate to an existing service, even if it also serves the game.
    await new Promise((resolve,reject)=>{
      child.once('error',reject)
      child.once('exit',()=>reject(Error(problem.match(/Error: .*/)?.[0]||'本轮回环服务提前退出')))
      child.stdout.once('data',data=>String(data).trim()==='Pineveil Manor | '+origin+'/'?
        resolve():reject(Error('未确认本轮回环地址')))
    })
    return {origin,close,running:()=>child.exitCode===null&&!child.signalCode}
  }catch(error){close();throw error}
}

async function* commands(){
  const input=createInterface({input:process.stdin,terminal:false})
  try{yield* input}finally{input.close()}
}

const report=row=>console.log(JSON.stringify(row))
async function main(){
  if(process.argv.length!==2)throw Error('仅接受 stdin JSON，不接受命令行参数')
  const {name,file}=await installed(process.env.CHROME_CHANNEL)
  const base=process.platform==='win32'?'E:/temp/Pineveil/Solo':join(tmpdir(),'pineveil-solo')
  await mkdir(base,{recursive:true})
  const dir=await mkdtemp(join(base,'play-')),media=join(dir,'media')
  await mkdir(media)
  Object.assign(process.env,{TMPDIR:dir,TEMP:dir,TMP:dir})
  const {chromium}=await import('playwright-core')
  report({browser:name,file,dir,viewport})
  const browser=await chromium.launch({headless:true,executablePath:file,chromiumSandbox:true,
    args:['--disable-background-networking','--disable-sync','--disk-cache-dir='+join(dir,'cache')]})
  let server
  try{
    server=await localServer(media)
    const {origin}=server
    const context=await browser.newContext({viewport,deviceScaleFactor:1,serviceWorkers:'block',acceptDownloads:false})
    await context.route('**/*',route=>server.running()&&localRequest(route.request().url(),origin)?
      route.continue():route.abort('blockedbyclient'))
    await context.routeWebSocket('**/*',socket=>socket.close())
    const page=await context.newPage()
    const missing=new Set()
    page.on('pageerror',e=>report({pageError:firstError(e)}))
    page.on('response',async r=>{
      const path=new URL(r.url()).pathname
      if(path.startsWith('/cast/')&&!await r.json().then(x=>x.ready,()=>false))missing.add(path)
    })
    await page.goto(origin+'/?campaign=0&lang=zh-CN&resolution=8k',{timeout:900000})
    await page.locator('#cover [data-cmd=new]').waitFor({timeout:900000})
    await playSteps(page,commands(),async n=>{
      if(!server.running()||!localRequest(page.url(),origin))throw Error('已离开本轮回环服务')
      const file=join(dir,String(n).padStart(5,'0')+'.png')
      await page.screenshot({path:file,type:'png',timeout:120000})
      const info=await page.locator('#stage').evaluate(canvas=>({
        size:[canvas.width,canvas.height],view:document.body.dataset.view,
        scene:canvas.dataset.sculpt||canvas.dataset.world
      }))
      report({ok:true,file,...info,missing:[...missing]})
    },report)
  }finally{
    server?.close()
    await browser.close()
  }
}
if(import.meta.main)main().catch(error=>{
  report({ok:false,error:firstError(error)})
  process.exitCode=1
})
