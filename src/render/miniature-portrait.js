import * as T from '/three/three.module.js'
import {faceMesh,eyes} from './inspection-mesh.js'
import {joint,topology} from './sculpt.js'
import {headSculpt,readingGlasses} from './miniature-head.js'
import {dailyHair,beard} from './miniature-strands.js'

// Portrait landmarks in the two daily atlases at half resolution. Nose,
// eyelids, lips and ears each have a vertical and horizontal registration.
const profiles={
  // The daily family sheet bakes a broad grin and a scowl into the skin.
  // Give each parent a separate portrait and relaxed eyelid/brow landmarks.
  mom:{source:'mom',atlas:'mom',center:269,halfEye:58,ear:756,earY:278,temple:883,scale:.861,tilt:-.055,
    lids:{center:270.5,offset:58.4,top:215.5,slope:-.16,bottom:237.4,lashZ:77.84,socketZ:78.59,iris:0x422d20,
      corner:10.9,travel:1},
    rows:[4,94,190,226,291,312,354,389,426,468],lip:1.78,smile:0,iris:32.2,forehead:1.73,hair:0x625953},
  dad:{source:'dad',atlas:'dad',center:275,halfEye:56,ear:716,earY:265,temple:856,scale:.857,tilt:-.075,
    lids:{center:275.6,offset:55.9,top:207.85,slope:.14,bottom:226.4,lashZ:78.01,socketZ:78.92,iris:0x493525,
      corner:13.9,travel:1.032},
    rows:[6,83,184,218,287,303,352,388,431,470],lip:1.83,smile:4.35,iris:33.2,forehead:1.66,hair:0x675c55},
  gu:{source:'gu',atlas:0,center:174,halfEye:39,ear:424,earY:468,temple:518,scale:.856,tilt:-.059,
    rows:[302,354,414,434,476,489,518,549,579,607],lip:1.25,smile:1.14,iris:33.78,forehead:1.13,hair:0x2e231e},
  zhou:{source:'gu',atlas:0,center:171.5,halfEye:35,ear:442,earY:159,temple:526,scale:.854,tilt:-.068,
    rows:[19,70,121,139,180,192,214,238,262,286],lip:1.137,smile:1.75,iris:33.78,forehead:1.035,hair:0x241e1d}
}
const {smoothstep:ss,lerp}=T.MathUtils,bell=x=>Math.exp(-x*x)
const levels=[205,152,104,83,44,32,5.5,-16,-36,-100]
function row(y,rows){
  const j=levels.findIndex(v=>v<=y)
  if(j<1)return j===0?rows[0]:rows.at(-1)
  return lerp(rows[j-1],rows[j],(y-levels[j-1])/(levels[j]-levels[j-1]))
}
function skinTexture(pixels){
  const tex=new T.DataTexture(new Uint8Array(pixels.buffer),1254,1254)
  tex.colorSpace=T.SRGBColorSpace;tex.generateMipmaps=true
  tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;tex.anisotropy=4;tex.needsUpdate=true
  return tex
}
// Register the closed lip line on Shen Lan's mesh with the neutral portrait.
// The upper lip projects farther forward. Both lips taper into one corner.
function lipContour(x,y,z){
  const u=Math.abs(x)
  if(u>=43||y<=-14||y>=30||z<=55)return
  const range=(1-ss(u,26,43))*ss(y,-14,-2)*(1-ss(y,18,30))*ss(z,55,75)
  const crease=9.68+.49*bell((u-8)/5.8)-1.88*ss(u,10,23)
  const above=y-crease
  const bow=bell((u-6.7)/4.7),arc=ss(u,5,28)
  const upper=bell((above-5.8)/4.8),lower=bell((above+7.4)/5.35)
  const centre=1-ss(u,9,26)
  const line=357.55-4.4*ss(u,0,28)-(x>0?1.4:-.9)*arc
  return {
    range,
    h:270.85+x*1.895,
    v:line-above*lerp(1.67,2.18,ss(above,-2,3)),
    lift:range*(-2.36+6.47*arc+.36*bow+.12*Math.sign(x)*arc)*bell(above/13),
    depth:range*centre*((-1.86+.52*bow)*upper-2.8*lower+.73*bell(above/1.7)),
    pull:arc*range*bell(above/9)
  }
}

