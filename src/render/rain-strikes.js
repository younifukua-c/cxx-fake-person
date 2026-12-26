import * as T from '/three/three.module.js'
import {rainGrid,surface} from './rain-columns.js'

const {cell,cols,rows}=rainGrid
export const rainHeight=830
const duration=4
// A wet blade relaxes more slowly. Each hit starts at the residual bend of
// this particular blade, even with rain turned off between two showers.
const rise=.064
export function bendAt(start,peak,age){
  if(age>=duration||age<0)return 0
  const t=Math.min(1,age/rise)
  return (start+(peak-start)*t*t*(3-2*t))*Math.exp(-Math.max(0,age-rise)*2.35)
}

// One texel per sparse rain column. Unwrapped xyz prevents a wrapped
// camera tile from replaying a distant strike on the new patch of grass.
export const rainResponse=`
  uniform sampler2D recentRain;
  uniform sampler2D rainLoad;
  uniform float leafWater;
  uniform float leafPressure;
  uniform float recentShower;
  float rainKick(vec3 site){
    if(wet<=.01 && recentShower<=0.)return 0.;
    vec2 grid=vec2(${cols}.,${rows}.);
    vec2 key=mod(floor(site.xz/${cell}.),grid);
    vec2 pixel=(key+.5)/grid;
    vec4 strike=texture2D(recentRain,pixel);
    float age=windTime-strike.w;
    if(strike.w<0.||age<0.||age>=${duration.toFixed(1)})return 0.;
    vec3 d=site-strike.xyz;
    float contact=1.-smoothstep(4.,169.,dot(d.xz,d.xz)+.32*d.y*d.y);
    if(contact<=0.)return 0.;
    vec2 bend=texture2D(rainLoad,pixel).rg;
    float force=mix(bend.x,bend.y,smoothstep(0.,${rise},age));
    return contact*force*exp(-max(0.,age-${rise})*2.35);
  }
`

// Record the leading edge of visible drops only, after coat and umbrella
// intersections. A covered branch gets no impulses from the hidden floor.
export function rainStrikes(columns){
  const data=new Float32Array(cols*rows*4)
  const texture=new T.DataTexture(data,cols,rows,T.RGBAFormat,T.FloatType)
  texture.name='Recent rain contacts'
  texture.needsUpdate=true
  const load=new Float32Array(cols*rows*2)
  const pressure=new T.DataTexture(load,cols,rows,T.RGFormat,T.FloatType)
  pressure.name='Blade flexion at last contact'
  pressure.needsUpdate=true
  const seed=columns.rays.array,target=columns.landings.array
  let previous,lastHit=-Infinity
  const recent={value:0}
  function update(t,n,intensity=1){
    recent.value=Number(t>=lastHit&&t-lastHit<duration)
    if(!n){previous=t;return}
    if(previous===t)return
    const reset=previous===undefined||t<previous||t-previous>=duration
    if(reset){
      lastHit=-Infinity
      recent.value=0
      data.fill(-1)
    }
    const dt=reset?1/60:Math.min(t-previous,duration)
    previous=t
    let dirty=reset
    for(let i=0;i<n;i++){
      const kind=target[2*i+1]
      if(kind!==surface.leaf&&kind!==surface.soil&&kind!==surface.mud)continue
      const y=target[2*i],k=4*i,speed=seed[k+3]
      const phase=t*speed+seed[k+2]+y/rainHeight
      const age=(phase-Math.floor(phase))/speed
      if(age>=dt)continue
      const x=seed[k]-y*columns.slope,z=seed[k+1]
      const col=(Math.floor(x/cell)%cols+cols)%cols,row=(Math.floor(z/cell)%rows+rows)%rows
      const key=4*(col+row*cols)
      const j=key/2
      const same=data[key+3]>=0&&Math.abs(data[key]-x)<9&&Math.abs(data[key+1]-y)<11&&Math.abs(data[key+2]-z)<9
      const held=same?bendAt(load[j],load[j+1],t-age-data[key+3]):0
      const hit=intensity*(.17+.83*intensity)
      load[j]=held
      load[j+1]=held+hit*(1.18-held)*.78
      data[key]=x
      data[key+1]=y
      data[key+2]=z
      data[key+3]=t-age
      lastHit=t
      dirty=true
    }
    if(dirty){
      recent.value=Number(t-lastHit<duration)
      texture.needsUpdate=pressure.needsUpdate=true
    }
  }
  return {texture,pressure,recent,update}
}
