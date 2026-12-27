export const sightDepth=1.65
export const sightRange=observer=>950*(.5+(observer.nature?.sight??50)/100)*(.65+.35*(observer.condition??1))
export const peripheralRange=observer=>255+(observer.nature?.alert??50)-50
// A cone on the floor plane, with a small circle for peripheral perception.
export function perception(observer,target,night){
  if(target===observer)return 1
  if(target.zone&&target.zone!==observer.zone||target.private)return 0
  if(!night)return 1
  const profile=observer.nature
  const field=profile?.field??50
  const range=sightRange(observer),near=peripheralRange(observer)
  const dx=target.x-observer.x,dy=(target.y-observer.y)*sightDepth
  const d=Math.hypot(dx,dy)
  const heading=observer.gaze??observer.heading
  const facing=(Math.cos(heading)*dx+Math.sin(heading)*dy)/Math.max(1,d)
  const cone=Math.max(0,Math.min(1,(facing-.36+(field-50)*.009)/.37))
  return Math.max(0,Math.min(1,(near-d)/115),cone*Math.min(1,(range-d)/260))
}
const reach={gun:1.74,help:1.04,crash:.93,steps:.75,glass:.86,bell:3.6,flush:.89,meal:1.6,call:1.25,
  cut:1.09,stir:.92,serve:.98,dishes:.93,tap:.84,clean:.64,eat:.55,rummage:.72,run:.99}
export function volume(distance,sound,hearing=50){
  // The large iron bell reaches the far bedroom even for a poor listener.
  const range=(reach[sound]||.7)*(sound==='bell'?.92+.0016*hearing:.55+.009*hearing)
  return Math.max(0,1-distance/range)**1.35
}
