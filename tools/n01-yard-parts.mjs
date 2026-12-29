// Authoring only. Export the existing fittings before any animals are loaded.
// Keep material identities and source axes for review, not guessed kitchen slots.
import * as T from 'three'
import {frontRails,shelter} from '../src/render/estate-byre.js'
import {feedingPlaces} from '../src/render/feed-portions.js'
import {troughSupply} from '../src/render/pen-water.js'
import {gallery,grainBin} from '../src/render/estate-barn-interior.js'
import {finishSurface} from '../src/render/estate-surfaces.js'
import {straw} from '../src/render/estate-textiles.js'
import {drinkingTub} from '../src/core/pen-water.js'

const cm=.8
const axes=({x,y,z})=>[x*cm,z*cm,y*cm]
const origin=part=>axes(part.getWorldPosition(new T.Vector3()))

export function yardParts(craft,save){
  const frame=new T.Group(),leaf=new T.Group(),latch=new T.Group()
  const food=new T.Group(),pipes=new T.Group(),tub=new T.Group(),barn=new T.Group()
  craft.surfaces.straw=straw()
  craft.surfaces.paintedSiding=finishSurface('paint')
  shelter(craft,frame)
  const hinge=axes(new T.Vector3(...frontRails(craft,frame,leaf,latch)))
  feedingPlaces(craft,food)
  tub.position.set(drinkingTub.x,3,drinkingTub.z)
  tub.rotation.y=drinkingTub.turn
  troughSupply(craft,pipes,tub)
  gallery(craft,barn)
  const grain=grainBin(craft,barn)
  craft.flush()

  function required(parent,name){
    const node=parent.getObjectByName(name)
    if(!node)throw Error('Missing source fitting '+name)
    return node
  }
  function take(name,node,extra={},assembly='Paddock'){
    if(node.quaternion.angleTo(new T.Quaternion())>1e-6)throw Error('Review pivot rotation '+name)
    const source={assembly,originCm:origin(node),...extra}
    // baseCm is measured in this node's axes. originCm + baseCm restores
    // the original assembly coordinates of the re-centred, bottom-pivot mesh.
    save(name,node,cm,source)
  }
  const basket=required(food,'Hen nest')
  const eggs=required(basket,'Nest eggs')
  const shells=eggs.children.filter(o=>o.isInstancedMesh)
  if(shells.length!==1||shells[0].count!==4)throw Error('Review individual egg batches')
  shells[0].count=1
  take('Egg',eggs)
  take('Nest',basket)
  const grip=required(pipes,'Trough valve grip')
  take('Tap',grip.parent,{gripCm:origin(grip)})
  take('Channel',required(pipes,'Poultry drinking channel'))
  take('Cistern',required(pipes,'Byre rain cistern'))
  take('Frame',frame)
  take('Wicket',leaf,{hingeCm:hinge})
  take('Latch',latch)
  // These belong to the granary. No grain inventory or fictitious loft
  // in the chicken run, and no feed-bin contents baked into the mesh.
  const bin=grain.parent
  grain.removeFromParent()
  take('FeedBin',bin,{},'Hayloft')
  take('Ladder',required(barn,'Loft ladder'),{},'Hayloft')
}
