import * as T from '/three/three.module.js'
import {faceRing,crownToChin} from './miniature-profile.js'
import {mesh,topology,joint,seam,form} from './sculpt.js'
import {groom,napeDepth} from './inspection-hair.js'

// Columns in the authored 1774 x 887 front/profile plates. The two
// projections are registered to the mesh once, never to camera heading.
const fits={
  gu:{mid:478,span:2.91,ear:1261,temple:1535,rows:[61,169,319,373,515,595,677,728]},
  dad:{mid:478,span:2.94,ear:1248,temple:1542,rows:[55,126,324,376,516,612,698,750]},
  mom:{mid:467,span:3.04,ear:1300,temple:1578,rows:[57,163,333,391,533,616,704,745]}
}
const stops=[0,.29,.485,.55,.715,.813,.931,1.01]
const {lerp,smoothstep}=T.MathUtils
const bell=x=>Math.exp(-x*x)
function rowAt(rows,y){
  const i=Math.max(1,stops.findIndex(v=>v>=y))
  return lerp(rows[i-1],rows[i],(y-stops[i-1])/(stops[i]-stops[i-1]))
}

// The inner rims sit ahead of the lids, the temples taper towards the ears.
function glasses(root){
  const alloy=new T.MeshStandardMaterial({color:0x6c4a30,metalness:.52,roughness:.3})
  const rubber=new T.MeshStandardMaterial({color:0x241a19,roughness:.6})
  const glass=new T.MeshPhongMaterial({color:0xc6d9db,transparent:true,opacity:.052,depthWrite:false,specular:0xffffff,shininess:76})
  for(const s of [-1,1]){
    const rim=joint(root,s*37,80,92)
    rim.rotation.y=s*.18
    const lens=new T.Shape(),path=[]
    for(let i=0;i<=48;i++){
      const a=2*Math.PI*i/48
      const x=30*Math.cos(a)*(1+.08*Math.sin(a)),y=22*Math.sin(a)
      path.push(new T.Vector3(x,y,0))
      if(i)lens.lineTo(x,y);else lens.moveTo(x,y)
    }
    path.pop()
    mesh(rim,new T.TubeGeometry(new T.CatmullRomCurve3(path,true),72,1.1,8,true),alloy)
    mesh(rim,new T.ShapeGeometry(lens),glass)
    seam(root,alloy,1.6,[[s*66,85,87],[s*78,86,80],[s*84,85,40],[s*85,82,3]])
    seam(root,rubber,2,[[s*85,82,5],[s*85,80,-12],[s*82,60,-24]])
  }
  seam(root,alloy,1.55,[[-9,87,97],[-6,89,100],[0,90,101],[6,89,100],[9,87,97]])
}

