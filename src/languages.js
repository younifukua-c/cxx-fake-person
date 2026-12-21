// Dialog packs are keyed by locale, speaker, then stable line ID. UI language
// and dubbing are independent. A missing recording keeps the local Mandarin take.
const packs=new Map()
let subtitles='zh-CN',dubbing='zh-CN'
export function registerPack(locale,speaker,lines){
  packs.set(locale+'/'+speaker,new Map(Object.entries(lines)))
}
export function language(text,voice=text){
  subtitles=text
  dubbing=voice
}
export function localize(speaker,id,original){
  const get=locale=>packs.get(locale+'/'+speaker)?.get(id)
  return {subtitle:get(subtitles)?.subtitle||original,audio:get(dubbing)?.audio||id}
}
