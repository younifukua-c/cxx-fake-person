import {dimensions,mirrorImpression} from '../core/self-knowledge.js'
import {inPersonOpinion,neighborOpinion} from '../core/self-opinion.js'
import {bathroomEntry} from '../core/estate-layout.js'
import {handsBusy} from '../core/drinking.js'
import {messageLine,msg} from '../languages.js'
import {btn} from './controls.js'
import {toast} from './paper.js'

const text=key=>msg('self.'+key)
const prompts=prefix=>dimensions.map(k=>btn(prefix+k,text('axis.'+k))).join('')
const prompt=k=>text('question.'+k)
const answer=(k,level)=>text('answer.'+k+'.'+level)
const blocked=life=>life.plan.indoor||life.plan.indoorQueue?.length

export function visitMirror(s,w,move,hooks){
  const hero=w.player.person
  if(blocked(s.life)||handsBusy(hero)||hero.active)return toast(msg('book.busy'))
  if(!hooks.stowCamera())return toast(msg('cup.recording'))
  move(bathroomEntry.mirror,()=>{
    if(blocked(s.life)||hero.private||hero.zone!=='hall')return toast(msg('book.busy'))
    w.player.face({x:1347,y:339})
    w.player.perform('look',2.25,()=>{
      const result=mirrorImpression(s,hero)
      if(!result)return toast(msg('book.busy'))
      hooks.save()
      hooks.note(text('mirror'),text('mirror.'+result.band))
    })
  })
}

export function askOpinion(s,hero,target,key,hooks,reply){
  if(key==='assess')return hooks.note(msg('book.assess'),text('choose'),prompts('life-assess-'+target.id+'-'))
  const [,id,axis]=key.split('-')
  if(target.id!==id)return toast(msg('book.left'))
  const level=inPersonOpinion(s,hero,target,axis)
  if(!level)return toast(msg('book.left'))
  reply(target,messageLine('self.question.'+axis),messageLine('self.answer.'+axis+'.'+level))
}

export function phoneOpinion(s,hero,id,key,hooks){
  if(s.life.calls?.[id]?.status!=='received')return toast(msg('book.busy'))
  if(!key)return hooks.note(msg('book.assess'),text('choose'),prompts('life-town-assess-'+id+'-'))
  const level=neighborOpinion(s,hero,id,key)
  if(!level)return toast(msg('book.busy'))
  hooks.save()
  hooks.note(prompt(key),answer(key,level),btn('life-town-book',msg('town.back')))
}
