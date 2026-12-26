import {moduleGraph,readText} from './module-graph.mjs'

const format=m=>m.path+'  '+m.lines+' 行  '+(m.bytes/1024).toFixed(1)+' KiB'

function largest(){
  const modules=moduleGraph().sort((a,b)=>b.bytes-a.bytes)
  return ['运行模块 '+modules.length+' 个，超过 300 行 '+modules.filter(m=>m.lines>300).length+
    ' 个，超过 16 KiB '+modules.filter(m=>m.bytes>16384).length+' 个',...modules.slice(0,10).map(format)]
}

function preview(list,limit){
  return list.length>limit?[...list.slice(0,limit),'另有 '+(list.length-limit)+' 项，请细化关键词']:list
}

function lookup(key){
  const hits=readText('docs/MODULES.md').split('\n').filter(line=>line.startsWith('| ')&&line.toLowerCase().includes(key.toLowerCase()))
  return preview(hits,5)
}

function describe(path){
  const modules=moduleGraph()
  const item=modules.find(m=>m.path===path)
  if(!item)return lookup(path)
  const callers=modules.filter(m=>m.imports.includes(path)).map(m=>m.path)
  const symbols=[]
  readText(path).split('\n').forEach((line,i)=>{
    const match=line.match(/^ {0,2}(?:export )?(?:async )?(?:(?:function\*?|class) (\w+)|const (\w+)\s*=\s*(?:async )?(?:\([^)]*\)|\w+)\s*=>)/)
    if(match)symbols.push((i+1)+' '+(match[1]||match[2]))
  })
  return [format(item),'直接导入（'+item.imports.length+'） '+preview(item.imports,16).join(' '),
    '被导入（'+callers.length+'） '+preview(callers,12).join(' '),'函数与类定位',...preview(symbols,36)]
}

const query=process.argv.slice(2).join(' ').trim().replaceAll('\\','/').replace(/^\.\//,'')
const rows=!query||query==='--largest'?largest():query.endsWith('.js')?describe(query):lookup(query)
if(!rows.length){
  console.error('索引中没有匹配项，请换用模块路径或更短的主题词。')
  process.exitCode=1
}else console.log(rows.join('\n'))
