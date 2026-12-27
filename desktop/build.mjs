// Build from the checked out sources. The destination is a fresh Windows
// distribution, never a source checkout. All caches and output live on E:.
import {createHash} from 'node:crypto'
import {createReadStream} from 'node:fs'
import {mkdir,readFile,writeFile,open,rename,readdir,copyFile} from 'node:fs/promises'
import {resolve,join,basename,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {execFileSync} from 'node:child_process'
import {homedir} from 'node:os'
import {castKeys,study} from '../portrait-studio/portraits.js'
import {renderAsset} from '../portrait-studio/game-assets.mjs'
import {checkLocales} from '../tools/check-locales.mjs'

const root=fileURLToPath(new URL('../',import.meta.url))
const version='45.2.3'
const archive='electron-v'+version+'-win32-x64.zip'
// npm electron@45.2.3, package/checksums.json
const digest='489cd061908e697394b004298bf5ffd345c935d10e8ca197ba819f019ab2dec0'
const work='E:/temp/Pineveil/Win64'
const output=resolve('E:/Pineveil/Builds','Pineveil-'+new Date().toISOString().replace(/\D/g,'').slice(0,17))

export async function checksum(path){
  const hash=createHash('sha256')
  for await(const part of createReadStream(path))hash.update(part)
  return hash.digest('hex')
}
async function runtime(){
  if(process.env.PINEVEIL_RUNTIME)return resolve(process.env.PINEVEIL_RUNTIME)
  const base=join(homedir(),'AppData/Local/electron/Cache')
  for(const dir of await readdir(base,{withFileTypes:true}).catch(()=>[])){
    if(dir.isDirectory()&&(await readdir(join(base,dir.name))).includes(archive))return join(base,dir.name,archive)
  }
  throw Error('Set PINEVEIL_RUNTIME to the official '+archive)
}

async function sources(){
  const paths=new Map()
  function include(url,file){paths.set(url,resolve(root,file))}
  for(const folder of ['public','src']){
    for(const name of (await readdir(join(root,folder),{recursive:true})).sort()){
      const relative=name.replaceAll('\\','/')
      // Cabin and the first-night prototype are separate applications.
      if(/^cabin(?:[-.]|$)/.test(basename(relative)))continue
      if(folder==='public'){
        if(!/^(?:index\.html|transfer\.html|[\w-]+\.(?:svg|css)|fonts\/[\w-]+\.css|art\/[\w./-]+\.(?:json|webp|png|jpg|glb)|sound\/[\w-]+\.mp3)$/.test(relative))continue
        if(['game.css','reception.css'].includes(relative))continue
        include('/'+relative,'public/'+relative)
      }else if(/^(?:(?:(?:core|ui|render)\/)?[\w-]+\.js|stories\/[\w-]+\.json)$/.test(relative)){
        if(['main.js','field.js'].includes(relative))continue
        include('/src/'+relative,'src/'+relative)
      }
    }
  }
  for(const name of ['three.module.js','three.core.js'])include('/three/'+name,'node_modules/three/build/'+name)
  for(const name of ['loaders/GLTFLoader.js','utils/BufferGeometryUtils.js'])include('/three/'+name,'node_modules/three/examples/jsm/'+name)
  include('/desktop-entry.js','desktop/entry.js')
  // Only include transitive dependencies of the in-game rig. No studio
  // documents, preview vaults, source DNA files, recordings or personal data.
  const modules=new Set(['game-cast.js','phone-grip.js'])
  for(const name of modules){
    include('/studio/'+name,'portrait-studio/'+name)
    const script=await readFile(paths.get('/studio/'+name),'utf8')
    for(const [,dep] of script.matchAll(/(?:from\s*|import\(\s*|import\s+)['"]\.\/([\w-]+\.js)['"]/g)){
      if(dep!=='preview.js')modules.add(dep)
    }
  }
  const maps=['wrist.json','head.webp','Body_Basecolor.png','Body_Normal.png','Body_SRMF.png']
  for(const actor of castKeys){
    const hair=study(actor).parts.hair
    maps.push(hair+'.strand')
  }
  for(const name of maps){
    const path='/cache/'+name
    include(path,renderAsset(path))
  }
  return paths
}

async function pack(folder){
  const issues=checkLocales()
  if(issues.length)throw Error(issues.join('\n'))
  const files=await sources()
  const manifest='/src/stories/locales.json'
  if(!files.has(manifest))throw Error('Missing runtime entry '+manifest)
  const {languages}=JSON.parse(await readFile(files.get(manifest),'utf8'))
  const localeFiles=languages.flatMap(({id,sections=[]})=>
    ['locale',...sections].map(name=>'/src/stories/'+name+'-'+id+'.json'))
  for(const entry of ['/index.html','/transfer.html','/src/vigil.js','/src/render/mesh-buffer.js',
    '/src/ui/save-exchange.js','/src/ui/save-transfer.js','/src/languages.js',...localeFiles]){
    if(!files.has(entry))throw Error('Missing runtime entry '+entry)
  }
  const index={}
  const file=await open(join(folder,'manor.pak'),'wx')
  let size=0
  try{
    for(const [path,location] of files){
      let data=await readFile(location)
      if(!data.length||data.subarray(0,42).toString().startsWith('version https://git-lfs.github.com/'))throw Error('Missing asset '+path)
      if(path.startsWith('/three/'))data=Buffer.from(data.toString().replaceAll("from 'three'","from '/three/three.module.js'"))
      if(path==='/index.html')data=Buffer.from(data.toString().replace('</body>','<script type="module" src="/desktop-entry.js"></script></body>'))
      await file.writeFile(data)
      index[path]=[size,data.length]
      size+=data.length
    }
  }finally{await file.close()}
  await writeFile(join(folder,'manifest.json'),JSON.stringify(index))
  console.log(files.size+' files, '+size+' bytes')
}

async function build(){
  if(process.platform!=='win32'||process.arch!=='x64')throw Error('Build on Windows x64')
  const zip=await runtime()
  if(await checksum(zip)!==digest)throw Error('Unexpected Electron x64 checksum')
  await mkdir(work,{recursive:true})
  await mkdir(dirname(output),{recursive:true})
  await mkdir(output)
  execFileSync('tar.exe',['-xf',zip,'-C',output,'--exclude','resources/default_app.asar'],{
    windowsHide:true,env:{...process.env,TEMP:work,TMP:work,TMPDIR:work}
  })
  const app=join(output,'resources/app')
  await mkdir(app,{recursive:true})
  await rename(join(output,'electron.exe'),join(output,'Pineveil.exe'))
  const meta=JSON.parse(await readFile(join(root,'package.json'),'utf8'))
  await writeFile(join(app,'package.json'),JSON.stringify({name:'pineveil-manor',productName:'Pineveil Manor',version:meta.version,main:'main.mjs'}))
  for(const name of ['main.mjs','content.mjs','camera-card.mjs']){
    await copyFile(join(root,name==='camera-card.mjs'?name:'desktop/'+name),join(app,name))
  }
  await copyFile(join(root,'node_modules/three/LICENSE'),join(output,'LICENSE-three.txt'))
  await pack(app)
  const sums={}
  for(const item of await readdir(app))sums[item]=await checksum(join(app,item))
  await writeFile(join(output,'checksums.json'),JSON.stringify(sums,null,2))
  console.log(output)
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1]))await build()