function skin(map){
  const mat=new T.MeshStandardMaterial({map,roughness:.72,metalness:0})
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec4 sides; varying vec4 vSide;\n'+shader.vertexShader
      .replace('#include <uv_vertex>','#include <uv_vertex>\nvSide=sides;')
    shader.fragmentShader='varying vec4 vSide;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        vec4 front=texture2D(map,vMapUv);
        vec4 lateral=texture2D(map,vSide.xy);
        vec3 pigment=mix(front.rgb,lateral.rgb,vSide.z);
        diffuseColor.rgb*=pigment*vSide.w;
      `)
  }
  return mat
}

// Continue the portrait's skin below the jaw. The throat belongs to the
// spine, so taking off a jacket never leaves the head detached.
function neck(spine,map,mid,id){
  const skin=new T.MeshStandardMaterial({map,vertexColors:true,roughness:.85})
  const shape=form(spine,skin,[[288,68,51,6],[305,65,64,8],[324,58,68,8],
    [339,55,68,7],[353,51,65,6],[365,49,60,5],[375,48,57,5],
    [402,44,49,0],[429,42,46,-6],[451,47,49,-8],[479,51,53,-8],[488,50,46,-7]],.014,64)
  const pos=shape.geometry.attributes.position,uv=[],tint=[]
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i)
    const row=lerp(878,id==='dad'?756:744,smoothstep(y,325,459))
    const tendon=bell((Math.abs(x)-24-(y-401)*.23)/9)
    pos.setZ(i,pos.getZ(i)+tendon*3.5*smoothstep(pos.getZ(i),0,24))
    const shadow=.5+.37*(1-smoothstep(y,376,434))+.16*bell((y-345)/25)
    tint.push(shadow,shadow*.92,shadow*.88)
    uv.push((mid+x*2.38)/1774,1-row/887)
  }
  shape.geometry.setAttribute('color',new T.Float32BufferAttribute(tint,3))
  shape.geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  shape.geometry.computeVertexNormals()
  return shape
}

export async function inspectionHead(parent,id){
  const map=await new T.TextureLoader().loadAsync('/art/inspect-'+id+'.webp')
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  const {mid,span,rows,ear,temple}=fits[id]
  const throat=neck(parent.parent,map,mid,id)
  const head=joint(parent,0,1,11)
  head.scale.setScalar(.861)
  const points=[],uv=[],sides=[],indices=[],lids=[],speech=[],brows=[]
  const n=240,m=205
  for(let j=0;j<=m;j++){
    const f=j/m*crownToChin
    const row=rowAt(rows,f)
    const ring=faceRing(id,f)
    for(let k=0;k<n;k++){
      const radial=2*Math.PI*(k/n-.5)
      const angle=radial-.39*Math.sin(radial),a=Math.abs(angle)
      const {x,y,z,width}=ring(angle)
      const u=Math.abs(x),front=Math.max(0,Math.cos(a))
      const crease=bell((f-.582)/.06)*bell((u-35)/26)
      const jaw=bell((f-.832)/.085)*bell(u/40)
      const muscle=bell((f-.51)/.083)*bell((u-35)/25)
      const taper=1-(id==='dad'?.045:.075)*smoothstep(f,.7,.91)
      // Support the hairline behind the ears when the head turns or bows.
      points.push(x*width*taper,y,z+5-napeDepth(f,a))
      const mx=mid+span*x*(1-.018*jaw+.017*muscle)
      uv.push(mx/1774,1-row/887)
      const weight=smoothstep(a,.89,1.33)
      const scalp=1-smoothstep(f,.22,.41)
      const flank=ear+(temple-ear)*(z+5)/85
      const back=smoothstep(a,1.92,2.82)
      // Only sample the hair behind the ear. The temples never repeat the iris.
      const sideX=lerp(Math.min(temple-57,flank),ear-151+Math.abs(x)*.53+9*Math.sin(y*.03),back)
      const sideY=lerp(row,Math.min(row*.85,428)+10*Math.sin(x*.05),back)
      sides.push(Math.max(ear-211,sideX)/1774,1-Math.max(68,sideY)/887,weight,
        1-.10*scalp-.34*smoothstep(f,.95,1.01)-.23*smoothstep(f,.87,1)*smoothstep(a,.94,1.5)-.035*crease)
      const lid=front>0?Math.max(0,1-((u-33.5)/16.8)**2)**.68:0
      const dy=(f-.55)*249
      lids.push(0,Math.max(-8,Math.min(11,dy+1.2))*lid*bell(dy/11),.64*lid*bell(dy/10))
      const lower=smoothstep(f,.806,.845)*front
      speech.push(0,-lower*(2+4*jaw),-.8*lower)
      brows.push(0,front*muscle*bell((f-.48)/.038)*3.1,0)
      if(j){
        const here=j*n+k,next=j*n+(k+1)%n
        indices.push(here,next,here-n,next,next-n,here-n)
      }
    }
  }
  const geo=topology(points,indices)
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setAttribute('sides',new T.Float32BufferAttribute(sides,4))
  geo.morphTargetsRelative=true
  geo.morphAttributes.position=[lids,speech,brows].map(values=>new T.Float32BufferAttribute(values,3))
  const surface=mesh(head,geo,skin(map))
  surface.userData.part='face'
  if(id==='dad')glasses(head)
  groom(head,id)
  function animate(t,talking){
    const cycle=(t+.33*Math.sin(.82*t))%5.1
    const [blink,answer,attention]=[bell((cycle-1.82)/.082)+.74*bell((cycle-4.18)/.061),talking,.14+.1*Math.sin(1.8*t)+talking*.45]
    surface.morphTargetInfluences.splice(0,3,blink,answer,attention)
  }
  return {animate,map,mid,throat}
}
