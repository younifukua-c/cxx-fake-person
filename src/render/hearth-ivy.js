import * as T from '/three/three.module.js'
import {group} from './estate-craft.js'
import {noise} from './garden-craft.js'

// A cupped leaf drapes from the petiole. Fold the blade along the midrib
// and turn its two lobes back towards the stalk.
function blade(){
  const pos=[],uv=[],index=[]
  const widths=[.024,.27,.38,.41,.37,.31,.23,.15,.073,.004]
  for(const [i,w] of widths.entries()){
    const t=i/(widths.length-1)
    for(let j=0;j<7;j++){
      const s=j/3-1
      const lobe=Math.sin(Math.PI*Math.abs(s))*.14*(1-t)**6
      pos.push(s*w,-t+lobe,.17*Math.sin(t*3.55)-.13*t*t-w*Math.abs(s)*.24+.025*Math.sin(t*15)*s)
      uv.push(.5+s*w,1-t)
      if(i&&j){
        const k=7*i+j
        index.push(k-8,k-1,k,k-8,k,k-7)
      }
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(index)
  geo.computeVertexNormals()
  return geo
}

export function ivyPot(a,parent,x,y,z){
  const p=group(parent,x,y,z),rng=noise(4027)
  const {piece,rod,shade}=a
  const clay=new T.LatheGeometry([[0,0],[9,0],[10,.8],[9.5,2],[12,4],[13.7,10],[13.3,14],
    [12.2,16],[13.4,17],[13.4,18],[12,18.5],[11,17],[10,14]].map(v=>new T.Vector2(...v)),32)
  shade(p,0,0,37,33,.22)
  piece(p,clay,'glaze',0x789386,0,0,0,1,1,1)
  rod(p,'matte',0x392515,[0,15,0],[0,16.5,0],23)
  for(const [r,h] of [[10,1],[13.6,9.5],[13.5,11],[13.1,17.9]])
    piece(p,new T.TorusGeometry(r,.41,5,32),'china',0xd2b782,0,h,0,1,1,1,Math.PI/2)

  const leaf=blade(),tones=[0x5d773f,0x6d894b,0x82904e,0x9ca655,0x495b2e]
  // Trailing vines clear the front lip of the bookcase before they hang.
  for(const [side,reach,drop,rise] of [[-29,25,8,16],[18,31,65,11],[-13,35,36,10],
    [31,14,6,15],[8,-9,0,23],[-15,7,3,20],[1,21,8,17]]){
    const path=new T.CatmullRomCurve3([[0,16,0],[side*.35,16+rise,reach*.36],
      [side*.9,16+rise*.6,reach*.88],[side,16-drop*.22,reach],[side*.73,15-drop,reach+1]]
      .map(v=>new T.Vector3(...v)))
    const count=drop>20?12:7
    let prev=path.getPoint(0)
    for(let i=1;i<=count;i++){
      const point=path.getPointAt(i/count)
      rod(p,'matte',0x616229,prev.toArray(),point.toArray(),.94-.6*i/count)
      prev=point
      const dir=i%2?1:-1
      const tip=point.clone().add(new T.Vector3(dir*(3+2*rng()),2+rng()*2,rng()*3))
      rod(p,'matte',0x717335,point.toArray(),tip.toArray(),.38)
      const size=(10+rng()*7)*(1-.27*i/count)
      piece(p,leaf,'foliage',tones[Math.floor(rng()*tones.length)],tip.x,tip.y,tip.z,
        size*.94,size,size,-.27-rng()*.98,dir*rng()*.95,dir*(.25+rng()*.93))
    }
  }
}
