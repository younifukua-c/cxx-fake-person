# 雾松庄园原生 PC 主线

## 需求与范围

本轮来自项目统筹会话 `6b2a7951-0914-83ec-bd6b-72a8e8a331b3` 的 11:05 方向纠正，定位为「P0 用户最新明确方向，立即转主线」。下句为统筹会话的原始转交内容，未将转述当作玩家逐字发言。

> 用户要求将真正原生UE PC作为最终主线，网页仅保留为玩法/逻辑/资产原型，不能继续把Web打磨当Steam成品。

> 首先落实最小可玩UE原生闭环：从标题/进入游戏到庄园内外自由移动、跨门、观察父亲不中断其生活且主角可移动、正常日常物件拿放交互、独立测试存档和读档，要求是真正UE runtime交互，不是展示关卡预录动画或Electron包。

沿用玩家对房门「如果门关着可以再门把手哪里滴出现开门点击开门然后进去」、对拿杯「不要搞连贯动作,就是取杯子」的操作要求。观察时保留行走的原型基线在 `2b13cc9`，摄影基线在 `cc5b4d1`。不改动已有网页、人物源件、手动存档、素材导入结果和其他人的暂存。没有 Steam 发布、商店接入或购买步骤。

## 各入口的真实用途

| 入口 | 现状 |
| --- | --- |
| Windows C++ 游戏目标 Pineveil | UE 5.9 Game 目标，默认地图为 /Game/Pineveil/Daily/Dusk。开发中的玩法源码以 C++ 运行，游戏不启动 Python、Node、浏览器或 Electron。尚未编译出可分发的客户端。 |
| Dusk、Dining | Dusk 有室内、门廊、庭院、井和铁门。Dining 保留早期餐厅校正。旧的 ue-daily 脚本通过 Node 计算一名角色的日常动作，仍可单独研究。 |
| Manor、Walk | 初期美术地图与带手动镜头和取杯演示的独立样段。原始包都保留。 |
| desktop 与浏览器 | 玩法、剧情、交互和视觉参考。Electron 中的同名 exe 没有链接这个 UE 目标。 |

## 原生实现

游戏目标从 `Unreal/Source/Pineveil.Target.cs` 进入。只在 Game 目标装入 C++ 模块，保留纯内容编辑器和原有独立地图检查。开发测试要指定 Win64 Game，编辑器直接加载 Dusk 不能等同于启动此客户端。

- 游戏状态拥有独立的主角、父亲、门和一只搪瓷杯。移动使用厘米坐标，按实走距离采样步态并抵消素材里的根位移。日程由父亲的当前位置和停留时间推进。镜头不创建新角色。
- 正门可动扇的中心在 (1097,1326) cm，旧投影门户的位置在台阶。通行检查覆盖整段路径，防止短采样漏过桌椅和台阶交界。原生第一段只标定餐桌、客厅通道、门廊、井边和铁门。卧室、其他房间和远端庄园仍待标定。
- 观察只改变视线，另选跟随才请求路线。手动移动会取消跟随并保持视线。跨门暂时失去目标时保留上次视线，随后回主角。门关闭时不隔门发起跟随。门扇接触和遮挡还需画面确认。
- 标题、移动和存读由 PlayerController 与 HUD 接收。Enter 进入，鼠标点地行走，WASD 或按住左下方向区移动。点父亲或按 O 观察，观察中再点父亲或按 F 跟随。Esc 解除观察或回到标题，标题再进入恢复未离开的现场。Q、R 转向，Home 复位，滚轮以光标位置缩放。
- 点门把手只操作门，再点地过门。点桌边杯子拿取，点桌面原位放回，右键选择可达的地面放下。G 操作杯子，E 操作门。新指令会中断先前未完成的动作。接水、喝水、投掷和水迹尚未迁入。
- F5 和 F9 保存和读取原生槽 Pineveil_PC_01。开发验证用独立 UserDir 和 Pineveil_QA_01。存档保存位置、朝向、旅程、停留、杯子归属、门和日历。读取同时校验格式、校验和、落脚和范围，放弃未完成的输入。网页存档不互读。日历按旧规则的 10 月 1 日 09:00、365 日和每秒 1.5 游戏分钟运行，尚未接天气与收支。

