# 雾松庄园 Windows x64 离线试玩

此目录只构建 Electron 原型。请从 [UE 原生 PC 主线](../docs/requests/原生PC主线.md)核对 Win64 工程、独立存档和验收结果。同名的 Pineveil.exe 要按构建目录区分。

完整保留构建目录，双击 `Pineveil.exe`。F11 切换全屏，关闭游戏窗口即退出。第一次运行会在 E 盘创建本机账户的存档、相册与缓存，请确保 E 盘可写。无需安装 Node、启动本机预览服务或登录 Steam。标题页右上角可切换中英文，未翻译的条目沿用中文。

这个包以 Electron 45.2.3 运行现有正篇和 Three.js 场景。它是未签名的本机单人开发包，尚未接入 Steam、联机或 Unreal 正式客户端。不要将本机素材、运行包和存档对外分发。

## 本机数据

- `E:\Pineveil\Windows\<域名-用户名>\Session` 保存本机游戏进度和收藏，`Camera` 保存游戏内拍摄的照片和录像。不同版本使用相同的存档目录。再次启动会切回已有游戏窗口。
- 如需从浏览器原型转入，先在原游戏保存并回到标题。用原来的浏览器及原来的地址打开 [迁移存档](http://127.0.0.1:2050/transfer.html) 导出 JSON。如果原先用 localhost 或其他端口启动，保留原来的主机和端口，只把路径改为 `/transfer.html`。
- 独立包标题页点「迁移存档」，选择刚导出的 JSON，核对自动档、手动档和收藏后导入。已有同名档默认跳过，主动勾选替换时会要求确认，并在替换前备份。备份可在迁移页导出。返回标题后读取。照片和录像保留在各自的相册。

## 本机重新构建

在项目根目录使用 Windows x64、Node 及现有项目依赖。构建时需要造型室已导出的游戏资源和本机 Electron 缓存。可指定 `PINEVEIL_RUNTIME` 为官方 `electron-v45.2.3-win32-x64.zip` 的完整路径。构建器按对应 npm 包的 SHA256 校验该压缩包。

```powershell
$work='E:\temp\Pineveil\Win64'
New-Item -ItemType Directory -Path $work -Force | Out-Null
$env:TEMP=$env:TMP=$env:TMPDIR=$work
$env:NODE_COMPILE_CACHE=Join-Path $work 'node'
node --test desktop/save-exchange.test.mjs
if ($LASTEXITCODE -ne 0) { throw '存档迁移测试失败' }
$output=node desktop/build.mjs
if ($LASTEXITCODE -ne 0) { throw '构建失败' }
$output
node desktop/test.mjs $output[-1]
```

构建仅将需要的运行文件写入 `E:\Pineveil\Builds\Pineveil-<构建编号>`，每次创建新目录。游戏代码和资产在 `resources\app\manor.pak` 内，`manifest.json` 按 URL 索引资源，`checksums.json` 记录游戏文件的摘要。未收录个人相册、游戏存档、头部 DNA 和造型室的私人编辑文件。

测试仅启动上面刚生成的进程，通过回环地址随机调试端口驱动独立隐藏游戏窗口，使用 `E:\temp\Pineveil\Win64\check-<随机编号>` 内的隔离进度与相册。普通启动不启用测试端口，游戏资源和相册请求由进程内部响应。

## 测量已有包的帧间隔

等其他渲染、烘焙和着色器编译任务退出，按上面的 PowerShell 设置 E 盘缓存。将下面的路径替换为待测包目录，不用重新构建。

```powershell
$package='E:\Pineveil\Builds\Pineveil-20261226122124089'
node desktop/test.mjs $package --performance
```

脚本启动该目录的独立 EXE，用新档从标题进入庄园。进入室内后记录 120 个帧间隔，点击四倍速，按 Home 回到主角，滚轮拉远后右键拖到河边，点击河岸地面。实际抵达并停下后再记录 120 个帧间隔。四倍速只改变游戏内时间，测量计时使用实际经过的毫秒。测试窗口隐藏，目标客户区 1440 × 810，设备缩放系数为 1。结果同时记录实际窗口尺寸、画布分辨率、渲染器和开局种子。

**隐藏窗口有可能被限制为每秒一次回调。** 本机即使传入禁用后台节流的参数，且页面报告可见，也实测到这种情况。脚本检测到连续八个间隔均在 975 到 1050 毫秒时会停止，保留 `frames.json` 并标记 `hidden-1hz`。这些数据仅用于判断后台限制，不能用于估计玩家实际帧率。检查 `detached` 数组可确认采样过程中人物与收音机元素是否脱离页面。

出现上述节流时，新包可用 `node desktop/test.mjs $package --performance --offscreen`。核实日志有 `Test compositor 60`。只有隔离测试标识和开关同时存在时才启动 60 Hz 离屏合成，正式窗口不启用。只想在测试包上定位首次拖动卡顿时还可以附加 `--profile-pan`，得到 `survey.cpuprofile`。采样器会产生额外开销，不能拿这次运行作帧率报告。

测试给页面添加独立的 `requestAnimationFrame` 回调和输入监听，读取游戏已写入的主角与收音机位置来判断主角位移、镜头水平移动和抵达河岸。采样期间不替换渲染代码、模拟时钟、修改游戏状态或截屏。回调本身仍有少量开销，结果只代表该环境下这个独立包的回调间隔，不能直接当作显示器呈现帧率或 GPU 耗时。

在终端输出的隔离目录查看 `frames.json` 的原始时间戳。成功抵达后生成 `timing.json`，河岸未采满 120 帧时只汇总实际样本并标记 `complete=false`。主表 `raf` 使用浏览器提供的帧时间戳，`callback` 用回调进入时的 `performance.now()` 复核。平均 FPS 为帧间隔数除以总秒数，p95 为从小到大第 ⌈0.95 × 样本数⌉ 个间隔，最慢帧保留最大值，不剔除长帧。新游戏进入首个室内画面所用时间单独列为 `loadingMs`。

| 分段 | 统计范围 |
| --- | --- |
| indoor、riverside | 入屋、到河边各自起始的 120 个帧间隔 |
| firstOperation、fromInput | 点击四倍速、选定河岸地面前的最后一帧分别至抵达河边，前者包含右键拖动找路 |
| firstSecond | 点击地面前的最后一帧到点击后一秒首次回调 |
| moving、cameraMoving | 玩家位置、镜头水平位置首次变化后分别至抵达河边 |
| yardToBank | 走出室内后至抵达河边，包含院子和林道 |