// The original upper fold doubles back on itself. Redistribute only those
// rows between the fixed lash line and the socket. Work on a private array
// so the source mesh used by the inspection camera stays intact.
function relaxUpperLids(data,iris,lids){
  const points=data.points.slice(),shell=data.index.shell
  const band=new Map()
  for(let i=0;i<points.length;i+=3){
    const u=Math.abs(points[i])-iris
    if(Math.abs(u)>=18)continue
    const y=points[i+1],z=points[i+2],above=y-(87.36+.09*u-.024*u*u)
    const front=ss(z,72.55-.16*u-.016*u*u,74.85-.16*u-.016*u*u)
    const weight=front*(1-ss(Math.abs(u),11,18))*ss(above,.21,1.48)*(1-ss(above,7.4,10.6))
    if(weight>0)band.set(i,{i,weight,neighbours:[]})
  }
  for(let k=0;k<shell.length;k+=3){
    for(let c=0;c<3;c++){
      const v=band.get(shell[k+c]*3)
      if(v)v.neighbours.push(shell[k+(c+1)%3]*3,shell[k+(c+2)%3]*3)
    }
  }
  const patch=[...band.values()].filter(v=>v.neighbours.length)
  // Relax in the sagittal plane, preserving eye spacing and corner width.
  for(let step=0;step<54;step++){
    for(const v of patch){
      let y=0,z=0
      for(const j of v.neighbours){y+=points[j+1];z+=points[j+2]}
      v.y=lerp(points[v.i+1],y/v.neighbours.length,.62*v.weight)
      v.z=lerp(points[v.i+2],z/v.neighbours.length,.62*v.weight)
    }
    for(const v of patch){points[v.i+1]=v.y;points[v.i+2]=v.z}
  }
  // A shallow lid follows the cornea. Fill the deep groove behind the lash
  // roots, then blend out over the orbital rim, before the brow starts.
  for(const {i} of patch){
    const u=Math.abs(points[i])-iris,y=points[i+1],z=points[i+2]
    const above=y-(87.65+.082*u-.027*u*u)
    const lashZ=lids.lashZ-.015*u-.034*u*u
    const socketZ=lids.socketZ-.201*u-.014*u*u
    const skin=lerp(lashZ,socketZ,ss(above,1,7.5+.019*u*u))-.24*bell((above-1.55)/1.09)
    const blend=ss(above,-.24,.68)*(1-ss(y,93.7,97.5))*ss(z-lashZ,-3.5,-1.7)
    points[i+2]=lerp(z,skin,blend*(1-ss(Math.abs(u),10,15.3)))
  }
  return points
}

// Match the two rims of the eye opening to the skin *outside* the eyes
// in the portrait. None of the painted iris should travel with a blink.
function lidSkin(x,y,z,eye,h,v,lids){
  const u=Math.abs(eye)
  if(u>=17||y<66||y>98||z<=56)return [h,v]
  const upper=y>81.8
  const edge=upper?87.24+.106*eye-.029*eye*eye:76.65+.015*eye*eye
  const dist=upper?y-edge:edge-y
  const mask=(1-ss(u,10.4,16.4))*(1-ss(Math.abs(dist),1.3,8.6))*ss(z,56,69)
  const line=upper?lids.top+lids.slope*eye+.056*eye*eye:lids.bottom-.06*eye-.022*eye*eye
  return [lerp(h,lids.center+Math.sign(x)*(lids.offset+2.03*eye),mask),
    lerp(v,line+(upper?-1:1)*Math.max(-.34,dist)*1.61,mask)]
}

