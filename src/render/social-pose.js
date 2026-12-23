// A shared gesture clock keeps the close and overhead poses in phase.
export function socialPose(p){
  if(!p.beat||p.signal||p.phonePose||p.gesture||p.walking)return null
  const {kind,start,force=1}=p.beat
  const recoil=kind==='startled'
  const u=(p.elapsed-start)/(recoil?.92:1.45)
  if(!(u>=0&&u<1))return null
  const rise=recoil?.16:.41
  const amount=force*Math.sin(Math.PI*.5*(u<rise?u/rise:(1-u)/(1-rise)))**2
  const shake=Math.sin(u*4*Math.PI)
  const pose={nod:0,yaw:0,lean:0,arm:0,reach:0,close:0,both:false}
  switch(kind){
    case 'refuse':pose.yaw=.27*shake; break
    case 'startled':pose.lean=-.16;pose.nod=-.1;pose.arm=.55;pose.both=true;break
    case 'clap':pose.arm=1.14;pose.reach=.42;pose.close=.44+.09*shake;pose.both=true;break
    case 'knock':pose.arm=.95+.28*shake;pose.reach=.42;break
    case 'shadow':pose.arm=1.25;pose.reach=.72;pose.yaw=.1;break
    case 'wave':pose.arm=1.39;pose.reach=.51+.09*shake;break
    case 'feint':pose.lean=.2;pose.reach=.7;pose.arm=.39;break
    case 'boo':pose.lean=.19;pose.nod=-.1;pose.arm=.8;pose.both=true;break
    case 'bow':pose.lean=.24;pose.nod=.21;break
    case 'stop':pose.arm=1.08;pose.reach=.38;pose.lean=-.05;break
    case 'point':pose.yaw=.32;pose.reach=.84;pose.arm=.42;break
    case 'look':pose.yaw=-.52;pose.nod=-.04;break
    case 'reassure':pose.lean=.06;pose.both=true;pose.arm=.62;pose.reach=.27+.055*shake;break
    case 'checkIn':pose.lean=.12;pose.yaw=.13;pose.nod=.08;break
    case 'cheer':pose.nod=.12*shake;pose.arm=1.13+.15*shake;pose.reach=.18;break
    case 'listen':pose.yaw=.32;pose.lean=.07;break
    case 'thanks':pose.lean=.16;pose.nod=.12;break
    default:pose.nod=.24
  }
  for(const k of ['nod','yaw','lean','arm','reach','close'])pose[k]*=amount
  return pose
}
