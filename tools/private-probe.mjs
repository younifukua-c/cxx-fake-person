// For the coordinator only, after private status access and idle state are
// confirmed. The transport comes from the existing private test station.
// No autonomous retry, discovery, project bundle, screen or GPU work.
import {once} from 'node:events'
import {runExclusiveRemote} from './test-slot.mjs'

export function probeStation({testPC,runJob},expectedHost,dir){
  let peer
  return runExclusiveRemote({
    expectedHost,
    preflight(){
      peer=testPC()
      if(peer.offlineFallback!==false)throw Error('必须先禁用回退')
      return peer
    },
    async submit({id}){
      const command="const host=require('node:os').hostname().toLowerCase();"+
        "console.log(JSON.stringify({host,id:'"+id+"',state:'finished',exit:0,value:6*7}))"
      const process=runJob(peer,command)
      let output=''
      const closed=once(process,'close')
      process.stdout.setEncoding('utf8')
      process.stdout.on('data',chunk=>{
        if(output.length<=1024)output+=chunk
        if(output.length>1024)process.kill()
      })
      let timer
      const expired=new Promise((_,reject)=>{
        timer=setTimeout(()=>{
          reject(Error('远端回执超时，保留任务槽'))
          process.kill()
        },15000)
      })
      try{
        const [status]=await Promise.race([closed,expired])
        if(status!==0||output.length>1024)throw Error('远端未确认完成')
        const result=JSON.parse(output)
        if(result.value!==42||result.exit!==0)throw Error('回执校验失败')
        return result
      }finally{clearTimeout(timer)}
    }
  },dir)
}
