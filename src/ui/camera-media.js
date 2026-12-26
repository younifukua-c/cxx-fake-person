import {gameAudioTrack} from '../ambience.js'

// The card has its own lifetime. Browsing captures is read-only with respect
// to the game, including a visit, its clues, inventory and random channels.
export const mediaPath=id=>'/camera/'+id
async function request(path='',body,method=body?'POST':'GET'){
  const response=await fetch('/camera'+path,{method,headers:{'X-Pineveil':'camera'},body})
  if(!response.ok)throw Error('Camera card unavailable')
  return response.json()
}
export const captures=()=>request()
export const removeCapture=id=>request('/'+id,null,'DELETE')

async function writer(meta,ext){
  const {id}=await request('',JSON.stringify({...meta,ext}))
  let parts=0
  return {
    append:chunk=>request('/'+id+'/'+parts++,chunk),
    finish:duration=>request('/'+id+'/finish',JSON.stringify({duration,parts}))
  }
}
export function snapshot(canvas,meta){
  // toBlob snapshots the specified frame synchronously before encoding.
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Empty photo')),'image/jpeg',.97))
    .then(async blob=>{
      const card=await writer(meta,'jpg')
      await card.append(blob)
      return card.finish(0)
    })
}

export const canFilm=()=>!!(window.MediaRecorder&&HTMLCanvasElement.prototype.captureStream&&MediaRecorder.isTypeSupported('video/webm'))

export function film(canvas,meta,complete,failed){
  const stream=canvas.captureStream(30)
  let audio,recorder,closed=false
  const release=()=>{
    for(const track of stream.getTracks())track.stop()
    audio?.detach();audio=null
  }
  try{
    audio=gameAudioTrack()
    if(audio)stream.addTrack(audio.track)
    recorder=new MediaRecorder(stream,{mimeType:'video/webm',videoBitsPerSecond:9000000,audioBitsPerSecond:128000})
  }catch(e){release();throw e}

  let started=performance.now(),duration=0
  const running=()=>recorder.state==='recording'
  const elapsed=()=>Math.round(duration+(running()?performance.now()-started:0))
  function stop(){
    if(recorder.state==='inactive')return
    duration=elapsed()
    recorder.stop()
  }
  function pause(value){
    if(value&&running()){
      duration=elapsed()
      recorder.pause()
    }else if(!value&&recorder.state==='paused'){
      started=performance.now()
      recorder.resume()
    }
  }
  function fail(){
    if(closed)return
    closed=true
    stop();release();failed()
  }
  // Drain ordered chunks to disk during recording. Do not retain the complete
  // movie in RAM or serialize any media into the game's automatic save.
  let pending,header=null,startedFile=false
  recorder.onerror=fail
  recorder.ondataavailable=({data})=>{
    if(closed||!data.size)return
    // A WebM time slice can end inside the four-byte EBML signature.
    // Join only the initial fragments, keeping card validation intact.
    if(!startedFile){
      if(header)data=new Blob([header,data],{type:'video/webm'})
      if(data.size<4){header=data;return}
      header=null
      startedFile=true
    }
    pending=pending.then(async card=>{
      if(!closed)await card.append(data)
      return card
    }).catch(fail)
  }
  recorder.onstop=async()=>{
    if(closed)return
    release()
    try{
      const card=await pending
      if(!closed)complete(await card.finish(duration))
    }catch{fail()}
  }
  try{recorder.start(1000)}catch(e){release();throw e}
  pending=writer(meta,'webm').catch(fail)
  return {stop,pause,elapsed,running}
}
