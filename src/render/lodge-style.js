import {furnishings} from './props.js'
import {writingStand} from './porch.js'

async function modeledRoom(){
  const shell=new Image()
  shell.src='/art/interior-shell.png'
  const [{interiorPass}]=await Promise.all([import('./interior-pass.js'),shell.decode()])
  return {shell,models:interiorPass()}
}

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
      const [[,art],actors,{shell,models}]=await Promise.all([
        load(print?'lodge-print':'interior'),
        print?printActors(load):import('./cast.js').then(mod=>mod.cast()),
        print?{}:modeledRoom()
      ])
      const furnishingsLayer=furnishings(c,models?shell:art,print,models)
      cache.set(print,{print,actors,models,stand:writingStand(c,art),furnishingsLayer})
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
