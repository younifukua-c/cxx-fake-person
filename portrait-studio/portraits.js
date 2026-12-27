import {initial,validate} from './schema.js'
import {ensemble} from './clothes.js'
import {allRegions} from './anatomy.js'
import {patrolFeatures} from './features.js'

// A studio study is an independent document. No cast, encounter or trait
// object travels into the studio, and choosing a study never advances a seed.
const presets={
 dad:{
   name:'周建山',role:'父亲',story:'退休巡山员，和家人商定过回家敲门的暗号。',
   parts:{...ensemble('hearth'),hair:'Hair_S_BrushCut',beard:'ranger',specs:'boston',metal:'night',skin:'field'},
   spectacles:{tall:-49,curve:-23,gauge:-39,level:-69,spread:-64},
   values:{...allRegions(100),years:64,wear:36,width:9,head:-57,chinWidth:33,jaw:25,jawY:-12,lowerThird:11,
     chinPad:16,cheek:31,cheekDrop:29,masseter:18,hollow:16,jowl:22,temple:-16,glabella:24,
     brow:13,browDepth:18,browPinch:-19,browHair:3,browSize:-13,browArc:-19,eyeOpen:12,tilt:-12,outerHook:-9,hood:24,tearTrough:21,
     lidFold:26,bags:-14,shadow:-57,bridge:19,hump:20,noseLength:16,wing:14,lip:-21,corners:-32,mentalCrease:23,
     irisSize:14,iris:-23,pupil:17,glint:13,
     grey:18,salt:46,strand:5,beardGrey:32,beard:-13,beardLength:-24,beardJaw:-18,beardChin:-17,
     volume:-8,sweep:5,fringe:-5,shine:-24,crown:-17,fly:22,templeHair:27,
     fold:32,foreheadLines:63,crow:41,frown:52,spots:25,moisture:-96,age:15,
     neck:14,neckY:-89,body:20,torso:32,shoulders:30,slope:-11,shoulderY:18,trapezius:26,clavicleY:19,
     arm:-6,elbowZ:-18,wristZ:22,back:22,waist:27,belly:20,hands:11,handAge:16}
 },
 mom:{
   name:'沈兰',role:'母亲',story:'开过小饭馆，平时做饭，记得家里的每一只旧碗。',
   parts:{...ensemble('plum'),gender:'female',hair:'Hair_S_LowPonytail',beard:'clean',skin:'natural'},
   values:{...allRegions(-100),years:58,wear:12,head:-75,length:-42,width:36,lowerThird:-47,chin:-31,
     jaw:7,cheekY:10,cheekDrop:16,cheek:4,malarPad:41,hollow:-30,mid:17,chinPad:4,jowl:24,
     brow:20,browPinch:27,browDepth:-11,browArc:18,browSize:-26,browTail:-22,glabella:-24,tilt:5,outerHook:2,
     eyeOpen:15,eyeSpan:11,eyeHeight:-8,lidTop:8,lidFold:10,lowerRoll:12,hood:11,tearTrough:-16,
     irisSize:16,iris:-32,pupil:12,glint:11,white:-16,shadow:-32,chinWidth:-6,
     noseLength:-23,nose:-22,bridge:-18,wing:-14,tipWidth:-10,lip:-12,lipTone:17,mouth:-12,corners:18,smileArc:12,cornerHook:4,lipArc:-4,cornerReach:3,
     grey:-9,volume:16,curl:25,fly:14,salt:9,strand:9,hue:12,shine:-33,blush:17,tone:36,freckle:-47,
     fold:8,marionette:-31,crow:42,foreheadLines:36,normal:-12,moisture:-99,browHair:-21,age:31,beardGrey:-28,
     neck:12,neckY:-96,body:14,torso:44,legs:-14,arm:-15,shoulders:37,slope:-12,shoulderY:42,trapezius:41,clavicleY:30,
     elbowZ:-28,wristZ:32,waist:32,belly:9,stance:-27,foot:-21,hands:-16}
 },
 gu:{
   name:'顾卫东',role:'访客',story:'从山洪中绕路赶来，手机摔坏，惦记独自在家的女儿。',
   parts:{...ensemble('ranger'),hair:'Hair_M_SideSweptFringe',beard:'patrol',skin:'dew'},
   values:{...patrolFeatures,years:42,wear:31,head:-73,width:-11,hollow:33,cheek:28,cheekY:11,cheekBias:7,
     brow:-17,browDepth:21,glabella:16,browPinch:-12,browHair:-22,browSize:-24,depth:12,tearTrough:17,shadow:10,
     eyeOpen:-18,outerReach:23,lidTop:-10,irisSize:17,iris:-31,pupil:23,noseLength:8,bridge:11,nose:9,wing:14,
     corners:-5,smileArc:13,cornerHook:11,smirk:14,lip:-10,jaw:3,chinWidth:8,chinOut:15,
     grey:1,salt:9,curl:65,volume:7,fringe:-32,density:-18,shine:26,fly:66,ends:33,nape:-23,sweep:-21,beardLip:-18,beardChin:-19,beardSide:17,
     fold:8,freckle:14,normal:7,moisture:28,spec:-21,rough:14,neckY:-84,body:13,torso:27,shoulders:67,slope:-7,
     shoulderY:13,trapezius:18,deltoid:21,armWidth:26,forearm:9,elbowZ:-23,wristZ:26,waist:-28,arm:4,legs:12}
 }
}
export const castKeys=Object.keys(presets)
export function study(key){
 const {parts,values,name,story}=presets[key]
 const doc=initial(key)
 Object.assign(doc.fitting.specs,presets[key].spectacles)
 return validate({...doc,name,parts:{...doc.parts,...parts},values:{...doc.values,...values},story:{ops:[{insert:story+'\n'}]}})
}
export const castTitles=Object.fromEntries(castKeys.map(k=>[k,presets[k].role]))
export function fork(source){
 const next=validate(source)
 const suffix=' · 副本'
 next.name=next.name.replace(/ · 副本$/u,'').slice(0,42-suffix.length).replace(/[\uD800-\uDBFF]$/u,'')+suffix
 return next
}
