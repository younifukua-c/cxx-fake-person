import assert from 'node:assert/strict'
import {test} from 'node:test'
import {daylight} from '../src/core/sunlight.js'
import {dateOn} from '../src/core/estate-calendar.js'
import {setEnvironment} from '../src/core/environment-preview.js'
import {estateSight,fillSight,lightLevel} from '../src/render/sight.js'
import {W} from '../src/render/lens.js'

function veil(day,minute,zone='hall',override){
  const s={day,minute,life:{followCalendar:true},weather:{id:'clear'},seed:0}
  if(override!==undefined)setEnvironment(s,'light',override)
  const sun=daylight(s,{season:dateOn(day).season,rain:false,intensity:0})
  const level=lightLevel(s)
  return width=>estateSight(level,width,zone,sun.level)
}

// Sample the same floor position behind the player at three zoom levels.
function sample(veil,width,gaze){
  const cols=80,rows=12,data=new Uint8ClampedArray(cols*rows*4)
  const player={x:width/2,y:144,gaze}
  fillSight(data,cols,rows,player,veil(width),width,120)
  const column=Math.round((player.x-410)*cols/width)
  return data[(6*cols+column)*4+3]
}

test('清晨厨房和深夜室内仍能分辨视野边缘，转头后恢复原本受光',()=>{
  for(const day of [4,62]){
    for(const minute of [325,1390]){
      const interior=veil(day,minute)
      const yard=veil(day,minute,'yard')
      const opacity=sample(interior,W,0)
      assert.ok(opacity>=50&&opacity<=64)
      for(const width of [W*.75,W,W*1.9]){
        assert.ok(Math.abs(sample(interior,width,0)-opacity)<=1)
        assert.equal(sample(interior,width,Math.PI),0)
        assert.ok(sample(yard,width,0)>150)
        assert.equal(yard(width),estateSight(lightLevel({minute}),width))
      }
    }
  }
})

test('全年四季室内逐分钟亮度衔接，日间和户外维持原强度',()=>{
  for(const day of [4,62,180,270]){
    let prior=veil(day,0)(W)
    for(let minute=1;minute<=1440;minute++){
      const current=veil(day,minute)(W)
      assert.ok(Math.abs(current-prior)*218<4,day+'/'+minute)
      prior=current
    }
    assert.equal(veil(day,720)(W),estateSight(lightLevel({minute:720}),W))
  }
  assert.equal(veil(62,325,'hall',100)(W),veil(62,720)(W))
  assert.equal(veil(62,720,'hall',0)(W),veil(62,1390)(W))
  assert.equal(estateSight(0,W,'hall',0),0)
})
