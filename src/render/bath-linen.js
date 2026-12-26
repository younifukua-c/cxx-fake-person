import * as T from '/three/three.module.js'

// Roll one continuous strip. Its rounded selvages turn inwards at the ends
// so a low, close view can see the layers and their compressed dark folds.
function towelRoll(){
  const steps=152,turns=4
  const xyz=[],uv=[],indices=[],dye=[]
  const edge=[
    [0,.55,1],[10,.55,1],[11,.53,.98],[11.1,.51,.42],[11.42,.51,.42],
    [11.52,.53,.95],[12,.54,1],[12.1,.52,.55],[12.25,.52,.55],[12.35,.54,1],
    [14.25,.55,1],[14.58,.58,.95],[14.85,.49,.94],[15,.18,.91],
    [15.02,0,.85],[14.92,-.32,.68],[14.55,-.54,.43],[0,-.54,.44]
  ]
  const section=edge.concat(edge.slice(1,-1).reverse().map(([x,r,k])=>[-x,r,k]))
  const size=section.length
  let bottom=0
  for(let i=0;i<=steps;i++){
    const f=i/steps,theta=2*Math.PI*turns*f-.77
    const end=Math.min(1,(steps-i)/2)
    for(const [j,[x,r,k]] of section.entries()){
      const a=theta+.024*Math.sin(.29*x+f*4)
      const radius=.48+4.67*f+r*(.64+.36*end)+.05*Math.cos(a*3+x*.4)
      const y=.94*radius*Math.sin(a)
      bottom=Math.min(y,bottom)
      xyz.push(x+.12*Math.sin(a*1.1+x*.7),y,radius*Math.cos(a))
      uv.push(x/36,f*f*1.6+f*.28)
      const light=k*(.65+.35*f)*(.78+.22*end)
      dye.push(light,light,light)
      if(i===steps)continue
      const p=i*size+j,q=i*size+(j+1)%size
      indices.push(p,p+size,q,q,p+size,q+size)
    }
  }
  const cloth=new T.BufferGeometry()
  const attr=T.Float32BufferAttribute
  cloth.setAttribute('position',new attr(xyz,3))
  cloth.setAttribute('uv',new attr(uv,2))
  cloth.setAttribute('color',new attr(dye,3))
  cloth.setIndex(indices)
  cloth.translate(0,-bottom,0)
  cloth.computeVertexNormals()
  return cloth
}

export function bathTowels(a,shelf,height){
  const rolls=towelRoll()
  a.surfaces.terry=(a.surfaces.linen??a.surfaces.matte).clone()
  a.surfaces.terry.vertexColors=true
  a.surfaces.terry.side=T.DoubleSide
  for(const side of [-1,1]){
    const x=17+side*.65,z=side*6.12
    a.shade(shelf,x,z,48,18,height+.06)
    a.piece(shelf,rolls,'terry',side<0?0xffeed2:0x94b0a5,x,height,z,1,side<0?1:.96,1,0,side*.015)
  }
}
