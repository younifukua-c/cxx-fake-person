import * as T from '/three/three.module.js'
import {furniture} from '../core/furniture.js'
import {mainPassage,sparePassage} from '../core/bedroom-passages.js'
import {ceilingHeight} from './eye-enclosure.js'
import {ground} from './estate-craft.js'

// Positions are floor coordinates. The table has a long suspension over
// fixed furniture. Hallways and beds use short semi-flush fittings.
const fixtures=[
  ['dining',furniture.dining.origin,261,1.17,68400,428,['Hearth room',541,130,-16,true]],
  ['lounge',[495,646],302,1.21,84600,523,[mainPassage.name,-74,129,-14,true]],
  ['kitchen',[771,253],307,.98,72600,436,['Scullery',238,129,1]],
  ['entry',[1448,729],310,.94,52400,376,['Porch threshold',96,129,-19,true]],
  ['family',[311,390],317,.91,47300,390,[mainPassage.name,-74,129,14]],
  ['twin',[1231,238],317,.91,45500,375,[sparePassage.name,106,129,-14,true]]
]

function turned(points){
  // A lathe's outside is on the right of the profile travelling up the
  // centre line. Trace the underside of the ceiling rose first, too.
  if(points[0][1]>points.at(-1)[1])points=points.toReversed()
  return new T.LatheGeometry(points.map(([r,y])=>new T.Vector2(r,y)),48)
}
const shadeProfile=[[.1,-15],[8,-14.5],[13,-13.4],[17,-11.3],[19,-9.6],[20,-7],
  [20,-6],[22,-4],[22.5,-2],[22.4,.7],[21.5,2],[20,3.3],[19,4.3],[18,6.3],
  [16,8],[13,9.3],[10,11],[8,12.6],[7.8,15]]
const capProfile=[[.1,0],[15.5,0],[15.7,-.4],[15.6,-2],[14,-3],[13,-3.3],[11,-5],[8,-6],
  [6,-6],[5,-7.5],[5,-9],[3,-10],[.1,-10]]
const collarProfile=[[.1,21.5],[4,21.5],[4,20],[6.8,19],[7,18],[8,17],[9,16.6],[9,14],[7.8,13],[.1,13]]

export function pendants(a){
  const cap=turned(capProfile),collar=turned(collarProfile),bowl=turned(shadeProfile)
  const ring=new T.TorusGeometry(1,.048,8,48)
  for(const [room,[x,y],h,s,power,reach,mount] of fixtures){
    const id='pendant:'+room
    const base=ground(a.scene,x,y)
    base.name='Pendant '+room
    base.userData.lightId=id
    const glaze=new T.MeshStandardMaterial({color:0xe6e0ca,roughness:.29,metalness:.028,
      emissive:0xffda96,emissiveIntensity:0})
    const opal=new T.Mesh(bowl,glaze)
    opal.name='Opal shade'
    opal.scale.setScalar(s)
    opal.position.y=h
    base.add(opal)
    const bronze=0x805735,brass=0xc39554
    a.piece(base,cap,'brass',bronze,0,ceilingHeight,0,s,1,s)
    a.rod(base,'brass',brass,[0,h+20*s,0],[0,ceilingHeight-7,0],2.35)
    a.piece(base,collar,'brass',brass,0,h,0,s,s,s)
    for(const [radius,at] of [[14,ceilingHeight-2],[4,ceilingHeight-10],[8.9,h+14*s],[19.8,h-6*s]])
      a.piece(base,ring,'brass',bronze,0,at,0,radius*s,radius*s,9*s,Math.PI/2)
    for(const side of [-1,1]){
      a.oval(base,'brass',brass,side*11.7*s,ceilingHeight-5.4,0,1.25,1.25,1.25)
      a.rod(base,'brass',bronze,[side*7*s,h+16*s,0],[side*10*s,h+16*s,0],1.7)
    }
    // The visible opal glass switches with the saved fixture even when
    // the renderer lends its limited light slot to a nearer lamp.
    const lamp=new T.PointLight(0xffdda7,power,reach)
    lamp.position.y=h-7*s
    lamp.userData.id=id
    lamp.userData.wallPlate=mount
    lamp.userData.applyPower=on=>{glaze.emissiveIntensity=on?1.28:0}
    base.add(lamp)
  }
}
