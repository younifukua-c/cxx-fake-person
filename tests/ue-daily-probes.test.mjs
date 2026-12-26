import test from 'node:test'
import assert from 'node:assert/strict'
import {statistics,missingSurfaces,runtimeDevice,textureSnapshots} from '../tools/ue-daily-probes.mjs'

test('设备记录使用游戏实际选中的适配器和引擎可用核心数',()=>{
  const log=[
    'LogInit: CPU Page size=4096, Cores=2',
    'LogD3D12RHI: Found D3D12 adapter 0: A',
    'LogD3D12RHI:   Adapter has 128MB of dedicated video memory',
    'LogD3D12RHI: Found D3D12 adapter 1: B',
    'LogD3D12RHI:   Adapter has 7950MB of dedicated video memory',
    'LogD3D12RHI: Chosen D3D12 Adapter Id = 1',
    'LogD3D12RHI: Display: Creating D3D12 RHI with Max Feature Level SM6',
    'LogRHI:             Name: B',
    'LogRHI:   Driver Version: 617.71 (internal:32.0.16.1771)'
  ].join('\r\n')
  const device=runtimeDevice(log)
  assert.equal(device.gpu,'B')
  assert.equal(device.driver,'617.71')
  assert.equal(device.dedicatedMB,7950)
  assert.equal(device.engineCores,2)
  assert.equal(device.rhi,'D3D12 SM6')
  assert.equal(runtimeDevice('').dedicatedMB,undefined)
})

test('日常原帧亮度离散度使用 RGB 三通道，保留纯色与纹理的差别',()=>{
  assert.deepEqual(statistics([40,40,40,40,40,40]),{rgb:[40,40,40],contrast:0})
  assert.deepEqual(statistics([0,0,0,80,80,80]),{rgb:[40,40,40],contrast:40})
})

test('显存驻留逐机位记录，保留原始上限，不把母版误报为实时精度',()=>{
  const line='LogConsoleResponse: 8192,8192,87381,0,2048,2048,5461,PF_BC5,World,/Game/Pineveil/Daily/Masters8K/old_planks_02_nor_gl_8k.old_planks_02_nor_gl_8k,YES,NO,NO,1,14,NO'
  const snapshot=textureSnapshots(['Pineveil texture snapshot daily',line,
    'Pineveil texture snapshot end',line.replaceAll('2048','512'),'Pineveil texture snapshot wide',
    line.replaceAll('2048','1024'),'Pineveil texture snapshot end'].join('\r\n'))
  assert.deepEqual(snapshot.daily.old_planks_02_nor_gl_8k,{max:[8192,8192],current:[2048,2048],kb:5461,format:'PF_BC5',streaming:true})
  assert.deepEqual(snapshot.wide.old_planks_02_nor_gl_8k.current,[1024,1024])
})

test('识别已复现的 8K 冷启动灰材质，区分部分失败和完整失败',()=>{
  // Dusk, same daily camera. Values measured from the approved PNG and
  // check-1798273074241 before six texture builds completed.
  const reference={
    floor:{rgb:[72.66,67.17,60.94],contrast:6},
    tabletop:{rgb:[153.86,105.24,71.28],contrast:19.98},
    shingles:{rgb:[69.86,66.24,61.86],contrast:34.89}
  }
  const cold={
    floor:{rgb:[54.61,63.17,75.73],contrast:6.37},
    tabletop:{rgb:[104.63,96.92,93.07],contrast:6.58},
    shingles:{rgb:[37,40.85,48.44],contrast:18.91}
  }
  assert.deepEqual(missingSurfaces(reference,reference),[])
  assert.deepEqual(missingSurfaces(reference,cold),['floor','tabletop','shingles'])
  assert.deepEqual(missingSurfaces(reference,{...reference,floor:cold.floor}),['floor'])
  assert.deepEqual(missingSurfaces(reference,{...reference,shingles:{...cold.shingles,contrast:35}}),[])
})
