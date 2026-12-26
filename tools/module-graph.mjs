// Use Node's module parser without evaluating game code or loading WebGL.
// Keep the VM flag local to this subprocess. Normal npm test needs no flags.
import {execFileSync} from 'node:child_process'
import {readFileSync,globSync} from 'node:fs'
import {posix} from 'node:path'
import vm from 'node:vm'

export const project=new URL('../',import.meta.url)
export function readText(path){
  return readFileSync(new URL(path,project),'utf8').replaceAll('\r\n','\n')
}

function inspect(path){
  const code=readText(path)
  const mod=new vm.SourceTextModule(code,{identifier:path})
  const imports=mod.dependencySpecifiers.filter(id=>id.startsWith('.'))
    .map(id=>posix.join(posix.dirname(path),id))
  return {path,lines:code.trimEnd().split('\n').length,bytes:Buffer.byteLength(code),imports}
}

if(import.meta.main){
  const paths=globSync(['src/**/*.js','portrait-studio/**/*.js'],{cwd:project,exclude:['**/node_modules/**']})
  process.stdout.write(JSON.stringify(paths.map(p=>p.replaceAll('\\','/')).sort().map(inspect)))
}

export function moduleGraph(){
  const json=execFileSync(process.execPath,['--experimental-vm-modules','--no-warnings',import.meta.filename],
    {encoding:'utf8',maxBuffer:8*1024*1024,windowsHide:true})
  return JSON.parse(json)
}

// Return just the first closed path so a failed test points to the imports to fix.
export function findCycle(modules){
  const edges=new Map(modules.map(m=>[m.path,m.imports]))
  const seen=new Set(),active=new Map(),stack=[]
  function visit(path){
    if(active.has(path))return [...stack.slice(active.get(path)),path]
    if(seen.has(path))return
    seen.add(path)
    active.set(path,stack.length)
    stack.push(path)
    for(const link of edges.get(path)||[]){
      const cycle=visit(link)
      if(cycle)return cycle
    }
    stack.pop()
    active.delete(path)
  }
  for(const path of edges.keys()){
    const cycle=visit(path)
    if(cycle)return cycle
  }
}
