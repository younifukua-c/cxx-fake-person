import {app,BrowserWindow,dialog,Menu,session} from 'electron'
import {mkdirSync} from 'node:fs'
import {join} from 'node:path'

const test=process.env.PINEVEIL_TEST_ID
const checking=/^[a-f0-9-]{36}$/.test(test||'')
const offscreen=checking&&process.env.PINEVEIL_OFFSCREEN_TEST==='1'
const user=(process.env.USERDOMAIN+'-'+process.env.USERNAME).replace(/[^\p{L}\d_-]/gu,'_')
const home=checking?'E:/temp/Pineveil/Win64/check-'+test:join('E:/Pineveil/Windows',user)

function failure(message){
  if(checking)console.error(message)
  else dialog.showErrorBox('共生',message)
  app.exit(1)
}

try{
  for(const [key,folder] of Object.entries({userData:'Profile',sessionData:'Session',temp:'Temp',crashDumps:'Crash'})){
    const path=join(home,folder)
    mkdirSync(path,{recursive:true})
    app.setPath(key,path)
  }
  process.env.TEMP=process.env.TMP=process.env.TMPDIR=app.getPath('temp')
  process.env.PINEVEIL_MEDIA=join(home,'Camera')
  app.setAppLogsPath(join(home,'Logs'))
}catch{
  failure('无法建立存档和相册目录。请确认 E 盘可写。')
}

if(!app.requestSingleInstanceLock())app.quit()
else launch().catch(error=>failure('启动失败。请检查游戏文件是否齐全。\n'+error.message))

async function launch(){
  app.commandLine.appendSwitch('disable-background-networking')
  app.commandLine.appendSwitch('disable-component-update')
  app.setAppUserModelId('Pineveil.Manor')
  await app.whenReady()
  Menu.setApplicationMenu(null)
  // Load after setting the private card folder.
  const {gameContent,origin}=await import('./content.mjs')
  const game=await gameContent()
  const profile=session.defaultSession
  profile.protocol.handle('https',game.respond)
  profile.webRequest.onBeforeRequest((details,reply)=>{
    const url=new URL(details.url)
    if(details.method!=='GET'){
      // Electron can omit Origin on in-process protocol requests. Only
      // permit camera writes from the application's own top-level frame.
      const localCamera=url.origin===origin&&/^\/camera(?:\/|$)/.test(url.pathname)
      const trustedFrame=details.webContentsId===window.webContents.id&&
        details.frame===window.webContents.mainFrame&&details.frame.url.startsWith(origin+'/')
      reply({cancel:!localCamera||!trustedFrame})
      return
    }
    reply({cancel:url.origin!==origin&&!['data:','blob:','about:'].includes(url.protocol)})
  })
  profile.setPermissionRequestHandler((_wc,permission,reply)=>reply(permission==='fullscreen'))
  profile.setPermissionCheckHandler((_wc,permission)=>permission==='fullscreen')
  profile.on('will-download',(event,item)=>{
    const url=new URL(item.getURL()),name=item.getFilename()
    if(checking)console.log('Export',name,url.protocol,url.origin)
    const save=url.protocol==='blob:'&&url.origin===origin&&/^Pineveil-\d+\.json$/.test(name)
    const capture=url.origin===origin&&/^\/camera\/[a-f0-9-]{36}$/.test(url.pathname)&&
      /^Pineveil-D\d+-\d{4}-[a-f0-9]{8}\.(?:webm|jpg)$/.test(name)
    if(!save&&!capture)event.preventDefault()
    else if(checking)item.setSavePath(join(home,name))
  })
  const window=new BrowserWindow({
    width:1440,height:810,useContentSize:true,minWidth:800,minHeight:500,show:false,
    backgroundColor:'#070a0c',title:'共生',
    webPreferences:{contextIsolation:true,nodeIntegration:false,sandbox:true,
      webSecurity:true,devTools:checking,backgroundThrottling:!checking,offscreen}
  })
  if(offscreen){
    // A hidden native window may be capped by the OS at 1 Hz. The test
    // compositor has its own 60 Hz clock. Never show or capture a desktop.
    window.webContents.setFrameRate(60)
    console.log('Test compositor',window.webContents.getFrameRate())
  }
  window.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  window.webContents.on('will-navigate',(event,url)=>{
    if(new URL(url).origin!==origin)event.preventDefault()
  })
  window.webContents.on('will-attach-webview',event=>event.preventDefault())
  window.webContents.on('render-process-gone',(_event,reason)=>{
    if(reason.reason!=='clean-exit')failure('画面进程退出。请重新打开游戏并继续自动存档。')
  })
  window.webContents.on('before-input-event',(event,input)=>{
    if(input.type==='keyDown'&&input.key==='F11'&&!input.isAutoRepeat){
      event.preventDefault()
      window.setFullScreen(!window.isFullScreen())
    }
  })
  app.on('second-instance',()=>{
    if(checking)return
    if(window.isMinimized())window.restore()
    window.focus()
  })
  window.once('closed',()=>{
    if(checking)console.log('Window closed')
    app.quit()
  })
  app.on('will-quit',()=>{
    profile.flushStorageData()
    game.close()
    if(checking)console.log('Storage flushed')
  })
  if(!checking)window.once('ready-to-show',()=>window.show())
  await window.loadURL(origin+'/')
}
