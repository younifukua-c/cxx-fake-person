import {initial,validate} from './schema.js'
import {ensemble} from './clothes.js'
import {lashLooks} from './features.js'

// Library starting points only. Each number is an ordinary editable channel.
const profiles={
 yun:{
   name:'许云舟',role:'圆脸 · 短发',
   shot:{camera:'likeness',light:'twilight'},
   parts:{...ensemble('hearth'),lining:'twill',hair:'Hair_S_SideSweptFringe',beard:'clean',pigment:'base',skin:'natural',texture:'velvet'},
   values:{
     frameStudy:-87,orbitStudy:-97,cheekStudy:-94,noseStudy:-92,lipStudy:-98,mandibleStudy:-99,earStudy:-81,
     years:31,wear:-27,head:9,width:23,length:-13,adiposity:70,cheekFat:-22,subchin:-29,jowl:7,malarPad:-18,
     chinPad:-37,cheekApron:48,cheekRise:-16,chinApron:38,jawThroat:50,neckFlare:43,jawCurve:51,jaw:-39,
     masseter:-14,mandibleWidthLeft:-11,mandibleWidthRight:-9,chinWidth:-9,
     cheek:-34,cheekDrop:18,mid:19,canineFossa:-30,padDepthLeft:19,padDepthRight:16,
     chin:-10,chinOut:-37,lowerThird:-6,hollow:31,neckY:-28,neck:-10,larynx:-72,body:-12,shoulders:-12,chest:-4,armWidth:3,slope:29,
     clavicleY:-5,clavicleRidge:-19,scapula:-16,shoulderFront:-13,shoulderRear:-9,axillaWidth:15,axillaY:7,
     outerEyeY:4,innerEye:-5,upperPeakX:-8,lowerPeakX:7,
     browHair:-55,browShade:-34,browSize:32,browPinch:76,browTail:-67,browArc:-46,browDepth:-13,glabella:-4,browGap:8,
     lidFold:-52,innerCushion:19,eyeOpen:21,lidTop:19,irisSize:30,iris:-72,pupil:22,white:-54,glint:62,
     ...lashLooks['短直'],bags:14,shadow:-49,medialVeil:36,depth:-5,upperPad:36,tilt:-6,
     bridge:-10,rootDepth:-16,rootSpan:17,tipRound:22,wing:-11,nose:-31,noseTilt:-4,alarBase:-14,alarRoll:-19,nostril:-7,alarCrease:-33,
     lip:1,upper:-11,lipTone:56,lower:-6,lipSeal:78,bow:-21,flank:43,lowerCenter:-14,
     corners:3,lipArc:-68,mouth:-6,lipSupport:40,mentalCrease:-14,chinSlope:11,cornerDimple:-28,lipSlope:5,
     fold:-47,marionette:-62,foreheadLines:-25,frown:-24,freckle:-41,normal:9,spec:-16,
     grey:-86,strand:-65,shine:-73,salt:-38,volume:-11,density:50,side:5,sideburn:-30,fringe:18,crown:-27,templeHair:-18,
     moisture:-100,blush:27,sunburn:7,tone:-7,warm:4,soft:18,skinGrain:-44,cheekGlow:5,noseGlow:-11
   }
 },
 leon:{
   name:'莱昂',role:'深眶 · 榛色眼',
   shot:{camera:'browPortrait',light:'softbox'},
   parts:{...ensemble('hearth'),lining:'plaid',hair:'Hair_S_SlickBack',beard:'shadow',pigment:'rose',iris:'olive',skin:'natural',texture:'velvet'},
   values:{
     frameStudy:82,orbitStudy:96,cheekStudy:91,noseStudy:95,lipStudy:96,mandibleStudy:97,earStudy:76,
     years:34,wear:-13,head:3,adiposity:-8,shoulders:13,slope:18,neck:23,neckY:-38,chest:14,body:4,
     clavicleY:8,clavicleRidge:28,scapula:15,shoulderFront:7,shoulderRear:9,axillaWidth:-9,axillaY:2,
     outerEyeY:-3,innerEye:7,upperPeakX:8,lowerPeakX:-10,
     jaw:12,chinWidth:17,chinSlope:8,chinOut:12,cheekY:8,malarFront:11,malarEdge:8,
     browDepth:23,browHair:14,browSize:69,browPinch:48,browArc:10,glabella:17,browTail:-8,ridgeTail:19,socketRoof:24,browGap:-29,
     eyeOpen:39,eyeSpan:4,eyeHeight:-8,irisSize:19,iris:-53,irisGold:81,limbus:-41,glint:53,pupil:9,white:18,redEye:15,
     ...lashLooks['细密平直'],lidFold:43,creaseHeight:16,upperPad:3,lowerRoll:13,tearTrough:-19,shadow:-15,
     bridge:13,bridgeWidth:13,bridgeSlope:29,nose:-22,noseLength:-16,tipDrop:-16,tipWidth:11,tipRound:44,alarBase:3,lip:21,lower:13,lipSupport:15,
     mouth:14,corners:12,lipTone:6,fold:-31,frown:48,marionette:-35,foreheadLines:53,
     rough:1,spec:-14,soft:14,pore:16,normal:8,freckle:-31,tone:5,sunburn:4,blush:-8,cheekGlow:12,
     grey:-13,strand:6,volume:-34,crown:-41,sweep:9,shine:-34,beard:-46,beardLength:-64,moisture:-100,
     skinGrain:-52,browShade:-38,noseGlow:-13
   }
 }
}
export const profileKeys=Object.keys(profiles)
export const profileShots=Object.fromEntries(profileKeys.map(k=>[k,profiles[k].shot]))
export function referenceStudy(key){
 const source=profiles[key],data=initial(key)
 if(!profileKeys.includes(key))throw Error('未知的造型习作')
 return validate({...data,name:source.name,parts:{...data.parts,...source.parts},values:{...data.values,...source.values}})
}
export const profileTitles=Object.fromEntries(profileKeys.map(k=>[k,profiles[k].role]))
