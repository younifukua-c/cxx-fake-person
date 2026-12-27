import {dateOn} from '../src/core/estate-calendar.js'

// One repeatable household strategy for both the walked route and the
// ten-year ledger. No special production modifiers or free resources.
const shifts=[['mom','zhou'],['mom','dad'],['dad','zhou'],['mom','dad'],['mom','zhou'],[]]
export function reservePlan(s){
  const shift=(s.day-1)%shifts.length
  const {season}=s.life
  const [grow,pump]=shifts[shift]
  // Harvest in pairs in October and November. Stop irrigating in winter.
  const store=season==='autumn'&&dateOn(s.day).month>=10
  const harvest=store?['mom','dad']:season==='winter'?[]:[grow]
  const draw=store?'zhou':season==='winter'&&shift===4?null:pump
  return {
    getLogs:s.day===1||s.stock.wood<5,
    needWater:shift===0||shift===3,
    job:id=>harvest.includes(id)?'grow':id===draw?'pump':'rest'
  }
}
