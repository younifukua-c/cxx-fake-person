import * as T from '/three/three.module.js'
import {registerWeave} from './garment-surface.js'
import {mesh} from './sculpt.js'

// Follow the nape from centre back to each collar point. Every cross
// section includes the inner stand, rolled ridge, outer fold and turned hem.
// The underside meets the shirt between the clavicle and shoulder.
const sections=[
  [[0,383,-46],[0,419,-42],[0,423,-45],[0,424,-50],[0,419,-58],[0,385,-81],[0,378,-80]],
  [[25,384,-37],[25,418,-35],[27,421,-37],[30,422,-42],[36,415,-50],[44,381,-72],[42,376,-71]],
  [[38,385,-18],[38,413,-15],[41,417,-16],[46,417,-18],[54,410,-23],[71,371,-43],[67,368,-41]],
  [[37,383,11],[40,406,9],[43,409,11],[47,408,13],[53,401,13],[81,365,2],[78,361,1]],
  [[33,374,32],[37,392,35],[40,395,36],[44,393,36],[52,386,36],[81,350,45],[77,347,42]],
  [[28,359,59],[34,373,58],[37,374,59],[40,372,60],[48,365,63],[74,326,78],[71,325,75]],
  [[29,342,73],[32,348,76],[36,350,77],[40,349,78],[46,341,80],[62,307,91],[59,305,88]]
]

export function keeperCollar(coat,fabric){
  const pos=[],uv=[],cut=[],faces=[]
  for(const sign of [-1,1]){
    for(const [row,r] of sections.entries())for(const [col,[x,y,z]] of r.entries()){
      const k=pos.length/3
      pos.push(sign*x,y+sign*row*row*.065,z)
      // A continuous strip of the same garment's rear yoke. Avoid the
      // placket and the skin printed inside the open neck on the front.
      const u=(508+sign*row*6)/627,v=1-(138+col*5.5)/627
      uv.push(u,v)
      cut.push(u,u,1)
      if(row&&col){
        const q=k-r.length
        if(sign>0)faces.push(q-1,q,k-1,q,k,k-1)
        else faces.push(q-1,k-1,q,q,k-1,k)
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setAttribute('tailoring',new T.Float32BufferAttribute(cut,3))
  g.setIndex(faces)
  g.computeVertexNormals()
  registerWeave(g,true,'collar')
  mesh(coat,g,fabric).name='keeper-collar'
}
