import {furniture} from '../core/furniture.js'
import {diningTable,tableMug} from './dining-layout.js'
import {shelfFoot} from '../core/cup-sources.js'

export const diningTableHeight=diningTable.height

// Projected contact points shared by the enamel models and the click targets.
// Navigation still uses the open floor in front of the worktop or table.
export {shelfFoot}
export function tableFoot(layout=furniture){
  return tableMug(layout.dining.origin)
}
export function onShelf(x,y){
  const [left,bottom]=shelfFoot(0),[right,top]=shelfFoot(3)
  return x>=left-14&&x<=right+12&&y>=top-20&&y<=bottom+4
}
