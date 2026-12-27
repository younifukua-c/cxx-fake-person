// One repeatable household strategy for both the walked route and the
// ten-year ledger. No special production modifiers or free resources.
const shifts=[['mom','zhou'],['mom','dad'],['dad','zhou'],['mom','dad'],['mom','zhou'],[]]
export function reservePlan(s){
  const shift=(s.day-1)%shifts.length
  const [grow,pump]=shifts[shift]
  return {
    getLogs:s.day===1||s.stock.wood<5,
    needWater:shift===0||shift===3,
    job:id=>id===grow?'grow':id===pump?'pump':'rest'
  }
}
