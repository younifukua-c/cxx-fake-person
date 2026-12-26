import {depth} from './country-space.js'
import {walkY,feet} from './walk-plane.js'
import {mainPassage,sparePassage} from './bedroom-passages.js'
import {centimeters} from './home-scale.js'
import {homeWindows} from './home-windows.js'
import {installStations} from './house-stations.js'

const vertical=Math.sqrt(1-depth*depth)
function bedroom(wall,door,wardrobe,table){
  const [x,y,u,v]=wall,yaw=-Math.atan2((v-y)/depth,u-x)
  const c=Math.cos(yaw),s=Math.sin(yaw)
  const foot=(along,out)=>[x+c*along+s*out,y+depth*(c*out-s*along)]
  return {wall,door,wardrobe,table,yaw,foot}
}
export const bedrooms={
  family:bedroom([20,217,504,150],mainPassage,430,340),
  twin:bedroom([920,121,1380,57],sparePassage,412,195)
}
export const mattresses={
  familyBed:{room:'family',axis:209,width:180,tint:0x667462,approach:[428,307]},
  ownBed:{room:'twin',axis:105.5,width:centimeters(84),tint:0x496175,approach:[1169,265]},
  spareBed:{room:'twin',axis:286,width:centimeters(82),tint:0x955340,approach:[1290,246]}
}
export const bedLength=centimeters(200)
export const mattressTop=centimeters(49)
export const bedsideTop=centimeters(50)
export const bedsideLift=bedsideTop-51.5
export const drawerGrip=bedsideLift+35
export const lampDepth=50,lampPullDepth=lampDepth+18
// Persist the original bulb key even when the lamp moves with its cabinet.
export function bedsideLampId(room){
  const {foot,table}=bedrooms[room]
  const [x,y]=foot(table,54)
  return 'lamp:'+ [x,y-91*vertical,91].map(Math.round).join(':')
}
const stand=([x,y])=>[x,walkY(x,y,'hall')]
export const bedroomItems={}
function add(id,room,kind,shape,at,location,h,w,above,below){
  const [x,y]=location
  const mark=[x,y-h*vertical]
  bedroomItems[id]={room,kind,at:stand(at),icon:[shape,'bedroom.'+id,...mark],
    hit:[x-w,mark[1]-above,x+w,mark[1]+below]}
}
for(const [room,{door,foot,table,wardrobe}] of Object.entries(bedrooms)){
  const main=room==='family'
  add(room+'Door',room,'door','door',main?door.point(0,-72):[1057,325],door.point(),114,43,69,66)
  add(room+'Closet',room,'closet','coat',foot(wardrobe-15,main?149:141),foot(wardrobe,94),107,55,86,84)
  const side=foot(table+(main?13:-2),main?140:139)
  add(room+'Light',room,'light','lamp',side,foot(table,lampDepth),bedsideTop+40,19,19,17)
  add(room+'Drawer',room,'drawer','drawer',side,foot(table,75),drawerGrip,25,21,18)
}
installStations(bedroomItems,bedrooms,bedsideTop,drawerGrip)
for(const [id,{room,axis,width,approach}] of Object.entries(mattresses))
  add(id,room,'bed','bed',approach,bedrooms[room].foot(axis,146),mattressTop+7,width*.47,53,55)

for(const {id,point:[x,y],low,high,width,at,facade} of Object.values(homeWindows)){
  // In the indoor cutaway only the near wall's sill remains visible.
  const v=y-vertical*(facade?low:(low+high)/2),w=Math.min(49,width*.36),h=facade?11:34
  bedroomItems[id]={kind:'window',at,icon:['window','window.'+id,x,v],hit:[x-w,v-h,x+w,v+h]}
}

export function bedroomHit(x,y){
  return Object.keys(bedroomItems).find(id=>{
    const [l,t,r,b]=bedroomItems[id].hit
    return x>=l&&x<=r&&y>=t&&y<=b
  })
}
export function otherSide(room,p){
  const {door}=bedrooms[room]
  return stand(door.point(0,door.local(p.x,feet(p))[1]>0?-74:74))
}
