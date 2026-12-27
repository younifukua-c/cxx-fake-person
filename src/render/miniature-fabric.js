import * as T from '/three/three.module.js'
import {form} from './sculpt.js'
import {sheet} from './surface.js'
import {threadMap,tailoredPanel,registerWeave} from './garment-surface.js'
import {householdPanels} from './inspection-household.js'
import {trailPanels} from './trail-panels.js'

// Orthographic tailoring guides in a 627-unit square. Each row describes
// height on the bone, image row, centre offset, half width, profile centre
// and profile depth. All limbs share one swatch per outfit.
const guides={
  zhou:{
    art:'keeper-clothes',centres:[124,508],direction:1,
    body:[[0,255,0,46,311,36],[62,227,0,46,312,36],[103,212,0,45,307,34],[275,132,0,54,306,39],[333,110,0,59,300,33],[370,96,0,39,302,28],[407,85,0,22,301,19]],
    arm:[[-188,214,70,16,300,18],[-143,188,67,16,300,20],[-54,146,64,14,300,20],[25,114,59,10,300,16]],
    sleeve:[[-187,278,82,6,315,7],[-84,244,75,11,309,12],[-29,222,76,11,303,12],[17,214,74,11,303,12]],
    thigh:[[-318,397,38,22,299,24],[-188,343,34,29,306,30],[-81,291,35,29,305,33],[62,255,25,22,305,29]],
    calf:[[-214,537,42,18,281,22],[-172,524,42,22,284,25],[-111,474,41,22,289,25],[25,377,35,23,304,25]],
    bootColor:0x723e2d
  },
  amber:{
    art:'trail-clothes',centres:[114,511],direction:1,
    pack:[[-135,260,0,48,242,19],[45,187,0,52,244,23],[127,152,0,47,245,19]],
    body:[[-110,312,0,60,318,54],[25,259,0,58,320,50],[262,147,0,54,318,43],[337,110,0,61,302,40],[395,82,0,40,299,25]],
    arm:[[-202,219,77,13,305,20],[-95,170,73,10,302,20],[33,136,65,6,305,14]],
    sleeve:[[-186,294,82,13,315,16],[-66,241,82,13,305,18],[36,202,76,15,303,21]],
    thigh:[[-325,413,37,29,305,33],[-125,351,35,29,312,36],[68,346,35,29,312,36]],
    calf:[[-215,527,40,23,286,27],[-122,471,39,26,295,28],[24,386,37,25,311,31]],
    bootColor:0x734831
  }
}
function houseGuide(id){
  const mother=id==='mom',ranger=id==='gu'
  const hem=mother?389:311
  return {
    art:id+'-turn',centres:[112,511],direction:-1,
    body:[[mother?-155:-84,hem,0,mother?66:57,302,42],[52,249,0,51,304,41],[266,144,0,56,302,40],[328,119,0,52,306,33],[393,94,0,23,303,20]],
    arm:[[-202,224,75,12,307,16],[-78,166,70,12,310,14],[38,124,58,9,307,13]],
    sleeve:[[-187,308,79,10,295,11],[-71,256,79,11,303,14],[35,215,75,11,308,14]],
    thigh:[[-330,438,34,21,299,28],[-162,hem+28,34,21,302,26],[65,hem+24,34,20,301,27]],
    calf:[[-208,560,45,16,317,19],[-136,514,44,19,311,24],[21,412,35,20,299,21]],
    bootColor:mother?0x593532:0x58372c
  }
}
function weave(map,threads,keeper){
  const material=threads?tailoredPanel(map,threads,keeper):
    new T.MeshPhongMaterial({map,side:T.DoubleSide,specular:0x171516,shininess:28})
  const finish=material.onBeforeCompile
  material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec3 tailoring; varying vec3 vCut;\n'+shader.vertexShader
      .replace('#include <uv_vertex>','#include <uv_vertex>\nvCut=tailoring;')
    shader.fragmentShader='varying vec3 vCut;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        vec2 cloth=vec2(vCut.z>0.?vMapUv.x:vCut.x,vMapUv.y);
        vec4 fabric=texture2D(map,cloth);
        vec4 profile=texture2D(map,vec2(vCut.y,vMapUv.y));
        vec4 clothSample=mix(profile,fabric,smoothstep(.13,.65,abs(vCut.z)));
        // A few contours on the source turnarounds touch the magenta
        // extraction matte. Sample farther inside the same panel there.
        float spill=min(clothSample.r,clothSample.b)-clothSample.g;
        float edgeFade=smoothstep(.069,.224,spill);
        vec3 leftPanel=texture2D(map,cloth-vec2(.006,0.)).rgb;
        vec3 rightPanel=texture2D(map,cloth+vec2(.006,0.)).rgb;
        vec3 interior=leftPanel.b-leftPanel.g<rightPanel.b-rightPanel.g?leftPanel:rightPanel;
        float clean=1.-smoothstep(.059,.147,min(interior.r,interior.b)-interior.g);
        vec3 cleanCloth=mix(vec3(.068,.033,.03),interior,clean);
        clothSample.rgb=mix(clothSample.rgb,cleanCloth,edgeFade);
        // The lower part of the sheet contains dark trousers.
        // Filter residual pink in their side views without muting plum tops.
        float trouserSpill=min(clothSample.r,clothSample.b)-clothSample.g;
        float lower=1.-smoothstep(.48,.54,vMapUv.y);
        vec3 leather=vec3(1.,.66,.46)*dot(clothSample.rgb,vec3(.36,.72,.19));
        clothSample.rgb=mix(clothSample.rgb,leather,lower*smoothstep(.004,.04,trouserSpill));
        diffuseColor*=clothSample;
      `)
    if(threads)finish(shader)
  }
  return material
}

export async function wardrobe(ids,amber,daily=false){
  const outfits={}
  const weaveMap=daily?threadMap():null
  await Promise.all(ids.map(async id=>{
    const guide=guides[id==='gu'&&amber?'amber':id]??houseGuide(id)
    const tailor=daily&&(guide===guides.amber?trailPanels():householdPanels(id))
    if(tailor){
      outfits[id]={amber:guide===guides.amber,bootColor:guide.bootColor,cut(parent,key,rings,sign=0,fold=.036){
        const part=form(parent,0xffffff,rings,fold*.63)
        tailor(part,key,sign)
        part.traverse(o=>{
          if(o.material?.userData.dailyTailoring)
            o.geometry.setAttribute('tailoring',o.geometry.attributes.position.clone())
        })
        return part
      }}
      return
    }
    const texture=sheet(guide.art)
    // decode() may resolve before the load event which builds the padded
    // atlas. Do not hand an uninitialised texture to the first render.
    const image=texture.userData.source
    await image.decode()
    if(!texture.image)await new Promise(resolve=>image.addEventListener('load',resolve,{once:true}))
    if(!texture.image)throw Error('衣料图集未完成 '+guide.art)
    texture.anisotropy=4
    const threads=await weaveMap,keeper=guide===guides.zhou
    const fabric=weave(texture,threads,keeper)
    const indigo=threads&&keeper
    outfits[id]={amber:id==='gu'&&amber,bootColor:guide.bootColor,cut:(parent,key,rings,sign=0,fold=.036)=>{
      const garment=form(parent,fabric,rings,fold)
      const uv=[],projection=[]
      const [front,back]=guide.centres
      const steps=garment.geometry.attributes.position.count/rings.length
      const lines=guide[key]
      for(const [level] of rings){
        const index=lines.findIndex(line=>line[0]>=level)
        const end=lines[index<0?lines.length-1:index],start=lines[Math.max(0,index-1)]
        const t=index<=0?1:(level-start[0])/(end[0]-start[0])
        const [,row,offset,width,side,depth]=end.map((v,i)=>T.MathUtils.lerp(start[i],v,t))
        for(let i=0;i<steps;i++){
          const a=i*Math.PI*2/steps,b=Math.cos(a)
          // The rolled forearm and the edge of the thigh are narrower
          // than the full side view, which also contains the tool pouch.
          const forearm=indigo&&key==='sleeve'
          const margin=indigo&&key==='thigh'?.76:forearm?.6:1
          const u=sign*offset+width*margin*Math.sin(a)
          uv.push(((key==='pack'?back:front)+u)/627,1-row/627)
          // The side photograph also contains the actor's arm. Continue
          // the adjacent cloth around the ribs and over the hip instead.
          const cover=key==='body'||key==='thigh'&&(indigo||level>-160)
          const flank=key==='pack'?side+depth*b:cover?front+u*(.76+b*.24):side+guide.direction*depth*b
          projection.push((forearm?front+u:back-u)/627,(forearm?front+u:flank)/627,b)
        }
      }
      garment.geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
      garment.geometry.setAttribute('tailoring',new T.Float32BufferAttribute(projection,3))
      if(threads)registerWeave(garment.geometry,keeper,key)
      return garment
    }}
  }))
  return outfits
}
