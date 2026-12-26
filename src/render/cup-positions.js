import {furniture} from '../core/furniture.js'
import {diningTable,tableMug} from './dining-layout.js'
import {kitchenLayout} from '../core/kitchen-layout.js'

export const diningTableHeight=diningTable.height

// Projected contact points shared by the enamel models and the click targets.
// Navigation still uses the open floor in front of the worktop or table.
export const shelfFoot=slot=>[kitchenLayout.cup[0]+slot*20,kitchenLayout.cup[1]-slot*2]
export function tableFoot(layout=furniture){
  return tableMug(layout.dining.origin)
}
export function onShelf(x,y){
  const [left,bottom]=shelfFoot(0),[right,top]=shelfFoot(3)
  return x>=left-14&&x<=right+12&&y>=top-20&&y<=bottom+4
}