## 逐项迁移与回归基线

本轮定位为统筹会话 `6b2a7951-0914-83ec-bd6b-72a8e8a331b3` 在 4beb589 之后转交的 P0-1 至 P0-5。原始转交要求为「先保留未迁功能与回归基线，按实际引用确认原生/构建/迁移全部无用且可追溯的旧代码工具依赖才可小范围移除，原生发行包绝不带Electron、Three、网页服务器」。禁止删减未迁的原型操作。推进顺序为可玩与连续性、家庭生活、生产生存、环境与剧情。角色组可并行交付，但不替代整体验收。

下表的文件均相对 `tests/`。网页列是可回放的参照，不代表每项已通过本轮测试。「规则」指逻辑独立执行，「地图」指未烘焙 Dusk 无画面联测，「源码」表示未构建验证。整表尚无 Win64 包实机通过项。

| 原型行为与参照用例 | UE 覆盖 | 进入下一步的验收条件 |
| --- | --- | --- |
| 启动、中文英文、菜单和加载进度 · menu-language.test.mjs、estate-loading.test.mjs | 中文标题源码 | 两种语言从标题、读档、返回到退出；冷暖启动分开计时，中文字体和 8K 布局实看 |
| 斜俯视、点地、转向复位、滚轮光标锚定 · plan-camera.test.mjs、manual-walk.test.mjs | 键鼠及左下方向区源码，移动规则、地图 | 换方向后指针与走向一致，移过底栏不转镜头，遮挡中转向能恢复 |
| 侧身、家具、翻越、卧室与卫浴、门 · furniture.mjs、bedroom-passages.test.mjs、walk-plane.test.mjs | 规则和地图仅覆盖桌边到铁门的部分通道 | 关门阻挡、把手开门、反向通行；替换走道，验证所有房间、家具动态变化、跨障和双向避让 |
| 观察父亲、走动、跟随、退出 · native-watch.mjs、watch-route.test.mjs、watch-pad.test.mjs | 规则及地图；短时遮挡镜头为源码 | 同种子有无观察日程一致，跟随跨门后手动改向，松开不自动追，退出后回主角。打包后用真实鼠标和左下方向区复查 |
| 访客身份、手指、背包夹层与交接 · inspection.mjs、inspection-handoff.test.mjs | 未迁。父子外形共用 Table | 人物组给出独立资产，日常、近看、复查同一身份，观察和切镜不改变散点或提前解锁证物 |
| 日历时钟、跨年与衰老 · estate-calendar.test.mjs、life-years.test.mjs、skin-years.test.mjs | 日期、时钟、日长规则，日照绑定源码；无年龄变化 | 1/62/93/366/3651 日、暂停、慢帧和存读一致；年龄体能、头发、皮肤、体态连续 |
| 家务、备餐、上桌与洗碗 · housekeeping.test.mjs、life.test.mjs、household.mjs | 父亲六站巡行，其他未迁 | 三次巡查各三站，扫拖扫归架、三餐真实收碗，急事可中断，不用传送补做 |
| 饮水、口渴、饥饱、疲劳、排泄和睡眠 · body-needs.test.mjs、water-life.test.mjs、night-routine.test.mjs | 未迁 | 没有动作就不扣物、不补餐、不恢复睡眠；床外跨夜不换位置，人物有自主优先级 |
| 物品在手、桌上、地上、取放中断 · hand-placement.test.mjs、native-cup.mjs、native-cup-ground.mjs | 一只杯的规则与快照；三维握杯源码 | 逐帧核对同一物件移动、不复制，桌面落地、转向、收回和持物读档 |
| 取水、饮用、投掷、洒水与湿地 · cup-sources.test.mjs、cup-spill.test.mjs、cup-ground.test.mjs | 未迁 | 多水源、空满杯、数种地面、干湿持续与重启一致 |
| 树木、草、捡叶、工具和攀爬 · tree-climb.test.mjs、tree-work.test.mjs、leaf-gather.test.mjs、held-plant.test.mjs | 未迁 | 只按手中物及目标提供图标，是否攀得动、坠落、草木来源和食用后果可复演 |
| 门铃、隔墙音量、近旁对话 · gate-sound.test.mjs、room-acoustics.test.mjs、room-audio.mjs | 未迁 | 距离、门材质和关门衰减；无倒计时和反复提示，人物说完可自主走开 |
| 剧情、口供、判别、留宿与拒绝 · campaign.mjs、incidents.mjs、guest-freedom.test.mjs | 未迁 | 同种子录制进门与拒绝两条路线，核对观察、证词、复问与记忆 |
| 物资、生产、取暖与薪柴 · hearth-fuel.test.mjs、workday-route.mjs、reserve-route.mjs | 未迁 | 从起床走到工位，按动作耗时，核冬季停产、补饲、缺水和燃料维护 |
| 十年拒客经营 · household-reserves.test.mjs、reserve-walk.mjs | 只有日历演进 | 复跑原型账目并在实际日程上验证食水缓冲、劳动和休整。十年账面和完整游玩分开报告 |
| 季节、天气、畜牧、林地生态 · animal-needs.test.mjs、canopy-weather.test.mjs、foot-plants.test.mjs、plant-recovery.test.mjs | 季节太阳弧规则；天气与生态未迁 | 春夏秋冬、雨滴、踩压恢复、栽培与动物行动，不能由日期变化代替 |
| 相机拍摄、补光、全画面录像 · field-camera-play.mjs、native-finder.mjs、native-present.mjs | F10 游戏全视口截图源码；设备及录像未迁 | 要求完整视口、音画、HUD、连续转向、拍照中录像、停止、回看与解码。禁止把小取景器或截图冒充录像 |
| 旧档、独立槽、恢复 · legacy-saves.mjs、campaign.test.mjs、seat-rest-save.test.mjs | V1 快照规则及地图；槽和双进程验证源码 | 独立 QA 存档，完整重启比较状态，再操作一次。网页档保留原位，不宣称互通；版本增加时留存旧样本 |
| 室内外、背景美术和光影 · visual-standard.test.mjs、furniture-scale.test.mjs | Dusk、22 个表面资源已核对；原生画面待测 | 检查人物脚底与接触、门扇、屋顶、树、窗和屋内外转向，按实际加载和帧画面验证 |
| 输入反馈、画面连续性与性能 · native-cost.mjs、estate-frame-cost.mjs | Win64 离屏采样源码 | 同机走动、遮挡、开门、转向、雨天、持杯与全局录像。记录冷暖加载、输入至画面、原生分辨率、采样率、FPS、P95/P99、最长帧、显存和卡顿原因 |

