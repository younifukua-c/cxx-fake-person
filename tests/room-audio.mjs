// The porch and full visit allow only the local non-verbal effects.
// In particular, a new recording is not approved by putting it in /sound/.
export function unexpectedRecording(request){
  const {pathname,origin}=new URL(request.url())
  if(/\/voice\//i.test(pathname))return true
  if(!/\.(mp3|wav|ogg|m4a|flac|opus)$/i.test(pathname))return false
  return origin!==new URL(request.frame().url()).origin||
    !/^\/sound\/(heel|toe|chop|stir|china|gate|tap|flush|polish)\.mp3$/.test(pathname)
}

// Listen to the game's own output bus in an isolated page. Never access a
// microphone or the user's system audio. Decode normally and log actual starts.
export function monitorRoom(record){
  window.played=[]
  const names=new WeakMap()
  const data=Response.prototype.arrayBuffer
  Response.prototype.arrayBuffer=async function(){
    const bytes=await data.call(this)
    if(this.url.includes('/sound/'))names.set(bytes,this.url.split('/').pop().split('.')[0])
    return bytes
  }
  const decode=BaseAudioContext.prototype.decodeAudioData
  BaseAudioContext.prototype.decodeAudioData=async function(bytes,...args){
    const buffer=await decode.call(this,bytes,...args)
    if(names.has(bytes))names.set(buffer,names.get(bytes))
    return buffer
  }
  const start=AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start=function(...args){
    const ret=start.apply(this,args)
    const name=names.get(this.buffer)
    if(!name)return ret
    const entry={name,time:this.context.currentTime}
    window.played.push(entry)
    this.addEventListener('ended',()=>{entry.end=this.context.currentTime})
    return ret
  }
  if(!record)return
  const connect=AudioNode.prototype.connect
  AudioNode.prototype.connect=function(destination,...args){
    const ret=connect.call(this,destination,...args)
    if(destination!==this.context.destination||window.finishMix)return ret
    const mix=this.context.createMediaStreamDestination()
    connect.call(this,mix)
    const recorder=new MediaRecorder(mix.stream),chunks=[]
    recorder.ondataavailable=e=>chunks.push(e.data)
    recorder.start()
    window.finishMix=()=>new Promise(resolve=>{
      recorder.onstop=()=>{
        const reader=new FileReader()
        reader.onload=()=>resolve(reader.result.split(',')[1])
        reader.readAsDataURL(new Blob(chunks,{type:recorder.mimeType}))
      }
      recorder.stop()
    })
    return ret
  }
}
