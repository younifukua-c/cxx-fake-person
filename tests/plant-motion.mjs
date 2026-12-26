// Exercise the actual wind GLSL numerically, even on a machine where the
// main GPU is busy. No frame readbacks or diagnostic hooks in the game.
import {chromium} from 'playwright-core'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {plantBending} from '../src/render/plant-bending.js'
import {leafField,leafHistory} from '../src/render/leaf-fall.js'

registerHooks({resolve:(id,ctx,next)=>next(id==='/three/three.module.js'?'three':id,ctx)})
const {rainResponse,windField}=await import('../src/render/estate-rain.js')
const out='E:/temp/Pineveil/LivingEstate/wind-probe-'+Date.now()
await mkdir(out,{recursive:true})
Object.assign(process.env,{TEMP:out,TMP:out,TMPDIR:out})
const browser=await chromium.launch({channel:'chrome',headless:true,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-gpu','--disk-cache-dir='+out+'/cache']})
try{
  const page=await browser.newPage()
  const f=leafHistory(),flow={x:.5,y:0}
  for(let i=0;i<=20;i++)f.advance(i/20,{loss:i/20,clock:i},flow)
  const inputs=[['leaf'],['oat'],['outerFir','crown'],['pipLeaf','elm'],['pipLeaf','orchard'],['outerFir']]
  const sources=inputs.map(([kind,stock])=>plantBending(kind,stock))
  const motion=await page.evaluate(({header,sources,history})=>{
    const gl=document.createElement('canvas').getContext('webgl2')
    const shader=(text,type)=>{
      const item=gl.createShader(type)
      gl.shaderSource(item,text)
      gl.compileShader(item)
      if(!gl.getShaderParameter(item,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(item))
      return item
    }
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST)
    const texture=new Float32Array([0,0,0,1])
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST)
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RG32F,1,1,0,gl.RG,gl.FLOAT,new Float32Array([0,.9]))
    gl.activeTexture(gl.TEXTURE0)
    const result=new Float32Array(6)
    gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER,0,gl.createBuffer())
    gl.bufferData(gl.TRANSFORM_FEEDBACK_BUFFER,result.byteLength,gl.DYNAMIC_READ)
    gl.enable(gl.RASTERIZER_DISCARD)
    return sources.map((code,i)=>{
      const prog=gl.createProgram()
      gl.attachShader(prog,shader(`#version 300 es
        precision highp float;
        #define varying out
        #define texture2D texture
        ${header}
        out vec3 at;
        vec3 pushAside(vec2 p,float h){return vec3(0.);}
        void main(){
          vec2 yardOffset=vec2(0.);
          float yardLevel=0.;
          vec4 leafBase=vec4(0.,${i===2?'320./24.':'0.'},0.,1.);
          vec3 leafCenter=leafBase.xyz+vec3(0.,.08,.58);
          mat4 instanceMatrix=mat4(1.);
          mat4 basis=mat4(1.);
          basis[1].y=${i===5?'500.':'24.'};
          basis[2].z=22.;
          basis[3].y=${i<=2?'0.':'320.'};
          vec3 position=vec3(0.,.68,1.)*float(gl_VertexID)+leafBase.xyz;
          vec3 world=(basis*vec4(position,1.)).xyz;
          vec2 land=world.xz;
          ${code}
          at=world+offset;
          gl_Position=vec4(at,1.);
        }`,gl.VERTEX_SHADER))
      gl.attachShader(prog,shader('#version 300 es\nprecision highp float;out vec4 col;void main(){col=vec4(1.);}',gl.FRAGMENT_SHADER))
      gl.transformFeedbackVaryings(prog,['at'],gl.INTERLEAVED_ATTRIBS)
      gl.linkProgram(prog)
      if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog))
      gl.useProgram(prog)
      const loc=name=>gl.getUniformLocation(prog,name)
      gl.uniform1i(loc('rainLoad'),1)
      texture[1]=[12.72,12,321.92,321.92,321.92,320][i]
      texture[2]=i===1?22*.78:12.76
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,1,1,0,gl.RGBA,gl.FLOAT,texture)
      function frame(t,wind=0,rain=0,loss=0,recent=false,water=0){
        gl.uniform1f(loc('leafWater'),water)
        gl.uniform1f(loc('leafPressure'),water*rain)
        gl.uniform1f(loc('recentShower'),water)
        gl.uniform1f(loc('windTime'),t)
        gl.uniform2f(loc('windVector'),wind,0)
        gl.uniform1f(loc('wet'),rain)
        gl.uniform1f(loc('leafLoss'),loss)
        gl.uniform1f(loc('leafCycle'),.315)
        const trace=history.map((v,k)=>recent?(k%4===2?v*recent:v):k%4?0:loss)
        gl.uniform4fv(loc('leafHistory[0]'),trace)
        gl.beginTransformFeedback(gl.POINTS)
        gl.drawArrays(gl.POINTS,0,2)
        gl.endTransformFeedback()
        gl.getBufferSubData(gl.TRANSFORM_FEEDBACK_BUFFER,0,result)
        if(gl.getError()!==gl.NO_ERROR)throw Error('GL error')
        return [...result]
      }
      return {calm:frame(0),later:frame(3),gust:frame(1,.84),reverse:frame(1,-.84),
        tap:frame(1.065,0,1),rebound:frame(1.36,0,1),dry:frame(5.2,0,1),
        storm:frame(1.065,0,1,0,false,1),after:frame(2.2,0,0,0,false,.83),
        falling:frame(1,0,0,1,1),flipped:frame(1,0,0,1,-1),winter:frame(2,0,0,1)}
    })
  },{header:windField+rainResponse+leafField,sources,history:[...f.uniforms.leafHistory.value]})
  for(const [i,track] of motion.entries()){
    const [kind,stock]=inputs[i]
    const {calm,later,gust,reverse,tap,rebound,dry,falling,winter}=track
    console.log(kind,stock??'',JSON.stringify({calm,gust,tap,falling,winter}))
    assert.deepEqual(later,calm)
    assert.deepEqual(dry,calm)
    if(i<2){
      assert.deepEqual(gust.slice(0,3),calm.slice(0,3))
      assert.ok(tap[4]<rebound[4]&&rebound[4]<calm[4])
    }
    assert.ok(gust[3]>calm[3]&&reverse[3]<calm[3])
    if(stock){
      assert.ok(tap[4]<rebound[4]&&rebound[4]<calm[4])
      assert.deepEqual(winter.slice(0,3),winter.slice(3))
      // A tumbling blade may briefly move against the wind. Compare the
      // same instant with a reversed history to isolate the advection.
      assert.ok(falling[1]<calm[1]&&falling[0]>track.flipped[0])
    }else assert.deepEqual(winter,calm)
    if(i<2||stock)assert.ok(track.storm[4]<tap[4]&&track.after[4]<calm[4]&&track.after[4]>track.storm[4])
  }
}finally{await browser.close()}
