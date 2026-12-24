import {furniture} from '../core/furniture.js'

// Projected contact points shared by the enamel models and the click targets.
// Navigation still uses the open floor in front of the worktop or table.
export const shelfFoot=slot=>[731+slot*20,181-slot*2]
export function tableFoot(layout=furniture){
  const [x,y]=layout.dining.origin
  return [x-21,y-75]
}
export function onShelf(x,y){
  const [left,bottom]=shelfFoot(0),[right,top]=shelfFoot(3)
  return x>=left-14&&x<=right+12&&y>=top-20&&y<=bottom+4
}
