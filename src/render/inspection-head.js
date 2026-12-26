import {complexion,unwrap,visitorSkin} from './inspection-skin.js'
import {visitorGroom} from './inspection-stubble.js'
import {bindNeck,throatRelief} from './inspection-neck.js'
import * as T from '/three/three.module.js'
import {faceMesh,eyes} from './inspection-mesh.js'
import {mesh,topology,joint,seam,form} from './sculpt.js'
import {groom} from './inspection-hair.js'
import {focusExpression} from './inspection-person-expression.js'

// Columns in the authored 1774 x 887 front/profile plates. The two
// projections are registered to the mesh once, never to camera heading.
const fits={
  gu:{mid:478,span:2.91,ear:1261,temple:1535,rows:[61,169,319,373,515,595,677,728]},
  dad:{mid:478,span:2.94,ear:1248,temple:1542,rows:[55,126,324,376,516,612,698,750]},
  mom:{mid:467,span:3.04,ear:1300,temple:1578,rows:[57,163,333,391,533,616,704,745]}
}
const {lerp,smoothstep}=T.MathUtils
const bell=x=>Math.exp(-x*x)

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

function skin(map,mid){
  const mat=new T.MeshStandardMaterial({map,roughness:.65,metalness:0})
  mat.onBeforeCompile=shader=>{
    shader.uniforms.skinCenter={value:mid}
    shader.vertexShader='attribute vec4 sides; varying vec4 vSide; varying vec3 vHead;\n'+shader.vertexShader
      .replace('#include <uv_vertex>','#include <uv_vertex>\nvSide=sides; vHead=position;')
    shader.fragmentShader='uniform float skinCenter; varying vec4 vSide; varying vec3 vHead;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        vec4 front=texture2D(map,vMapUv);
        vec4 lateral=texture2D(map,vSide.xy);
        vec3 pigment=mix(front.rgb,lateral.rgb,vSide.z);
        float side=(1.-smoothstep(-37.,-10.,vHead.y))*(1.-smoothstep(25.,75.,vHead.z));
        float nape=(1.-smoothstep(-30.,-4.,vHead.y))*(1.-smoothstep(-52.,-35.,vHead.z));
        float throat=max(side,nape);
        vec2 neckUV=vec2((skinCenter+vHead.x*1.9)/1774.,1.-clamp(770.-vHead.y*.96,758.,855.)/887.);
        vec3 dermis=texture2D(map,neckUV).rgb;
        pigment=mix(pigment,dermis,throat);
        float pore=fract(sin(dot(floor(vHead*4.3),vec3(1.01,5.37,11.68)))*1545.);
        diffuseColor.rgb*=pigment*vSide.w*(.958+.084*pore);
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

// The meshes use centimetres converted to local rig units at build time.
// The landmark rows anchor each skin projection to its own eyes, nose and lips.
function faceSurface(head,face,id,map,details){
  const {mid,span,rows,ear,temple}=fits[id]
  const {points,marks:m}=face
  const uv=[],sides=[],lids=[],speech=[],brows=[]
  const hairline=m[60][1],mouth=m[50][1],nose=m[65][1],chin=m[62][1]-8
  const anchors=[hairline+14,147,104,82,nose+3,mouth,chin+16,chin]
  const pupil=(face.centers[0][0]-face.centers[1][0])*.5
  for(let i=0;i<points.length;i+=3){
    let x=points[i],y=points[i+1],z=points[i+2]
    const u=Math.abs(x),a=Math.abs(Math.atan2(x,z+15))
    const front=smoothstep(z,30,61),eye=u-pupil
    const dy=y-82-.07*eye
    const ocular=bell(eye/18)*bell(dy/15)*front
    const lip=bell(u/24)*bell((y-mouth)/18)*front
    const scalp=smoothstep(y,122,181)
    const rear=smoothstep(a,1.84,2.46)
    const base=(1-smoothstep(y,-88,-39))*(1-smoothstep(z,35,65))
    // The natural jaw, ears and neck are a single mesh. Taper its bottom
    // into the moving collar so rotating it cannot reveal shoulder geometry.
    points[i]=x*(1+.084*scalp)*(1-.84*base)
    points[i+1]=Math.max(-111,y)+14*scalp
    points[i+2]=lerp(z+(z+10)*scalp*.086,-12,base)
    if(details){
      // Preserve the original continuous skin under the mandible. Only
      // fold the shoulder ends beneath the fabric, clear of the exposed V.
      const throat=1-smoothstep(y,-82,-38)
      const tuck=1-smoothstep(y,-156,-124)
      const nape=(1-smoothstep(y,-49,26))*(1-smoothstep(z,-88,-22))
      const jaw=bell((y-3)/40)*smoothstep(u,21,59)*smoothstep(z,-24,40)
      const hollow=bell((y-24)/18)*bell((u-52)/15)*front
      const cheek=bell((y-48-.24*eye)/13)*bell((u-44)/19)*front
      const ridge=bell((y-99-.11*eye)/8.2)*bell((u-28)/25)*front
      // Two shallow rolls under the eyelid taper out at each canthus.
      const orbital=dy-.021*eye*eye
      const bag=(1.49*bell((orbital+10)/3.9)+1.68*bell((orbital+19)/5.8)
        -.68*bell((orbital+14)/2.8)-.57*bell((orbital+25)/3.5))*bell(eye/17)*front
      const fold=u-35+.44*y+.008*(y-12)**2
      const crease=(2.1*bell(fold/3.2)-1.6*bell((fold-6)/5.5))*bell((y-15)/17)*front
      const smile=bell((u-25)/13)*bell((y-5)/12)*front
      const bridge=bell(u/12)*bell((y-56)/23)*front
      const browFold=bell((u-6)/3.7)*bell((y-105)/11)*front
      points[i]=x*(1+.023*scalp-.096*jaw-.046*hollow+.013*cheek+.085*lip+.095*smile-.094*bridge)
        *(1-.15*(1-smoothstep(y,-117,-65))-.62*tuck)
      points[i+1]=y+14*scalp
      const chest=throat*smoothstep(z,-62,1)
      // Follow the jaw into the two diagonal tendons. Keep the lower
      // neck broad enough that it can blend into the collar on turns.
      const tendon=bell((u-28-(y+84)*.51)/10)
      const clavicle=42+(-y-75)*.135+.095*(z-16)-.004*x*x+1.5*tendon
      const depth=lerp(z+(z+10)*scalp*.036+nape*38,clavicle,chest)
      points[i+2]=lerp(Math.max(depth,-79-throat*4),0,tuck)
        +4.1*cheek-4.2*hollow+4.6*ridge+bag-crease-1.48*browFold-1.1*bridge-1.45*lip
      points[i+2]+=throatRelief(points[i],y,points[i+2])
      points[i+1]+=-3.6*ridge-1.2*cheek+(3.35+.65*Math.sign(x))*smile
        -.22*(y-mouth)*lip-3.1*bell((y+35)/20)*front
    }
    const j=Math.max(1,anchors.findIndex(h=>Math.max(chin,y)>=h))
    const ratio=(y-anchors[j-1])/(anchors[j]-anchors[j-1])
    const row=lerp(rows[j-1],rows[j],ratio)
    const below=1-smoothstep(y,chin-6,chin+3)
    const faceRow=lerp(row,Math.min(864,759+(chin-y)*1.32),below)
    // Lids sample the surrounding skin. The eyes behind them are actual
    // independent surfaces with a corneal catchlight, never a second pupil.
    const lidBand=bell(eye/14)*bell(dy/7)*front
    const mx=mid+x*span*(1+.06*lip+.021*ocular-.16*smoothstep(u,29,68)*(1-smoothstep(y,-13,27)))
    uv.push(lerp(mx,mid+1.81*x,below)/1774,1-(faceRow-14*lidBand*Math.tanh(dy*2)-smoothstep(u,18,60)*54*(1-smoothstep(y,-27,24)))/887)
    const earBand=bell((z+35)/41)*bell((y-60)/54)
    const sideX=ear+(temple-ear)*(z+32)/113+earBand*(id==='mom'?32:0)
    const sideY=lerp(Math.min(faceRow,551+Math.max(0,z+35)*.64+(40-y)*.72),417+(61-y)*2.9,earBand)
    const backX=ear-145+u*.52+10*Math.sin(y*.038)
    const backY=clampRow(245+(169-y)*1.35+4*Math.sin(x*.05))
    const occlusion=face.ao[i/3]/255
    const shadow=(1-.27*(1-smoothstep(y,-32,9))-.16*below)*(.24+.79*occlusion**1.65)
    const inner=1-.9*(1-smoothstep(z,78,93))*bell((y-mouth)/8)*bell(u/25)*front
    sides.push(lerp(Math.max(ear-235,Math.min(temple-63,sideX)),backX,rear)/1774,
      1-lerp(clampRow(sideY),backY,rear)/887,smoothstep(a,.68,1.17),shadow*inner)
    const close=front*Math.max(0,1-(eye/17)**2)**.55*bell(dy/12)
    const rest=(id==='gu'?.33+.024*Math.sign(x):id==='dad'?.27:.21)
    const lowerLid=front*bell(eye/15)*bell((dy+5)/3.5)
    const sy=-close*(dy+2.55)
    points[i+1]+=sy*rest+lowerLid*.43
    points[i+2]+=close*.35
    lids.push(0,sy*(1-rest)*1.12,close*1.8)
    const lower=front*(1-smoothstep(y,mouth-1,mouth+2))*bell(u/39)
    speech.push(0,-lower*(2+5*lip),-1.4*lower)
    brows.push(0,front*bell(eye/27)*bell((y-104)/11)*3.1,0)
  }
  const geo=topology(points,Array.from(face.index.shell))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setAttribute('sides',new T.Float32BufferAttribute(sides,4))
  geo.morphTargetsRelative=true
  geo.morphAttributes.position=[lids,speech,brows].map(values=>new T.Float32BufferAttribute(values,3))
  if(details)unwrap(geo,details.layout)
  const surface=mesh(head,geo,details?visitorSkin(details):skin(map,mid))
  if(details)bindNeck(surface)
  surface.userData.part='face'
  surface.name=face.origin
  return surface
}
const clampRow=y=>Math.max(49,Math.min(862,y))

export async function inspectionHead(parent,id){
  const loader=new T.TextureLoader()
  const [map,face,details]=await Promise.all([id==='gu'?null:loader.loadAsync('/art/inspect-'+id+'.webp'),faceMesh(id),
    id==='gu'?complexion(loader,id):null])
  if(map){map.colorSpace=T.SRGBColorSpace;map.anisotropy=8}
  const {mid}=fits[id]
  const throat=details?null:neck(parent.parent,map,mid,id)
  const head=joint(parent,0,details?1:-8,details?19:14)
  head.scale.setScalar(details?.663:.893)
  const surface=faceSurface(head,face,id,map,details)
  if(details)visitorGroom(surface)
  const gaze=eyes(head,face,id)
  if(id==='dad')glasses(head)
  groom(head,id,surface)
  function animate(t,talking,down=0,side=0,daily){
    if(daily){
      const focus=focusExpression(daily,down,side)
      surface.morphTargetInfluences.splice(0,3,focus.blink,talking,daily.brow+talking*.45)
      gaze(daily.t,focus.blink,focus.down,focus.side)
      return
    }
    const cycle=(t+.33*Math.sin(.82*t))%5.1
    const closed=bell((cycle-1.82)/.082)+.74*bell((cycle-4.18)/.061)
    const blink=closed+(1-closed)*down*.19
    surface.morphTargetInfluences.splice(0,3,blink,talking,.14+.1*Math.sin(1.8*t)+talking*.45)
    gaze(t,blink,down,side)
  }
  return {animate,map,mid,throat,origin:face.origin}
}
