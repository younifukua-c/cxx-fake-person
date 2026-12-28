# 雾松庄园的 UE 日常预览

这里记录旧版 Walk 预览。新建的 Win64 游戏目标从 Dusk 加载，操作与验证见[原生 PC 主线](../docs/requests/原生PC主线.md)。

本机双击 `Unreal/Pineveil-Preview.cmd`，或者在仓库根目录执行 `./tools/ue-preview.ps1 -Action Open`。此入口需要本机安装在 E 盘的 UE 5.9。启动参数指定独立的 Walk 地图。

这个关卡用于检查家具遮挡、桌面取杯、喝水和放杯。角色动作按 30 Hz 烘焙，进入地图后只播放一次。玩家使用 UE 自带的自由相机，WASD 平移，鼠标调整朝向，Q 和 E 调整高度。这里没有移植网页原型的剧情、交互、存档或联机逻辑。

## 本机验证

已从磁盘重开 Walk，核对 84 件静态网格与 10 个非自动接管镜头。编辑器采样记录的杯底高度从桌面 86.40 厘米抬到 132.32 厘米，最后回到 86.40 厘米。运行时入口和采样均关闭该关卡不兼容的 Nanite 路径，避免出现棋盘占位材质。

单独以 `-game` 在 DX12 下离屏启动并正常退出。实机启动画面见 `E:/temp/Pineveil/ManorLight/Preview/Exports/Play-Tone.png`，仍比编辑器采样亮。分时采样见同目录 `Seat_0.png`、`Seat_535.png`、`Seat_880.png` 与 `Profile.png`。未接管桌面手动操作相机。

当前可用入口依赖 UE 5.9。首次 Cook 在编译全局着色器期间因系统可用内存仅剩 407 MB 被保护任务中止，未产出可独立分发的 UE 运行包。后续 Cook 已调整为两个逻辑核心、单个着色器编译进程、仅 DX12 SM6，尚待复测。等本机有足够空闲内存后再单独验证以下打包步骤。

## 生成预览关卡

从仓库根目录运行以下 PowerShell 命令。先确认 2050 由此仓库的开发服务占用。导出脚本使用独立的无头浏览器读取日常骨骼、皮肤和服饰。

```powershell
$base = 'E:/temp/Pineveil/ManorLight/Preview'
New-Item "$base/Temp" -ItemType Directory -Force | Out-Null
$env:TEMP = $env:TMP = $env:TMPDIR = "$base/Temp"
$env:UE_PINEVEIL_OUTPUT = "$base/Exports"
node tools/estate-father.mjs --table
node tools/estate-father-check.mjs --table
./tools/ue-preview.ps1 -Action BuildMap
```

导出产生 Table.glb、Table.json 和几个角色单独渲染的姿态截图。检查器从 glTF 动画逐帧解算世界变换和鞋底位置，校验握柄误差、接触时长、抬杯高度及放回位置，成功后记录文件摘要。UE 再核对摘要并创建独立资源。原关卡在 E 盘按摘要备份，脚本不会覆盖已存在的 /Game/Pineveil/Preview/Walk。

## 分阶段验收

仅当前一步成功时再启动下一步。每次运行只启动一个阶段，在 E 盘 Preview/Logs 中保留独立日志。离屏启动不会接管桌面，Play 和 CheckPackage 使用固定帧率检查启动及退出，不能作为性能测试。

```powershell
./tools/ue-preview.ps1 -Action Check
./tools/ue-preview.ps1 -Action Play
./tools/ue-preview.ps1 -Action Cook
./tools/ue-preview.ps1 -Action Stage
./tools/ue-preview.ps1 -Action CheckPackage
```

Check 从磁盘重新打开 Walk，确认已有几何体和自由镜头，检查五个时刻的杯子位置。`Seat_*.png` 为 UE 离屏截图，`Table_*.png` 为动作导出预览。Cook 以 Walk 作为目标地图，Stage 尝试利用 UE 随附的 Win64 Development 运行时在 E 盘组装本机样本。只有 CheckPackage 和实机检查通过，才可以将该样本视作可独立启动的 UE 预览。
