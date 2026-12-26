import {countryHeight,depth,survey} from './country-space.js'
import {riverX,trailHeight,valleyOffset} from './valley-space.js'

const {sin,cos,abs,exp}=Math
const vertical=Math.sqrt(1-depth**2)
function smoothstep(value,min,max){
  const t=Math.max(0,Math.min(1,(value-min)/(max-min)))
  return t*t*(3-2*t)
}
const left=1800,right=4950,far=-1080,near=665
export const valley=y=>3390+sin(.0051*y)*194-71*cos(.012*y)
export const peak=(v,w)=>exp(-((v/w)**2))

// Two folded ridges, separated by a gully that opens onto the trail at
// the river. Everything uses the same continuous height function, including
// roots and outcrops. The bank and the path share their original grade.
function ridgeHeight(x,y){
  const apron=smoothstep(613-y,0,297)*smoothstep(y,far,-610)
  const edge=smoothstep(Math.min(x-left,right-x),0,337)
  const range=smoothstep(615-y,30,955)
  const ridge=peak(x-2380-95*sin(y*.009),530)+peak(x-4270+175*sin(y*.006),655)
  const gully=peak(x-valley(y),166)
  const shelves=31*cos(x*.009+y*.025)+26*sin(x*.017-y*.023)
  const scree=.25*(11*cos(x*.045+y*.021)+7*sin(x*.029-y*.057)+5*sin(x*.092+y*.081))
  return -5.5+.865*edge*apron*Math.max(0,range*(316+194*ridge-174*gully)+
    (1-.69*gully)*(42+34*sin(.0041*x-.008*y)+shelves*.33+scree))
}


const first=1650,end=riverX(1710)
// The field and stream trail share the southern bank. Sink the underlying
// hillside only north of the trail so its old crest cannot cover the barn.
const northField=(x,y)=>smoothstep(trailHeight(x)-y,135,286)*(1-smoothstep(x,5310,5640))
function trailSurface(x,y){
  const side=y-trailHeight(x)
  const e=smoothstep(abs(side),90,544)*smoothstep(Math.min(x-first,end-x),0,357)
  const lift=side<0?101+62*sin(x*.004)+50*cos(x*.007):21
  const h=-2.7-5*smoothstep(x,end-65,end)+e*(lift+26*sin(.013*x+y*.022)+22*sin(.008*x-y*.034)+9*sin(x*.066+y*.043))
  return -8+smoothstep(y,-670,-180)*(1-smoothstep(y,2030,2390))*(8+h-(10+h)*northField(x,y))
}

// Three.PlaneGeometry joins the lower-left to the upper-right corner.
// Preserve that diagonal under the orthographic projection. Constrain steep
// faces before meshing, so two heights never project onto one walking point.
function heightField(fn,west,east,north,south,cols,rows){
  const dx=(east-west)/cols,dy=(south-north)/rows,stride=cols+1
  const heights=new Float32Array(stride*(rows+1))
  const grade=dy*.68
  for(let i=0;i<=cols;i++){
    const x=west+i*dx
    for(let j=0,k=i;j<=rows;j++,k+=stride){
      const h=fn(x,north+j*dy)
      heights[k]=j?Math.min(h,heights[k-stride]+grade):h
    }
    for(let k=i+stride*(rows-1);k>=i;k-=stride)heights[k]=Math.min(heights[k],heights[k+stride]+grade)
  }
  function sample(x,y,projected=false){
    const u=Math.min(cols,Math.max(0,(x-west)/dx)),i=Math.min(cols-1,Math.floor(u))
    // Grid coordinates round to either side of a vertex. Collapse the
    // vanishing triangle instead of dividing by its near-zero height.
    const f=u-i<1e-8?0:i+1-u<1e-8?1:u-i
    const at=j=>heights[i+j*stride]*(1-f)+heights[i+j*stride+1]*f
    let j
    if(projected){
      let lo=0,hi=rows
      while(hi-lo>1){
        const mid=(lo+hi)>>1
        if(north+mid*dy-at(mid)*vertical>y)hi=mid
        else lo=mid
      }
      j=lo
    }else j=Math.max(0,Math.min(rows-1,Math.floor((y-north)/dy)))
    const k=i+j*stride,h0=at(j),h1=at(j+1)
    const hd=heights[k+1]*f+heights[k+stride]*(1-f)
    const z=north+j*dy,d=z+dy*(1-f),v=projected?vertical:0
    const lerp=(a,b,p,q)=>p+(q-p)*Math.min(1,Math.max(0,(y-a+v*p)/(b-a-v*(q-p))))
    return f<1&&(f===0||y<d-v*hd)?lerp(z,d,h0,hd):lerp(d,z+dy,hd,h1)
  }
  return {west,east,north,south,cols,rows,sample}
}

export const ridgeGrid=heightField(ridgeHeight,left,right,far,near,128,147)
export const trailGrid=heightField(trailSurface,first,end,-670,2390,420,133)
export const elevation=ridgeGrid.sample
export const altitude=trailGrid.sample

export function groundRise(x,y){
  if(x>=riverX(left)&&x<=riverX(right)&&y<near&&y>far)
    return Math.max(0,elevation(x-valleyOffset,y,true))
  if(x>first&&x<end&&y>trailGrid.north&&y<trailGrid.south)
    return Math.max(0,altitude(x,y,true))
  return 0
}

export function walkingHeight(x,y){
  if(x<survey.west||x>survey.east||y<survey.north||y>survey.south)
    return countryHeight(x,y/depth)
  if(x>riverX(3010)&&x<riverX(3190)&&y>727&&y<984)return 4
  return groundRise(x,y)
}

// Corrections in physical Z matter for tool contact even when both points
// project onto exactly the same part of the screen.
export function groundDepth({x,y}){
  return (y+vertical*walkingHeight(x,y))/depth
}
