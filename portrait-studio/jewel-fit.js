import {groups,slots} from './ornaments.js'

// Each side is stored independently. Symmetric editing is only a UI choice.
const fields={
 size:['整体大小','小','大'],aspect:['宽长比例','细长','宽扁'],depth:['厚度','薄','厚'],
 twist:['旋转角度','逆时针','顺时针'],lean:['侧转角度','向内','向外'],
 drop:['垂坠长度','短','长'],spread:['镜片宽度','窄','宽'],tall:['镜片高度','浅','深'],
 curve:['方圆程度','棱角','圆润'],lift:['外角上挑','下垂','上扬'],gauge:['镜框粗细','细','粗'],
 bridge:['鼻梁架宽','窄','宽'],level:['佩戴高度','低','高']
}
const dropStyles=new Set('teardrop orbit chain cross chime compass lantern leaf comet lotus'.split(' '))
const spherical=new Set(['bead','pearl','pin'])
export function fitFields(kind,id){
 if(id==='none')return []
 const keys=kind==='specs'?['spread','tall','curve','lift','gauge','bridge','level']:['size','aspect','depth']
 if(kind!=='specs'&&!spherical.has(id))keys.push('twist','lean')
 if(kind==='ear'&&dropStyles.has(id))keys.push('drop')
 return keys.map(key=>[key,...fields[key]])
}
const form=Object.entries(groups).flatMap(([kind])=>slots(kind,'both').map(slot=>[slot,fitFields(kind,'teardrop').map(([k])=>k)]))
export function shapeValues(raw){
 const normalized={}
 if(raw!==undefined&&(!raw||typeof raw!=='object'||Array.isArray(raw)))throw Error('配饰参数格式无效')
 for(const [slot,keys] of form){
   normalized[slot]={}
   for(const k of keys){
     const x=raw===undefined?0:raw[slot]?.[k]
     if(!Number.isInteger(x)||x< -100||x>100)throw Error('配饰参数无效 · '+fields[k][0])
     normalized[slot][k]=x
   }
 }
 return normalized
}

export function tailor(node,kind,id,side,edits,baseAngle){
 const width=1+edits.aspect*.0037,scale=1+edits.size*(kind==='cuff'?.0024:.0044)
 node.scale.set(side*scale*width,scale/Math.sqrt(width),scale*(1+.005*edits.depth))
 const symmetric=spherical.has(id)
 node.rotation.set(0,side*(baseAngle+(symmetric?0:edits.lean*.006)),symmetric?0:-side*edits.twist*.0085,'YXZ')
}
