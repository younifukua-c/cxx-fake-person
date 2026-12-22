// Shared by the local server, JSON import and the editor. Only complete
// text documents are portable. Never store editor HTML, embeds or edits.
export const maxFileBytes=32*1024*1024
export const sizeMessage='角色文件超过 32 MB，请分成较小的档案'
const allowed={
 bold:[true],italic:[true],underline:[true],strike:[true],
 header:[1,2,3,4,5,6],blockquote:[true],list:['bullet','ordered']
}
export const storyFormats=Object.keys(allowed)

export function validateStory(story){
 if(story==null)return
 if(!Array.isArray(story.ops))throw Error('背景故事格式无效')
 const ops=story.ops.map(op=>{
   if(typeof op?.insert!=='string'||Object.keys(op).some(k=>k!=='insert'&&k!=='attributes'))
     throw Error('背景故事仅支持文字与排版')
   const {insert,attributes}=op
   if(attributes===undefined)return {insert}
   if(!attributes||typeof attributes!=='object'||Array.isArray(attributes))
     throw Error('背景故事排版无效')
   for(const [key,value] of Object.entries(attributes)){
     if(!Object.hasOwn(allowed,key)||!allowed[key].includes(value))throw Error('不支持的故事格式 · '+key)
   }
   return {insert,attributes:{...attributes}}
 })
 if(!ops.some(op=>op.insert.trim()))return
 if(!ops.at(-1).insert.endsWith('\n'))ops.push({insert:'\n'})
 return {ops}
}

export function storyExcerpt(story){
 let text=''
 for(const {insert} of story?.ops??[]){
   text+=insert.slice(0,120)
   if(text.length>=120)break
 }
 return text.replace(/\s+/gu,' ').trim()
}
