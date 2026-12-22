import {furnishings} from './props.js'
import {writingStand} from './porch.js'

async function printActors(load){
  const [{woodcutCast},[,faces]]=await Promise.all([import('./woodcut-cast.js'),load('portrait-turns')])
  return woodcutCast(faces)
}

// Switch complete layers together. The room stays playable while the other
// renderer loads and neither physics nor a save is recreated on a switch.
export async function prepareLodge(c,load,style){
  const cache=new Map()
  async function prepare(print){
    if(!cache.has(print)){
      const [,art]=await load(print?'lodge-print':'interior')
      const actors=print?await printActors(load):await (await import('./cast.js')).cast()
      cache.set(print,{print,actors,stand:writingStand(c,art),furnishingsLayer:furnishings(c,art,print)})
    }
    return cache.get(print)
  }
  let current=await prepare(style==='woodcut'),loading=false
  async function switchStyle(){
    if(loading)return
    loading=true
    try{
      current=await prepare(!current.print)
      return current.print?'woodcut':'sculpt'
    }finally{loading=false}
  }
  return {get current(){return current},switchStyle}
}
