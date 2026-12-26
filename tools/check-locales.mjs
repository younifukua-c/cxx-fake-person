import {readFileSync,readdirSync} from 'node:fs'

const stories=new URL('../src/stories/',import.meta.url)
const read=file=>readFileSync(new URL(file,stories),'utf8')
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)
const text=value=>typeof value==='string'&&value.trim().length>0
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const fields=value=>[...value.matchAll(/\{([^{}]*)\}/g)].map(m=>m[1]).sort()
const tags=value=>value.match(/<\/?[a-z][^>]*>/gi)??[]

function canonical(id){
  if(!text(id))return false
  try{return Intl.getCanonicalLocales(id)[0]===id}catch{return false}
}

// Parse valid JSON first, then look at the original tokens. JSON.parse alone
// discards an earlier definition, including when one key uses Unicode escapes.
function parse(source,file,faults){
  const result=JSON.parse(source)
  const stack=[]
  for(const [token] of source.matchAll(/"(?:\\.|[^"\\])*"(?:\s*:)?|[{}]/g)){
    if(token==='{')stack.push(new Set())
    else if(token==='}')stack.pop()
    else if(token.endsWith(':')){
      const key=JSON.parse(token.slice(0,-1)),keys=stack.at(-1)
      if(keys.has(key))faults.push(file+' 重复键 '+key)
      keys.add(key)
    }
  }
  return result
}

function sectionNames(sections=[]){
  if(!Array.isArray(sections)||new Set(sections).size!==sections.length)return
  if(sections.some(key=>!text(key)||key==='locale'||!/^[a-z][a-z0-9-]*$/.test(key)))return
  return [...sections].sort()
}

function checkRegistry(registry,faults){
  if(!Array.isArray(registry?.languages)||!registry.languages.length){
    faults.push('locales.json 缺少语言清单')
    return
  }
  const names=new Set()
  const base=registry.languages.find(lang=>lang?.id===registry.default)
  if(!base)faults.push('locales.json 默认语言未注册')
  const required=sectionNames(base?.sections)
  for(const entry of registry.languages){
    if(!record(entry)){faults.push('locales.json 语言条目无效');continue}
    const {id,name,aliases=[],sections=[],direction='ltr',wordmark}=entry
    if(!canonical(id)||!text(name)||/[<>]/.test(name))faults.push(id+' 地区代码或显示名无效')
    if(!['ltr','rtl'].includes(direction))faults.push(id+' 排版方向无效')
    if(wordmark!==undefined&&wordmark!=='symbol')faults.push(id+' 标题样式无效')
    const registered=sectionNames(sections)
    if(!registered||required&&!equal(registered,required))faults.push(id+' 分包清单不一致或无效')
    if(!Array.isArray(aliases)){faults.push(id+' 别名表无效');continue}
    for(const key of [id,...aliases]){
      const code=String(key).toLowerCase()
      if(!text(key)||!/^[a-z][a-z0-9-]*$/.test(code)||names.has(code))faults.push(id+' 重复或无效的语言代码 '+key)
      names.add(code)
    }
  }
}

function validateStrings(table,file,faults){
  if(!record(table)){faults.push(file+' 缺少文本表');return}
  for(const [key,value] of Object.entries(table)){
    if(!text(key)||!text(value)||key==='__proto__'){faults.push(file+' 空白或无效文本 '+key);continue}
    if(/[{}]/.test(value.replace(/\{\w+\}/g,'')))faults.push(file+' 占位符格式无效 '+key)
  }
}

function compare(reference,other,file,faults){
  if(!record(other)||!record(reference))return
  for(const [key,source] of Object.entries(reference)){
    if(!Object.hasOwn(other,key)){faults.push(file+' 缺译 '+key);continue}
    const translated=other[key]
    if(!text(translated)||!text(source))continue
    if(!equal(fields(source),fields(translated)))faults.push(file+' 占位符不一致 '+key)
    if(!equal(tags(source),tags(translated)))faults.push(file+' 标签不一致 '+key)
  }
  for(const key of Object.keys(other))if(!Object.hasOwn(reference,key))faults.push(file+' 未登记的键 '+key)
}

function dialogueKeys(profile){
  const lines={}
  for(const [topic,line] of Object.entries(profile.dialogue)){
    if(line.prompt)lines['prompt.'+topic]=line.prompt
    if(line.text)lines['base.'+topic]=line.text
    if(line.repeat?.text)lines['base.'+topic+'.repeat']=line.repeat.text
  }
  for(const [hook,entries] of Object.entries(profile.deviations??{})){
    for(const [topic,line] of Object.entries(entries)){
      const key=hook+'.'+topic
      lines[key]=line.text
      const repeat=line.repeat??profile.dialogue[topic]?.repeat
      if(repeat?.text)lines[key+'.repeat']=repeat.text
    }
  }
  return lines
}

export function checkLocales(readFile=read,files=readdirSync(stories)){
  const faults=[]
  function load(file){
    try{return parse(readFile(file),file,faults)}
    catch(error){faults.push(file+' '+error.message);return {}}
  }
  const registry=load('locales.json')
  checkRegistry(registry,faults)
  if(faults.length)return faults
  const people=new Map()
  for(const id of new Set(Object.values(load('night.json').cast??{}).flat())){
    const profile=load(id+'.json')
    if(profile?.dialogue)people.set(id,dialogueKeys(profile))
    else faults.push(id+' 缺少角色对白')
  }
  const expected=new Set(),reference=new Map()
  const primary=registry.languages.find(entry=>entry.id===registry.default)
  for(const entry of [primary,...registry.languages.filter(item=>item!==primary)]){
    const keys=new Set()
    for(const section of ['locale',...entry.sections??[]]){
      const file=section+'-'+entry.id+'.json'
      expected.add(file)
      const pack=load(file)
      const table=section==='locale'?pack?.messages:pack
      validateStrings(table,file,faults)
      for(const key of Object.keys(table??{})){
        if(keys.has(key))faults.push(file+' 跨分包重复键 '+key)
        keys.add(key)
      }
      if(entry===primary)reference.set(section,table)
      else compare(reference.get(section),table,file,faults)
      if(section!=='locale'||!record(pack))continue
      for(const name of Object.keys(pack)){
        if(!['messages','people','assets'].includes(name))faults.push(file+' 未知的语言包字段 '+name)
      }
      if(!record(pack.assets??{}))faults.push(file+' 画面映射无效')
      for(const asset of Object.values(pack.assets??{})){
        if(!text(asset)||!/^[\w-]+$/.test(asset))faults.push(file+' 画面资源编号无效 '+asset)
      }
      if(entry===primary&&pack.people===undefined)continue
      if(!record(pack.people)){faults.push(file+' 缺少角色对白');continue}
      for(const id of Object.keys(pack.people))if(!people.has(id))faults.push(file+' 未登记的角色 '+id)
      for(const [id,lines] of people){
        validateStrings(pack.people[id],file+' '+id,faults)
        compare(lines,pack.people[id],file+' '+id,faults)
      }
    }
  }
  for(const file of files){
    if((file.startsWith('locale-')||/^[\w-]+-[a-z]{2,3}-[A-Z]{2}\.json$/.test(file))&&!expected.has(file)){
      faults.push(file+' 未在语言清单登记')
    }
  }
  return faults
}

if(import.meta.main){
  const faults=checkLocales()
  if(faults.length){console.error(faults.join('\n'));process.exitCode=1}
  else console.log('语言清单、分包、正文与人物对白校验通过')
}