// At the daily camera distance a pair of sharp specular points looks like
// glass beads. Use one soft window reflection partially shaded by the lid.
function dailyEyes(head,base,id){
  const gaze=eyes(head,base,id)
  const {lids}=profiles[id]
  if(!lids)return gaze
  const eye=head.children.find(part=>part.geometry?.hasAttribute('optical'))
  if(!eye)return gaze
  const {material}=eye
  material.uniforms.iris.value.setHex(lids.iris)
  material.fragmentShader=`
    varying vec2 coord;
    uniform vec2 aim;
    uniform float lid;
    uniform vec3 iris;
    float spot(vec2 p){return exp(-dot(p,p));}
    void main(){
      vec2 p=(coord-aim)*vec2(.97,.937);
      float r=length(p),a=atan(p.y,p.x);
      float side=smoothstep(5.9,12.6,abs(coord.x));
      float y=coord.y+.026*coord.x*coord.x+lid*7.1;
      float baseLine=coord.y+4.17-.014*coord.x*coord.x;
      float shadow=(1.-.86*smoothstep(-1.7,3.62,y))*(1.-.51*side);
      vec3 white=mix(vec3(.279,.228,.201),vec3(.168,.056,.031),side);
      float grain=.93+.11*sin(21.*a+.69*r)+.073*cos(43.*a-.39*r)+.084*sin(7.*a+.89*r);
      float edge=1.-smoothstep(4.25,6.25,r);
      vec3 brown=iris*grain*(.29+.75*edge)*(1.-.23*clamp(p.y/6.,-1.,1.));
      vec3 lens=mix(vec3(.002,.0017,.0014),brown,smoothstep(1.77,3.25,r));
      vec3 color=mix(lens,white,smoothstep(5.32,6.48,r))*shadow;
      color=mix(color,vec3(.102,.041,.029),.56*(1.-smoothstep(-.6,.43,baseLine)));
      float visible=(1.-smoothstep(1.86,3.6,y))*(1.-smoothstep(.46,.83,lid));
      vec2 light=p-vec2(.42,1.04);
      float glint=spot(vec2((light.x+.29*light.y)/.57,light.y/.72))
                 +.38*spot((light+vec2(1.55,.08))/vec2(.43,.47));
      float sky=spot(vec2(p.x*.21,(p.y-1.33+.062*p.x*p.x)*1.36));
      color+=visible*(vec3(.57,.56,.53)*glint+vec3(.025,.03,.038)*sky);
      color+=vec3(.097,.08,.064)*exp(-3.8*abs(baseLine-.2))*spot(vec2(.32*p.x,0.));
      gl_FragColor=vec4(color,1.);
      #include <colorspace_fragment>
    }`
  return (time,blink,down,turn)=>{
    gaze(time,blink,down,turn)
    const aim=material.uniforms.aim.value
    aim.x*=.68
    aim.y=aim.y*.63-.19
  }
}