上一轮网页家务失败发生在并行工作树。原计划最长两小时的午晚餐准备叠加真实饮水、如厕和绕行，占满了清洁时段。原型中按可上岗的烹饪熟练度减少午晚餐额外准备时间，保留 40 分钟下限和早餐时长，沿用已生成的旧档菜单。需求、用餐、步速与原断言未放宽。该改动不代表 UE 已迁家务。

## 按顺序验证

在仓库根目录使用以下命令。项目后台队列负责同其他规则测试串行，工具默认使用 E 盘的 UE 5.9 和 D 盘已有的 LLVM。每次生成独立 E 盘目录，不使用现有玩家配置。构建和打包前先验 SDK，缺少工具时不会自动安装。

```powershell
node tools/native-queue.mjs Roots
node tools/native-queue.mjs Rules
node tools/native-queue.mjs Map
node tools/native-queue.mjs Contract
node tools/native-queue.mjs Sdk
node tools/native-queue.mjs Build
node tools/native-queue.mjs Package
```

只在 Package 成功后对该次输出的 Archive/Windows 路径运行 `node tools/native-queue.mjs Verify -Package <目录>`。该操作要求独立 Development 包，离屏按键测试、固定 7680×4320、两级比例 100%、动态分辨率关闭。首次启动记录标题、取杯、门廊和回屋图及帧时间。进程退出后，再用同一隔离目录启动第二个进程，对比读回前后的规则快照校验值，验证放杯并记录标题与恢复图。首次与重启各记标题就绪耗时。首次启动仍可能命中操作系统缓存，不等于清空缓存的冷启动。按键测试不等同于玩家的鼠标操作，还需逐项核对滚轮锚点、门把手、左下行走、画面遮挡和持杯接触。

