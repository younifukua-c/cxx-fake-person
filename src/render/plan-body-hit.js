// The plan camera can also run without WebGL. Only a rendered, close frame
// may replace the old broad character hit areas with a precise surface.
export const closeBodyScale=5
// A manual turn needs a single height sample even at normal zoom. Keep
// routine hover on the inexpensive character bounds until close range.
let read,precise
export function publishPlanPick(pick,near=true){
  read=pick
  precise=near
}

export function planBodyHit(u,v){
  if(!read||!precise)return
  const hit=read(u,v)
  return hit===undefined?undefined:hit?.person??null
}

export function planBodyHeight(u,v){
  return read?.(u,v)?.height
}
