import {furnishings,carriedObjects} from './props.js'
import {writingStand} from './porch.js'
import {preloadLivestock} from './estate-stock.js'

export function preloadEstate(){
  preloadLivestock()
  return import('./estate-surfaces.js').then(m=>m.prepareScans())
}

async function modeledRoom(){
  const shell=new Image()
  shell.src='/art/interior-shell.png'
  const [{interiorPass}]=await Promise.all([
    import('./interior-pass.js'),shell.decode()
  ])
  return {shell,models:interiorPass()}
}

async function printActors(load){
  const [{woodcutCast},[,faces]]=await Promise.all([import('./woodcut-cast.js'),load('portrait-turns')])
  return woodcutCast(faces)
}

// Switch complete layers together. The room stays playable while the other
// renderer loads and neither physics nor a save is recreated on a switch.
export async function prepareLodge(c,load,style,campaign){
  const cache=new Map()
  async function prepare(print){
    if(!cache.has(print)){
      const [actors,estate]=await Promise.all([
        print?printActors(load):import('./cast.js').then(mod=>mod.cast()),
        campaign&&!print?Promise.all([import('./interior-pass.js'),import('./estate-view.js'),preloadEstate()]):null
      ])
      if(campaign&&actors.world&&!print){
        const [{carriedPass},{estateView}]=estate
        let room,carry
        const furnishingsLayer={objects:carriedObjects(c,false,()=>carry??=carriedPass())}
        cache.set(print,{print,actors,furnishingsLayer,world:()=>room??=estateView(c,actors)})
        return cache.get(print)
      }
      const [[,art],{shell,models}]=await Promise.all([
        load(print?'lodge-print':'interior'),
        print?{}:modeledRoom()
      ])
      const furnishingsLayer=furnishings(c,models?shell:art,print,models)
      cache.set(print,{print,actors,models,stand:writingStand(c,art),furnishingsLayer})
    }
    return cache.get(print)
  }
  let current=await prepare(style==='woodcut'),loading=false
  async function switchStyle(people){
    if(loading)return
    loading=true
    try{
      const next=await prepare(!current.print)
      if(next.world)await next.world().prepare(people)
      else await next.actors.prepareCells?.(people)
      current=next
      return current.print?'woodcut':'sculpt'
    }finally{loading=false}
  }
  return {get current(){return current},switchStyle}
}