## 第一轮验证（4beb589）

- UE 5.9.0 CL 61469031，未烘焙 Dusk 无画面检查读取 146 个 Actor、手和杯骨骼、杯子材质槽 8–11、桌椅和门廊范围。记录 Map-fd2b2a2253304e0ea611fcbd8cd91f17。
- 规则由 Clang 20.1.5 编译、LLVM 执行。覆盖初始标题态、门关闭时阻挡、取放中断、往返、存档状态和损坏数据、跨日和周年，20、60、100 Hz 逐步对照父亲日程。100 ms 步长先拿杯再存读曾让父亲卡在台阶，已改成精确区间覆盖，加入连续 1800 步回程间距检查。临近午夜时分钟小数可能进位，存档后无法读取。复现后将小数限制在原分钟内，并验证次日能正常开始。记录 Rules-d2f30fb5ef1741c4976415ad43ae2a13。
- Contract 用同一套 C++ 规则编译独立测试 DLL。UE 的 Python 测试夹具在未烘焙 Dusk 内驱动两具已有骨架，复用 Table_Cup 作为第二个人体。该测试不画图，88 字节状态快照只写测试目录。它不启动成品 PlayerController、第三个杯子网格、HUD 或 UE 存档系统，步数不等于渲染帧数。
- 最后一次 Contract-6edf2bc2adec4d3186d00dc3c8db7513 在取杯、存档、放回、读档、观察中手动走动后，又跟随了 1800 步，步长为 0.1 秒。两人均跨门后回屋，主角累计路程 68.82 米，父亲 78.75 米，跟随段采样到的最近脚点间距 44.86 厘米。复核数据在 E 盘 `temp/Pineveil/NativePC` 对应测试目录内的 `scene.json`。
- 检查时禁用编辑器 MetaHumanCharacter 插件，资产注册表提示三份 MH 人物源件版本无法识别。Dusk 使用的 Table 骨架已读到，此结果不能证明新人物可打包。人物源件及其装配由人物组单独验证。
- 工程、资产、视觉标准及维护专项 14 项通过。网页原型全量回归在并行工作区仍有一项家务失败、手持相机指位一项跳过。只读加载 cc5b4d1 的旧版脚本对照，家务该项通过。本轮没有修改网页玩法。
- 本机 UnrealBuildTool 报 Win64 INVALID，Windows Kits 只有目录登记，缺有效 SDK 和 MSVC C++ 工具链。所装引擎的 Windows_SDK.json 规定 SDK 最低 10.0.22621.0，推荐 10.0.26100.0。记录 Sdk-786e4a663b8c49ea91c3a8433a1a1127。未改变系统配置。现有另一台测试机只授权已有 Node 和浏览器队列，未把它用作通用远程桌面或 UE 构建机。
- 缺 UHT、UE 模块编译、Cook、独立 exe、实际玩家输入和 8K 画面、帧时间。历史 UE 静帧、网页的帧率和旧 Walk 都不能替代这些结果。主角暂沿用 Dusk 的同一皮肤作动作代理。两人造型、指尖、握把、门扇、脚底和转向镜头均待逐帧验收。
- 下一阶段按实机可玩性依次接入人物组提供的独立骨架与服装、正式家庭日程与需求、饮水和粮食等经营、气候和植被、动物、相机与完整录像、来客剧情、语言与完整面板。每项都应复查正常输入、中断、保存和恢复。原型仍保留作对照。

## 第二轮验证与清理范围

