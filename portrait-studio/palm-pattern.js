// A separate, reproducible appearance channel. Callers can pass a stable
// generated identity without advancing any story or anomaly stream.
export function palmSeed(identity){
 let h=2166136261
 for(const c of 'palm/'+identity)h=Math.imul(h^c.codePointAt(0),16777619)
 return h>>>0
}

export function rollPalms(previous){
 const [random]=crypto.getRandomValues(new Uint32Array(1))
 return random===previous?(random+1)>>>0:random
}
