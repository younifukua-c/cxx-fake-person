// Fixed local-space measurements. None of the face construction depends
// on the camera, the current heading, or the person's role in the story.
const models={
  zhou:{width:.975,jaw:-4.6,chin:1.2,nose:.98,alar:11.6,brow:2.9,cheek:2.6,lip:1.05},
  dad:{width:1.038,jaw:3.2,chin:1.1,nose:1.08,alar:14,brow:3.15,cheek:3.6,lip:.7},
  mom:{width:.96,jaw:-3.8,chin:-2,nose:.83,alar:12.3,brow:1.6,cheek:3.9,lip:.87},
  gu:{width:1.025,jaw:1.7,chin:2.4,nose:1.055,alar:13.6,brow:3.9,cheek:2.1,lip:.83}
}

// Height down the skull, half-width, front and back surfaces, nasal relief.
// The bridge, alae, philtrum, lower lip and tip of the chin sit at distinct
// depths. Smooth contours keep a continuous rim light during a turn.
const profile=[
  [0,.1,0,-.2,0],[.008,23,22,-29,0],[.031,43,42,-53,0],
  [.078,65,65,-80,0],[.15,84,82,-101,0],[.23,93,89,-110,0],
  [.32,95,89,-110,0],[.42,89,86,-105,0],[.483,83,85,-100,1],
  [.535,80,81,-95,5],[.57,79,80,-92,9],[.626,79,81,-87,16],
  [.674,77,81,-82,23],[.695,76,81,-78,24],[.71,76,81,-74,21],
  [.734,75,82,-67,7],[.75,74,82,-61,3],[.782,72,83,-48,1],
  [.82,69,82,-34,0],[.852,67,80,-24,0],[.88,63,77,-14,0],
  [.915,55,78,1,0],[.958,40,78,20,0],[.99,24,72,37,0],
  [1.005,12,65,47,0],[1.01,.1,56,55.8,0]
]
export const crownToChin=profile.at(-1)[0]
const bell=d=>Math.exp(-d*d)
function section(f){
  const i=Math.max(1,profile.findIndex(r=>r[0]>=f))
  const a=profile[Math.max(0,i-2)],b=profile[i-1],c=profile[i],d=profile[Math.min(profile.length-1,i+1)]
  const span=c[0]-b[0],t=(f-b[0])/span
  return [1,2,3,4].map(k=>{
    const m=span*(c[k]-a[k])/(c[0]-a[0]),n=span*(d[k]-b[k])/(d[0]-b[0])
    return b[k]+(c[k]-b[k])*t*t*(3-2*t)+t*(1-t)*(m*(1-t)-n*t)
  })
}

export function faceRing(id,f){
  const shape=models[id]
  const [rx,front,back,bridge]=section(f)
  const jaw=shape.jaw*bell((f-.861)/.097)
  return angle=>{
    const a=Math.cos(angle),face=Math.max(0,a)
    const earAxis=(Math.abs(angle)-1.61-.20*(f-.64))/.167
    const earRadius=earAxis**2+((f-.635)/.10)**2
    const helix=18*Math.exp(-earRadius)-6*bell((earRadius-.14)/.22)
    const x=(rx+jaw+helix)*Math.sin(angle),u=Math.abs(x)
    const relief=(center,w,y,h)=>bell((u-center)/w)*bell((f-y)/h)
    const nose=bridge*shape.nose*bell(x/shape.alar)
      +7*relief(shape.alar,6.7,.708,.023)-2.7*relief(9,4,.726,.011)
    const cheeks=shape.cheek*relief(42,25,.626,.075)-2.6*relief(53,19,.76,.062)
    const eyes=shape.brow*relief(31,25,.493,.035)-4.4*relief(34,24,.545,.033)
      +2.7*relief(34,15,.553,.019)+1.4*relief(34,19,.53,.011)
    const philtrum=1.9*relief(5,4,.769,.033)
    const lips=shape.lip*(3.7*relief(5,19,.797,.016)+4.5*relief(0,22,.834,.020)-.7*relief(0,22,.814,.009))
    const chin=shape.chin*relief(0,28,.933,.063)-1.6*relief(0,22,.875,.017)
    const plane=face*bell((f-.642)/.31)
    const arc=a+(1-a)*plane*.56
    const z=back+(front-back)*(.5+.5*arc)+face*(nose+cheeks+eyes+philtrum+lips+chin)
    const rest=plane*(1.4*relief(31,16,.806,.059)+1.8*relief(49,18,.55,.047))
    const y=220-249*f-rest
    return {x,y,z,width:shape.width}
  }
}
