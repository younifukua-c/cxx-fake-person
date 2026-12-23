import {access} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import {hairs} from './hairstyles.js'

// The game exposes render inputs only. No vault, editor APIs, source DNA
// or directory listing is needed to play the three built-in studies.
const studio=fileURLToPath(new URL('.',import.meta.url))
const maps=fileURLToPath(new URL('../Unreal/Saved/SkinStudies/ranger/MH_GuWeidong/Maps/',import.meta.url))
const cache='E:/temp/Pineveil/Studio'
const shared=['wrist.json','head.webp','Body_Basecolor.png','Body_Normal.png','Body_SRMF.png']

export function renderAsset(path){
 const file=path.slice('/cache/'.length)
 if(!path.startsWith('/cache/'))return
 if(shared.includes(file))return join(file.endsWith('.png')?maps:cache,file)
 if(/^Hair_\w+\.strand$/.test(file)&&Object.hasOwn(hairs,file.slice(0,-7)))return join(cache,file)
}

export function gameFile(path){
 if(/^\/studio\/[\w-]+\.js$/.test(path))return join(studio,path.slice(8))
 return renderAsset(path)
}

export async function available(style){
 if(!Object.hasOwn(hairs,style))return false
 const files=style.startsWith('Hair_')?[...shared,style+'.strand']:shared
 try{
   await Promise.all(files.map(file=>access(renderAsset('/cache/'+file))))
   return true
 }catch{return false}
}
