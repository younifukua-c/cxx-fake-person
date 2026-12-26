import test from 'node:test'
import assert from 'node:assert/strict'
import {perception} from '../src/core/senses.js'
import {fillSight} from '../src/render/sight.js'
import {W,H} from '../src/render/lens.js'
import {estateBounds} from '../src/core/property-space.js'

test('正篇长林道与单夜视野逐像素一致，移镜后没有上次视野残影',()=>{
  const cols=190,rows=108
  const rgba=new Uint8ClampedArray(cols*rows*4)
  const level=.413
  for(const [width,height] of [[W,H],[estateBounds.width,estateBounds.height]]){
    for(const [x,y,sight,alert] of [[0,0,0,40],[width-1,height-1,90,70],[width*.56,301,50,50],[430,590,5,110]]){
      const p={x,y,nature:{sight,alert,field:68},condition:.48,gaze:-.73}
      fillSight(rgba,cols,rows,p,level,width,height)
      for(let i=0;i<cols*rows;i++){
        const pt={x:(i%cols)*width/cols,y:Math.floor(i/cols)*height/rows+84}
        const expected=Math.floor((1-perception(p,pt,true))*level*(width>W?181:218))
        assert.equal(rgba[i*4+3],expected)
      }
    }
  }
})
