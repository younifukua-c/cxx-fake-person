// Each draw uses its own address. Adding a character or line never consumes
// another person's random numbers. Seeds are for game replays only.
export function draw(seed,...parts){
  let n=2166136261
  for(const c of [seed,...parts].join('/'))n=Math.imul(n^c.charCodeAt(0),16777619)
  n=Math.imul(n^(n>>>16),0x7feb352d)
  n=Math.imul(n^(n>>>15),0x846ca68b)
  return ((n^(n>>>16))>>>0)/4294967296
}
