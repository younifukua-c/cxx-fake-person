const shiftMinutes={grow:180,pump:120,raise:120,cook:90}
export function nightSchedule(s,id,wake,order,missed=false){
  const p=s.people[id],job=p.job
  const hero=id==='zhou'
  const inBed=!!s.life?.bedrooms?.sleepers?.[id]
  const plan=hero&&order?.day===s.day&&order.from===s.minute?order:null
  // The standalone rules simulation has no physical household. Its caller
  // orders the regular household routine for everyone.
  const regular=!hero||!s.life
  const awake=!inBed&&job!=='isolate'
  const food=!inBed&&p.rations&&(regular||!!plan?.food)
  const water=!inBed&&p.rations&&(regular||!!plan?.water)
  const from=Math.floor(s.minute),until=1440+wake
  const start=inBed?from:Math.max(18*60,from)+(job==='watch'&&(food||water)?15:0)
  const finish=inBed?from:job==='watch'?until:Math.min(until,start+(missed?0:shiftMinutes[job]??0))
  const mealAt=job==='watch'?start-15:Math.max(19*60,finish)
  const ready=Math.max(finish,mealAt+(food||water?15:0))
  const sleep=inBed||awake&&job!=='watch'&&(regular||plan?.sleep)
  const bedAt=inBed?from:sleep?Math.min(until,Math.max(until-480,ready)):until
  return {from,until,food,water,mealAt,start,finish,bedAt,job,minutes:until-bedAt}
}

// Night noises and testimony use the room at the event time. A worker
// who has finished pumping is no longer by the well at three in the morning.
export function roomAt(slot,minute,station){
  const at=1440+minute
  if(at>=slot.bedAt&&slot.minutes)return 'bed'
  if(at>=slot.start&&at<slot.finish)return station
  if((slot.food||slot.water)&&at>=slot.mealAt&&at<slot.mealAt+15)return 'kitchen'
  return 'hall'
}