function anatomy(data,tex,profile,id){
  const young=id==='zhou',mother=id==='mom',father=id==='dad',traveller=id==='gu'
  const {iris,halfEye,forehead,rows,lids}=profile
  const parent=mother||father
  const midfaceLift=mother?8.5:0
  const width=parent?1024:627,height=parent?512:627
  const pts=[],detail=[],close=[],brows=[],smile=[],uv=[]
  const points=lids?relaxUpperLids(data,iris,lids):data.points
  for(let i=0;i<points.length;i+=3){
    const x=points[i],y=points[i+1],z=points[i+2],u=Math.abs(x)
    const angle=Math.abs(Math.atan2(x,z+12)),front=ss(z,32,66)
    const form=(X,Y,w,h)=>bell((u-X)/w)*bell((y-Y)/h)*front
    const jaw=bell((y-1)/35)*ss(u,24,65)*ss(z,-45,28)
    const crown=ss(y,119,188),ear=bell((z+32)/37)*bell((y-62)/47)
    const eye=u-iris,dy=y-82.5-.06*eye
    const rim=Math.max(0,1-(eye/16.4)**2)**.65*bell(dy/12)*front
    const lips=mother?lipContour(x,y,z):null
    const mouth=form(0,5,29,17),corner=parent?form(27,6,16,14):form(25,6,11,9)
    const cheek=form(48,49,18,15),buccal=form(48,22,19,23),chin=form(0,-22,26,18)
    const throat=Math.max(1-ss(y,-62,-34),(1-ss(y,-50,-12))*(1-ss(z,33,71)))
    const back=ss(angle,1.67,2.24)*(1-ss(y,3,51))
    const midFace=bell((y-49)/23)*ss(u,36,68)*ss(z,-8,42)
    const jawTaper=young?.102:father?.025:mother?.137:.049
    const cheekWidth=traveller?-.039*midFace:mother?-.058*midFace:.012*cheek
    const fullness=mother?-.014:father?.026:traveller?.009:-.026
    const breadth=1-jawTaper*jaw+cheekWidth+fullness*buccal+.042*crown-.05*ear+(father?.066:mother?.071:.024)*corner
    const X=x*breadth*(1-.58*throat)*(1-.94*(1-ss(y,-86,-43)))
    const raised=traveller&&x>0
    const brow=traveller?form(44,102,20,13)*(raised?2.1:-.67):
      mother?form(19,104,20,11)*2.05-form(50,99,14,10)*1.1:
      father?form(18,103,21,12)*2.65-form(52,100,13,10)*1.1:0
    const squint=traveller?ss(dy,-1,3)*(raised?.21:.74):0
    // Shorten the midface and chin independently. Keep the eye sockets,
    // lip thickness and the width of the jaw unchanged.
    const lowerFace=mother?(midfaceLift*ss(67-y,0,58)+6.4*ss(1-y,0,33))*(1-throat):0
    // Smile with the cheeks and lower lids as well as the corners.
    const gentle=parent?form(43,57,21,15)*(mother?3.2:2.4)+rim*(1-ss(dy,-3,0))*(mother?1.66:1.53):0
    // Ease the upward tilt of the outer eye without widening the cheeks.
    const eyeTilt=mother?.37*form(21,83,10,10)-1.04*form(46,83,10,10):
      father?.25*form(22,83,10,10)-.81*form(47,83,10,10):0
    const lidHeight=eyeTilt+(ss(dy,0,3)*(mother?.89:father?.82:.4)-.48-squint)*rim
    const Y=lerp(y,-42,throat)+gentle+lidHeight+6*crown+corner*(profile.smile+(raised?2.6:0))
      +(mother?.9:2)*chin+brow+lowerFace
    // Keep the visitor's cheek and upper jaw on a single gentle plane.
    const cheekDepth=traveller?-1.05*form(48,51,22,19)+.78*buccal:
      mother?-.71*cheek-.62*buccal:father?.6*cheek+1.32*buccal:3.1*cheek-2.55*buccal
    const chinDepth=mother?1.14*chin+1.55*form(0,-9,18,6):.55*chin
    const Z=lerp(z,-14,throat)+back*10+cheekDepth+chinDepth+form(27,99,26,10)*(mother?.38:father?-.46:1.65)
      -(mother?5.2:1.3)*form(0,46,13,16)-1.4*mouth+(parent?-.52:1.55)*corner+1.3*form(15,37,9,5)-1.7*form(0,23,10,7)
    const pull=lips?.pull||0
    pts.push(X+Math.sign(x)*pull*1.24,Y+(lips?.lift||0),Z+(lips?.depth||0))
    // Map only the surrounding skin to each eyelid. Irises are separate spheres.
    const band=bell(eye/16)*bell(dy/9.6)*front
    const innerBrow=father?form(15,104,22,9)*6.2:mother?form(16,103,22,10)*2.6:0
    const lipLift=raised?corner*2.8:father?form(30,5,18,13)*4.1:0
    const v=row(y,rows)+brow+innerBrow+lipLift-band*(parent?14:9)*Math.tanh(dy*1.06)
      -ss(u,27,65)*(1-ss(y,-24,30))*(parent?8:13)
    const horizontal=lerp(forehead,halfEye/iris,bell((y-84)/25))+(parent?.15*form(13,36,13,10):0)
    const h=profile.center+x*(lerp(horizontal,profile.lip,mouth)-.198*ss(u,45,68)*(1-ss(y,33,65)))
    const sx=profile.ear+(z+29)*(parent?1.56:1.06)+ear*3
    const sy=lerp(Math.min(rows[6]+12+(20-y)*.60,v-6*ss(u,47,76)),profile.earY+(64-y)*(parent?1.52:.94),ear)
    const [skinX,skinY]=lids?lidSkin(x,y,z,eye,h,v,lids):[h,v]
    uv.push((lips?lerp(h,lips.h,lips.range):skinX)/width,
      Math.min(rows[8]-7,lips?lerp(v,lips.v,lips.range):skinY)/height)
    detail.push(Math.min(profile.temple,sx)/width,Math.min(rows[8]+2,sy)/height,ss(angle,.63,1.04),data.ao[i/3]/255)
    if(lids){
      // The upper lid travels farther and meets the lower one in a curve.
      const lid=lids.travel*(1-ss(Math.abs(eye),lids.corner,19.4))*(1-ss(Math.abs(dy),5.8,17))*ss(z,55,68)
      const shut=80.36+.005*eye*eye+.009*eye
      const travel=T.MathUtils.clamp((shut-Y)*1.055,Math.min(0,-7.82-.04*eye+.018*eye*eye),2.37)
      const sweep=1-ss(Math.abs(eye),6,14)
      // Keep the moving lid just ahead of the father's deeper corneal dome.
      const vEye=Y-82.5-.06*eye
      const arc=father?ss(z,56,68)*(1-ss(Math.abs(eye),5.8,14))*ss(vEye,-2,3)*(1-ss(vEye,6.5,13)):0
      const overlap=father?ss(z,56,68)*(1-ss(Math.abs(eye),10,15))*ss(vEye,-2,2)*(1-ss(vEye,5.8,15)):0
      close.push(0,travel*lid-.78*overlap,1.27*lid*(1-.91*ss(dy,2,7))*sweep+.86*arc)
    }else close.push(0,-(dy+1.27)*rim*1.22,2.2*rim)
    brows.push(0,form(31,103,25,10)*1.4,0)
    // Raise the outer cheek and lower eyelid together during a smile.
    const warmth=mother?form(40,61,20,18)*1.6+rim*(1-ss(dy,-4,0))*.83:
      father?form(41,61,20,18)*1.2+rim*(1-ss(dy,-4,0))*.67:0
    smile.push(Math.sign(x)*pull*.85,corner*1.48+cheek*.35+warmth,.47*corner-1.21*pull)
  }
  const geo=topology(pts,Array.from(data.index.shell))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setAttribute('sideUV',new T.Float32BufferAttribute(detail,4))
  geo.morphTargetsRelative=true;geo.morphAttributes.position=[close,brows,smile].map(a=>new T.Float32BufferAttribute(a,3))
  const mat=new T.MeshPhongMaterial({map:tex,shininess:23,specular:0x130e0b})
  if(mother)mat.color.setRGB(1.38,1.41,1.37)
  if(father)mat.color.setRGB(1.33,1.26,1.23)
  mat.onBeforeCompile=s=>{
    s.uniforms.hairTone={value:new T.Color(profile.hair)}
    s.uniforms.eyeCenter={value:iris}
    s.uniforms.cheekSoftness={value:traveller?.6:parent?.21:0}
    s.uniforms.neutral={value:father?1.38:mother?1.25:0}
    s.uniforms.motherPortrait={value:mother?1:0}
    s.uniforms.fittedLids={value:lids?1:0}
    s.uniforms.midfaceLift={value:midfaceLift}
    s.vertexShader='attribute vec4 sideUV;varying vec4 side;varying vec3 local;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nside=sideUV;local=position;')
    s.fragmentShader='uniform float midfaceLift;uniform float motherPortrait;uniform float fittedLids;uniform float neutral;uniform vec3 hairTone;uniform float eyeCenter;uniform float cheekSoftness;varying vec4 side;varying vec3 local;\n'+s.fragmentShader.replace('#include <map_fragment>',`
      vec3 col=mix(texture2D(map,vMapUv).rgb,texture2D(map,side.xy).rgb,side.z);
      float x=abs(local.x),y=local.y,z=local.z;
      float nape=(1.-smoothstep(-40.,12.,y))*(1.-smoothstep(37.,68.,z));
      float under=(1.-smoothstep(-34.,-4.,y))*(1.-smoothstep(35.,87.,z));
      float edge=1.-smoothstep(-81.,-55.,z);
      float scalp=smoothstep(150.-.27*x,172.-.24*x,y+9.*motherPortrait);
      float sideburn=(1.-smoothstep(12.,33.,z))*smoothstep(77.,104.,y);
      float hair=max(max(scalp,sideburn),edge*smoothstep(1.,42.,y));
      if(min(col.r,col.b)>col.g+.1)hair=1.;
      hair=max(hair,(1.-smoothstep(-58.,-34.,z))*smoothstep(5.,27.,y));
      float occlusion=.53+.51*side.w;
      float u=x-eyeCenter;
      float lid=y-82.-.07*u;
      float arc=lid+.022*u*u;
      float corner=smoothstep(58.,70.,z)*exp(-pow(abs(u/16.2),4.));
      float root=exp(-pow(abs((arc-5.5)/1.45),2.));
      float fold=exp(-pow(abs((arc-9.4)/1.65),2.));
      float underEye=exp(-pow(abs((lid-.014*u*u+6.7)/1.6),2.));
      occlusion*=1.-corner*(.65*root+.15*fold+.11*underEye)*(1.-.88*fittedLids);
      // Ease the hard edge of the directional light baked into the cheeks.
      vec2 d=(vec2(x,y)-vec2(51.,47.))/vec2(22.,18.);
      float mask=cheekSoftness*exp(-dot(d,d))*smoothstep(21.,61.,z);
      col=mix(col,vec3(.45,.177,.088),mask);
      // The neutral sheet has strong contrast at the brow and lower lids.
      // Keep the expression legible when the face is only a few pixels wide.
      vec2 crease=vec2(x/24.,(y-109.)/20.);
      float soften=exp(-dot(crease,crease))*.57+corner*underEye*.28;
      col=mix(col,vec3(.384,.171,.097),neutral*soften*smoothstep(50.,70.,z));
      float mouthY=y-midfaceLift;
      float foldShade=exp(-pow(abs((x-25.+.41*(mouthY-25.))/8.),2.))*exp(-pow(abs((mouthY-15.)/19.),2.));
      col=mix(col,vec3(.42,.188,.108),neutral*.17*foldShade*smoothstep(50.,70.,z));
      vec2 lowerLid=vec2(u/21.,(lid+12.)/7.);
      vec2 mouthCorner=vec2((x-29.)/10.,(mouthY-6.)/9.);
      float creaseLift=.31*exp(-dot(lowerLid,lowerLid))+.14*exp(-dot(mouthCorner,mouthCorner))+.19*foldShade;
      col=mix(col,vec3(.43,.197,.117),motherPortrait*creaseLift*smoothstep(45.,70.,z));
      vec2 blush=(vec2(x,y)-vec2(44.,54.))/vec2(17.,15.);
      col+=vec3(.048,.009,.004)*neutral*exp(-dot(blush,blush))*smoothstep(45.,70.,z);
      vec2 lip=vec2(x/26.,(mouthY-5.)/8.);
      vec2 brow=vec2(u/20.,(y-103.)/7.);
      float front=motherPortrait*smoothstep(54.,70.,z);
      col+=vec3(.021,.007,.003)*front*exp(-dot(lip,lip));
      col=mix(col,vec3(.36,.189,.129),front*.21*exp(-dot(brow,brow)));
      // Lash roots and the lower lid line are attached before animation.
      float lashY=87.49+.098*u-.029*u*u;
      float lash=exp(-pow(abs((y-lashY)/1.23),2.));
      float rim=exp(-pow(abs((y-78.5-.009*u*u)/.86),2.));
      float ends=fittedLids*smoothstep(54.,70.,z)*(1.-smoothstep(10.,15.7,abs(u)));
      float cover=exp(-pow(abs((y-lashY-1.68)/1.92),2.));
      float upper=ends*smoothstep(0.,1.7,y-lashY)*(1.-smoothstep(6.,9.,y-lashY));
      occlusion=mix(occlusion,.91,upper*.87);
      col*=1.-ends*cover*.22;
      col=mix(col,vec3(.022,.008,.005),ends*.95*lash);
      col=mix(col,vec3(.228,.078,.053),ends*.63*rim);
      col=mix(col,vec3(.445,.168,.077),max(nape,under));
      col*=vec3(.965,1.,1.055)*occlusion*(1.-.15*under);
      col=mix(col,hairTone,hair);
      diffuseColor.rgb*=col;
    `).replace('#include <opaque_fragment>',`
      outgoingLight=.69*outgoingLight+.31*diffuseColor.rgb*1.06;
      #include <opaque_fragment>`)
  }
  const surface=new T.Mesh(geo,mat)
  surface.castShadow=true
  return surface
}

