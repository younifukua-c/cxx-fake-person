// All profiles render the same viewport, no dynamic scaling. Diagnostics
// remain reproducible even when the selected texture library changes.
export const profileNames={
  reference:'基准参数档',
  laptop:'省显存测试档',
  history:'TSR 单帧历史实验档',
  shadows:'TAA 与基准阴影池测试档',
  resident:'七组扫描全分辨率驻留 · TAA'
}

export function renderParameters(standard,name){
  const {native,quality,laptopOverrides}=standard
  const pages='r.Shadow.Virtual.MaxPhysicalPages'
  const shadows={...laptopOverrides,[pages]:quality[pages]}
  const overrides={
    reference:{},
    laptop:laptopOverrides,
    history:{'r.TSR.Resurrection':0},
    // The 1024-page diagnostic repeatedly lost shadow pages on the route.
    // Restore the reference pool without also allocating TSR histories.
    shadows,
    // Only in the isolated Dusk study. The automatic streamer requested
    // 64–512 px for 8192 px sources under this orthographic camera.
    resident:{...shadows,'r.TextureStreaming':0}
  }
  if(!Object.hasOwn(overrides,name))throw Error('Unknown daily profile '+name)
  return {...native,...quality,...overrides[name]}
}