- 时钟回归见 `Rules-aec22dc61def4fb98ce930bd43d6cc4f` 第 27 行。40 秒分为 50 帧，每帧 0.8 秒，旧逻辑只计 25 秒，即 37.5 游戏分钟。本机 UE 的 BaseGame.ini 还将普通世界增量限制为 0.4 秒。改用世界记录的实际帧时，仅在游戏进行且未暂停时传入，按不超过 1/90 秒的步幅消费全部时长。固定整步等待的试验方案曾超过原位移上限，已改为当帧处理尾数。
- `Rules-5fa87fd51040406bbffd0e9c9744f1ac` 通过 40 秒到 10:00、与 60 Hz 日程对照、暂停不补跑、960 秒跨日、午夜存读、未知版本拒绝和季节日长。日照读取同一时刻，灯光效果尚待实机验证。
- `Contract-1f11f6ddc0d34f58a1d28b0118dafe74` 的 Dusk 有 146 个 Actor、104 条直接包引用。地板、前墙、门廊、餐桌、沙发组件均启用查询和物理碰撞。仅核对组件选项，未证明碰撞体形状准确。当前世界没有搜到 NavMesh 或 Navigation 类 Actor。两人跟随 1800 步后均已出入，最近脚点距离 44.90 厘米，仍用旧人体代理，无画面。
- 地图直接引用 Table 和 Table_Anim，未直接引用 Masters8K 和门的两种基础形体。移除三个宽泛的强制 Cook 目录。打包必须走上面的 Package 命令，由本机 UE 5.9 CookCommandlet 支持的 `-PackageListFile` 指定 22 个 M_ 材质、1 个剪辑和 Cube、Sphere，并交给 UE 收集传递依赖。清单已在 `Roots-0dac110db52e41469547f048b7b73729/packages.txt` 核到文件，未实测 Cook。工程禁用默认支持 Win64 的 AndroidFileServer 并删除该项目的无用配置。未删资产、依赖库或其他项目代码，旧设置可追溯至 4beb589。
- F10 调用 UE 全游戏视口截图，包含 UI。UE 5.9 本机 `GameplayMediaEncoder.cpp` 第 207–223 行只接受 720 或 1080 行，不能用于交付原生 8K 全画面录像。旧版录像和解码对照保留在 cc5b4d1。未启用会改变 Windows 截录能力的接口。
- `Sdk-7581489d69a8494c97aa622e73aaad5b/Logs/sdk.log` 仍报 Win64 INVALID。缺具备兼容 Windows SDK、MSVC x64 和 UE 5.9 的获准隔离构建机。未安装任何组件。当前 Node 与浏览器队列不能交互启动 Win64 EXE，也没有给 Dot 的独立玩家入口。最小可行路径是由已获准的 UE 构建环境执行 Build 和 Package 后交付隔离 Development 包，先通过 Verify，再在获准的独立 Windows 测试会话用独立 UserDir 和 SaveToUserDir 逐步操作，无需访问玩家桌面或开网络端口。

### 回归与下次实机复核

- 本轮工作树 `npm test` 远端 468 项、本机 1114 项通过，合计 1582 项，零失败。唯一跳过项依赖真实手网格。指定已有的 `WRIST_MESH=E:/temp/Pineveil/Studio/wrist.json` 后单独运行 `npm run test:quiet -- tests/plan-player-hands.test.mjs` 为 11/11，含握持相机。该结果属于网页原型。
- 通过只读 Git 对象逐模块加载本轮候选版本，排除并行的原型改动，复测家务、多日生活、十年储备、日历、工程和视觉基准 37/37。完整日志在第二轮 Contract 的 Logs 目录，文件为 guardrails-all.log 和 guardrails-delivery.log。
- Verify 会检查散装文件和 UnrealPak 可读取的 pak、utoc 目录，遇到原型依赖、网页服务、测试脚本或不可读清单则终止。本次只核对脚本语法、典型文件名及实际资源输入，没有生成或检查真实发行包。
- 后续人工复验须用独立 Windows 测试账号及空白 QA 目录。由获准的试玩者在该会话启动归档内的 `Pineveil/Binaries/Win64/Pineveil.exe`，带 `-SaveToUserDir -UserDir=E:/temp/Pineveil/NativePC/独立空目录/ -ResX=7680 -ResY=4320 -ForceRes`，每位玩家使用自己的路径。依次按 Enter、点击杯子、观察父亲、用左下方向区移动、F 跟随、过门、手动改向、Esc 解除、F10 取图、F5 保存。完全退出后使用同一路径再启，按 F9 验时刻、门和持物，再把杯子放回。不能使用开发自动输入标记来代替人工复验。
