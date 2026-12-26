// Head morphs, UV charts and landscape scans are packed into the same
// base64 byte format. Avoid building a temporary JS array of every byte.
export function meshBuffer(text,Type){
  if(Uint8Array.fromBase64)return new Type(Uint8Array.fromBase64(text).buffer)
  const raw=atob(text)
  const bytes=new Uint8Array(raw.length)
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
  return new Type(bytes.buffer)
}
