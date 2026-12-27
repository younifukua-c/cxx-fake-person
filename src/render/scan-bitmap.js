// ImageBitmap's final resize and flip can still run synchronously on the
// calling thread. One disposable worker owns each large decode, so a new
// focus can abandon even the resize without waiting for a stale channel.
export async function scanBitmap(blob,options,signal){
  signal.throwIfAborted()
  if(typeof Worker==='undefined')return createImageBitmap(blob,options)
  let worker,abort,unavailable=false
  try{
    worker=new Worker(new URL('./scan-worker.js',import.meta.url))
    return await new Promise((resolve,reject)=>{
      abort=()=>reject(signal.reason)
      signal.addEventListener('abort',abort,{once:true})
      worker.onmessage=({data})=>data.image?resolve(data.image):reject(Error(data.error))
      worker.onerror=event=>{
        event.preventDefault()
        unavailable=true
        reject(Error(event.message||'Scan worker unavailable'))
      }
      worker.onmessageerror=()=>{unavailable=true;reject(Error('Scan transfer failed'))}
      worker.postMessage({blob,options})
    })
  }catch(error){
    signal.throwIfAborted()
    // Embedders may disallow Worker scripts or transferable bitmaps.
    if(!worker||unavailable||error.name==='DataCloneError')return createImageBitmap(blob,options)
    throw error
  }finally{
    if(abort)signal.removeEventListener('abort',abort)
    worker?.terminate()
  }
}