// Load each mesh only once per cast. A missing optional portrait falls back
// independently, so another actor never inherits the missing person's face.
export async function dailyPortraits(){
  const sources=new Set(Object.values(profiles).map(p=>p.source))
  const data=new Map(),textures=new Map()
  await Promise.all([...sources].map(async key=>{
    try{
      const source=await faceMesh(key)
      if(key==='mom'||key==='dad'){
        const neutral=await new T.TextureLoader().loadAsync('/art/inspect-'+key+'.webp')
        neutral.flipY=false
        neutral.colorSpace=T.SRGBColorSpace
        neutral.anisotropy=4
        textures.set(profiles[key].atlas,neutral)
      }
      data.set(key,source)
    }
    catch(e){console.warn('Daily portrait unavailable',key,e)}
  }))
  return (head,id,atlas)=>{
    const profile=profiles[id],base=data.get(profile.source)
    if(!base)return headSculpt(head,id,atlas)
    const mother=id==='mom'
    const ready=joint(head,0,mother?-16:3,mother?5:10)
    ready.scale.setScalar(profile.scale);ready.rotation.x=profile.tilt
    const sheet=profile.atlas
    if(!textures.has(sheet))textures.set(sheet,skinTexture(atlas[sheet]))
    const face=anatomy(base,textures.get(sheet),profile,id)
    face.name='daily-face-'+id
    ready.add(face)
    const gaze=dailyEyes(ready,base,id)
    dailyHair(ready,id)
    if(id==='dad'||id==='gu')beard(ready,face,id==='dad')
    if(id==='dad')readingGlasses(ready,0x67432a,.74)
    const parent=!!profile.lids
    return (t,person)=>{
      const phase=((t+.38*Math.sin(t*.51))%4.95)-1.45
      const blink=parent?ss(phase,-.118,-.018)*(1-ss(phase,.024,.19)):bell(phase/.064)
      const turn=person.gait.turn
      face.morphTargetInfluences[0]=parent?blink:.97*blink
      face.morphTargetInfluences[1]=.39*Math.sin(.84*t)+.4*Math.abs(turn)
      if(mother){
        const attentive=person.signal?.sign==='nod'||person.signal?.sign==='wave'
        ready.rotation.z=(person.walking?.016:.081)+.014*Math.sin(t*.8)
        face.morphTargetInfluences[2]=(attentive?.84:.33)+.22*Math.sin(.77*t)
        gaze(t,blink,person.walking?.03:-.105,.65*turn-.08)
      }else if(parent){
        face.morphTargetInfluences[2]=.54+.39*Math.sin(.77*t)
        gaze(t,blink,person.walking?.04:-.08,.72*turn)
      }else{
        face.morphTargetInfluences[2]=.39+.28*Math.sin(.95*t)
        gaze(t,blink,person.walking?-.1:-.36,.72*turn+(id==='gu'?.29:0))
      }
    }
  }
}
