// Convert the three verified local UE previews to the game's head space.
// This is an offline art build. No character creation, rolls or game saves.
import {ambient} from './inspection-ao.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
import {deepEqual,ok} from 'node:assert/strict'
const read=path=>JSON.parse(readFileSync(new URL('../'+path+'.json',import.meta.url),'utf8'))
const folder='Unreal/Saved/'
const cast=read(folder+'HouseholdReport')
const write=(key,value)=>writeFileSync(new URL('../public/art/inspect-'+key+'.json',import.meta.url),JSON.stringify(value)+'\n')
const binary=a=>Buffer.from(new Uint16Array(a).buffer).toString('base64')
const output=new Map()
let faces
for(const [role,{asset,landmarks}] of Object.entries(cast)){
  const {model}=read('src/stories/'+role).appearance
  const {points,faces:triangles}=read(folder+asset.split('/').at(-1)+'-preview')
  // UE 5.9 preview LOD0. Keep connected skin and both ocular surfaces.
  // Inner mouth, tear shell and lashes require separate UE materials.
  ok(points.length===33845&&triangles.length===192282,'Verify preview topology')
  const skin=24049,eye=28955,end=30495
  const index=i=>i<skin?i:i>=eye&&i<end?skin+i-eye:-1
  const shell=[],eyes=[]
  for(let k=0;k<triangles.length;k+=3){
    const a=index(triangles[k]),b=index(triangles[k+1]),c=index(triangles[k+2])
    if(a<0&&b<0&&c<0)continue
    ok(Math.min(a,b,c)>=0&&Math.max(a,b,c)<end,'Unexpected component seam')
    const layer=a>=skin?eyes:shell
    layer.push(a,b,c)
  }
  const topology={skin,shell:binary(shell),eyes:binary(eyes)}
  if(faces)ok(faces.shell===topology.shell&&faces.eyes===topology.eyes,'Mismatched head topology')
  faces=topology
  // Check against independent landmark measurements so a neutral template
  // or another person's uncollected transient mesh cannot silently be used.
  const outer=points.slice(0,skin)
  const top=Math.max(...outer.map(v=>v[2]))
  const tip=Math.max(...outer.map(v=>v[1]))
  ok(Math.abs(top-landmarks[60][2])<.35&&Math.abs(tip-landmarks[64][1])<.25,'Mismatched sculpt '+role)
  const bounds=side=>[0,1,2].map(axis=>{
    const vs=points.slice(eye+770*side,eye+770*(side+1)).map(p=>p[axis])
    return (Math.min(...vs)+Math.max(...vs))*.5
  })
  const centers=[bounds(0),bounds(1)]
  const up=(centers[0][2]+centers[1][2])*.5
  const offset=(centers[0][1]+centers[1][1])*.5
  const convert=([x,y,z])=>[x*10.35,83+(z-up)*10.35,62+(y-offset)*10.35].map(n=>Number(n.toFixed(3)))
  const vertices=outer.concat(points.slice(eye,end)).flatMap(convert).map(v=>Math.round(v*100))
  ok(Math.max(...vertices)<32768&&Math.min(...vertices)>-32768)
  ok(!output.has(model),'Duplicate model')
  const geometry=binary(vertices)
  for(const face of output.values())ok(geometry!==face.xyz,'Duplicate head')
  output.set(model,{model,origin:asset.split('/').at(-1),eyes:centers.map(convert),marks:landmarks.map(convert),xyz:geometry,ao:ambient(vertices,shell)})
  console.log(model,role,vertices.length/3,'points',shell.length/3,'skin faces',eyes.length/3,'eye faces')
}
deepEqual([...output.keys()].sort(),['dad','gu','mom'])
write('topology',faces)
for(const [model,data] of output)write(model,data)
