import * as T from '/three/three.module.js'
import {homeWindows} from '../core/home-windows.js'
import {wallHeight} from '../core/home-scale.js'
import {depth} from './estate-craft.js'

// The existing arched gable and the inside landing cannot face the sky.
// Keep the cords and moving sashes at their existing reach. These high
// lights are fixed glazing, unrelated to the lower curtain state.
export const upperLights=Object.values(homeWindows)
  .filter(w=>w.id!=='landingWindow'&&w.id!=='loungeWindow')
  .map(({id,x,width,point,wall,facade})=>({id,x,width,point,wall,facade,low:wallHeight+11,high:wallHeight+60}))

export function fitTransoms(a,parent,x,y,yaw,length,lights,top){
  const c=Math.cos(yaw),s=Math.sin(yaw)
  function beam(kind,color,along,h,out,w,height,thickness){
    a.beam(parent,kind,color,x+c*along+s*out,h,y/depth-s*along+c*out,w,height,thickness,0,yaw)
  }
  function strip(lo,hi,bottom,cap){
    beam('plaster',0xc39b6e,(lo+hi)/2,(bottom+cap)/2,0,hi-lo,cap-bottom,16)
  }
  const pane=a.surfaces.sashPane??new T.MeshStandardMaterial({
    color:0xc9deef,transparent:true,opacity:.14,roughness:.21,side:T.DoubleSide,depthWrite:false})
  let start=-3
  for(const {id,x:mid,width,low,high,facade} of lights){
    const l=mid-width/2,r=mid+width/2,h=(high+low)/2
    strip(start,l,wallHeight-1,top)
    strip(l,r,wallHeight-1,low)
    strip(l,r,high,top)
    start=r
    for(const sign of [-1,1]){
      const end=mid+sign*width/2,rail=sign<0?low:high
      beam('wood',0x684029,end,h,0,9,high-low+9,21)
      beam('wood',0x885637,mid,rail,0,width+16,8,22)
      beam('wood',0xb48356,mid,rail-sign*3,0,width+9,2,24)
      if(facade){
        beam('wood',0xffedc8,end,h,16,9,high-low+9,15)
        beam('wood',0xffedc8,mid,rail,16,width+15,9,15)
      }
    }
    const cols=Math.max(2,Math.round(width/44))
    for(let k=1;k<cols;k++)
      beam('wood',0x91654b,l+width*k/cols,h,0,2.3,high-low,6)
    const glass=new T.Mesh(new T.PlaneGeometry(width-5,high-low-5),pane)
    glass.name=id+' transom'
    glass.position.set(x+c*mid,h,y/depth-s*mid)
    glass.rotation.y=yaw
    parent.add(glass)
  }
  strip(start,length+3,wallHeight-1,top)
}

// Keep the original light anchors alive, disable only the painted sky.
// The actual tree crowns and distant hills have parallax at eye height.
export function clearBackdrop(a){
  const {windowGlass,casement,sashPane}=a.surfaces
  if(windowGlass)windowGlass.visible=false
  for(const {id} of Object.values(homeWindows)){
    const frame=a.scene.getObjectByName(id)
    if(!frame)continue
    frame.traverse(o=>{
      if(!o.isMesh)return
      if(o.material?.name==='Parlour • inner glass'||o.material===windowGlass){
        o.material.visible=false
        o.raycast=()=>{}
      }else if(o.material===casement&&sashPane){
        o.material=sashPane
      }
      if(o.material===sashPane)o.castShadow=false
    })
  }
}
