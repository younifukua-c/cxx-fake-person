import * as T from '/three/three.module.js'
import {group,v} from './garden-craft.js'

const {PI}=Math
export function equipment(a){
  const {rod,box,ball,ring,line,mesh,material}=a
  const iron=material('iron',0xa7a9a5,{map:material('soil').map,normalMap:material('soil').normalMap,normalScale:new T.Vector2(.19,.19),metalness:.26,roughness:.62})
  const steel=material('steel',0xafa897,{metalness:.51,roughness:.38})
  const brass=material('brass',0xd59947,{metalness:.4,roughness:.31})
  const zinc=material('zinc',0x486f67,{metalness:.32,roughness:.53})
  const glass=material('glass',0xb0dfe2,{transparent:true,opacity:.27,side:T.DoubleSide,depthWrite:false,roughness:.1})
  function lathe(p,m,sections){
    const geo=new T.LatheGeometry(sections.map(([r,y])=>new T.Vector2(r,y)),32)
    return mesh(p,geo,m)
  }
  function prop(parent,id){
    const g=group(parent)
    g.name=id
    if(id==='hoe'){
      rod(g,'wood',v(0,0),v(.05,.07,1.48),.027,.024)
      rod(g,steel,v(0,0,-.012),v(.004,.009,.123),.039,.035)
      rod(g,'hide',v(.034,.047,.99),v(.049,.068,1.45),.028,.029)
      for(let j=0;j<13;j++)ring(g,0x936438,.034+j*.0012,.047+j*.0017,1.01+j*.035,.029,.002).rotation.x=PI/2
      rod(g,steel,v(),v(0,-.099,-.034),.029,.022)
      const outline=new T.Shape()
      outline.moveTo(-.018,-.069)
      outline.bezierCurveTo(-.03,-.105,-.067,-.082,-.074,-.107)
      outline.lineTo(-.093,-.198)
      outline.quadraticCurveTo(0,-.21,.093,-.198)
      outline.lineTo(.074,-.107)
      outline.bezierCurveTo(.067,-.082,.03,-.105,.018,-.069)
      outline.closePath()
      const plate=new T.ExtrudeGeometry(outline,{depth:.007,bevelSize:.003,bevelThickness:.002,bevelSegments:2})
      const uv=plate.attributes.uv
      for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*1.42+.5,uv.getY(i)*1.65+.56)
      const blade=mesh(g,plate,iron,0,0,-.026)
      blade.rotation.x=.16
      line(blade,steel,[v(-.093,-.198,.006),v(0,-.204,.006),v(.093,-.198,.006)],.0032)
      for(const x of [-.042,.042])ball(blade,0xb79b6b,x,-.116,.011,.006)
    }else if(id==='can'){
      lathe(g,zinc,[[0,0],[.134,0],[.129,.225],[.096,.25],[.075,.25],[.075,.23],[0,.195]])
      for(const h of [.01,.06,.17,.224])ring(g,brass,0,h,0,.133,.005)
      line(g,zinc,[v(.1,.2),v(.23,.22),v(.226,.094),v(.12,.04)],.014)
      line(g,zinc,[v(-.1,.21),v(-.11,.32),v(.07,.35),v(.1,.22)],.012)
      rod(g,zinc,v(-.09,.05),v(-.35,.27),.046,.019)
      rod(g,brass,v(-.34,.26),v(-.394,.305),.02,.058)
      ball(g,0x493727,0,.242,0,.082,.006,.082)
    }else if(id==='tongs'){
      for(const side of [-1,1]){
        const f=group(g,side*.015,0)
        box(f,steel,-side*.006,.1,0,.009,.21,.022).rotation.z=side*.066
        box(f,brass,-side*.01,.136,0,.01,.068,.024).rotation.z=side*.066
        rod(f,steel,v(0,0),v(-side*.008,-.042),.005,.002)
        f.name='jaw'
      }
    }else if(id==='jar'){
      lathe(g,glass,[[.042,.15],[.04,.13],[.061,.107],[.063,.015],[.053,0],[0,0]])
      for(const y of [.142,.15])ring(g,steel,0,y,0,.043,.003)
      ring(g,0x6e9081,0,.008,0,.059,.005)
      ring(g,brass,0,.072,0,.062,.004)
      ball(g,glass,-.037,.06,.047,.006,.04,.006)
    }
    return g
  }
  return {prop}
}
