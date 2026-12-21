// A cone on the floor plane, with a small circle for peripheral perception.
export function perception(observer,target,night){
  if(target===observer||!night)return 1
  const dx=target.x-observer.x,dy=(target.y-observer.y)*1.65
  const d=Math.hypot(dx,dy)
  const facing=(Math.cos(observer.heading)*dx+Math.sin(observer.heading)*dy)/Math.max(1,d)
  const cone=Math.max(0,Math.min(1,(facing-.36)/.37))
  return Math.max(0,Math.min(1,(255-d)/115,1),cone*Math.min(1,(950-d)/260))
}
export function volume(distance,sound){
  const range={gun:1.74,help:1.04,crash:.93,steps:.75,glass:.86}[sound]||.7
  return Math.max(0,1-distance/range)**1.35
}
