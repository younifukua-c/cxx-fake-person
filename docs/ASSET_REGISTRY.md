# 视觉素材与资产登记

## N01 动作来源与上线条件

人物组交给主组的六项输入清单摘要为 `1683e6b7ec52ea1c9ccfd8845585447df87c5af107663fe721b6b8e616fc4ec6`。已核小脚本原件 subject_motion / subject_reach 前缀 e9771e8fef48、e2f41b7a5221，已合并双腕和导入检查。以下大件摘要来自交接，未复核原字节，未授权发布、未随此批上传。

| 本地原件 | 交接 SHA-256 |
|---|---|
| Unreal/MotionSources/AS_MH_ZhouJianshan_chair_layered.json | 0f7226af57c791bd355b6c5e60d7575f17b1f86d2db814ee7c0d96806bedf941 |
| Unreal/WardrobeSources/SK_MH_ZhouJianshan_BlackBoots.glb | 4c58e3a548df4718a14c53d4615ae2190b85899b3eb702ffa128138f15df8f33 |
| Unreal/WardrobeSources/SK_MH_ZhouJianshan_CardiganFit.glb | 40a4bb18b9c44de8a2a44f0a315731970141ed91388002bfa456b2f93c6558c2 |
| Unreal/WardrobeSources/SK_MH_ZhouJianshan_WorkTrousers.glb | cd76e269490036360f3c7bed9fc1590ff74fd6c4694c7d46a9ea9b40b4051d29 |

1. 先在获准工位完成人工权属与姿态审查。开衫 114 仍在试配，裤鞋尺码、本人 WI、唯一 Optimized Actor、批准的基础步态、实际碗取放源和周野本人源均待齐。父亲握持样本只作校准。复用 garments.json 固定尺码与绑定、household.json 的 wardrobe_items、本人 DNA 登记和身体实测关节。禁止为通过检查改授权。登记 DNA 还须与实际导出核对。
2. 试演只写 /Game/Developers/Pineveil/Actions。正式申请只接受 chair_layered 或 reach。按人物在 household.json 的 game_motion 登记 /Game/Pineveil/Actions/角色资产/AS_角色资产_后缀，取放后缀为 reach_ 加源摘要前 12 位，源放在 Unreal/MotionSources 同名 JSON。motion_approvals 下按动作登记 release 为 Steam-Win64、source_sha256、body_dna_sha256、actor、body_mesh、face_mesh、skeleton、wardrobe_items、按类的 clothing_meshes 全对象路径及 clothing_sha256。权属与适配分别用 rights_ref、fit_ref，两项真实编号必须和角色资产、动作及完整源摘要以空格分隔同列在本登记的一行。审核完成前保持缺省拒绝。
3. 经批准的隔离工位用项目现有 -ExecutePythonScript 指向 subject_release.py，传 `-PineveilRole=father -PineveilDaily=chair_layered -PineveilRevision=<完整提交> -PineveilCreateApproved`。全新进程改用 `-PineveilCheckOnly`，回读序列包名、源摘要、提交和项目名。取放另传 reach，逐手校对相对变换。不可重写同名包。仅凭编辑器读回不能进入发行清单。待正式蓝图消费动作后按精确包名进入 Cook 并验包内骨架、压缩曲线、换手、动作中断和物权。当前未扩 Cook、未替换 N01 代理。

- [农土原件与绑定](requests/农土原件与绑定.md)和[草穗原件与绑定](requests/草穗原件与绑定.md)沿用 estate-scan-index.json 中的 Poly Haven CC0 原件。草穗另需 [同源 8K 灰度遮罩](https://dl.polyhaven.org/file/ph-assets/Models/png/8k/grass_medium_01/grass_medium_01_alpha_8k.png)，授权缓存挂在 public/art/estate/detail/grass-alpha.png，5,333,669 字节，登记 SHA-256 为 `6c661131e4cbea2ff7309937b67a380df3f3cc3fa55be3c99d1247f24b6916f9`。仅交接脚本和登记，二进制另需核准。

## 试走原件与正式量体分界

沿用 Preview/Table_9106952c0a25 现有网格与骨架。daily_map.py 核对的四个搪瓷杯材质名由原生端逐档定位。daily_motion.py 与 table_carry.py 是原试走动作的编辑器脚本，保留显式生成开关和已存在目标保护。未执行生成或上传新资源。正式人物由 subject_catalog 逐人登记，subject_binding 复核本人已装配组件。subject_lod 读取真实层级，仅独立试验命令可试减未绑定研究件，保留现有层级、共享设置和布料，未将试算值当作实机统计。

## N01 可操作菜畦待交付

[原件来源、用量与缺口](requests/菜畦操作件核查.md)。保留旧合批和原土材，未导入资产。新组合登记在 `n01_yard.json` 的 cropKit，需 id、已授权 prefab、相对土面左上角 offsetMm 和 yaw。角色和物件相互独立，组件名固定，首标签只给一个 Crop 角色。装配及回读分别由 n01_level 和 n01_check 负责。

| 组件 | 必需的局部事实 |
| --- | --- |
| Crop.Soil | 第二标签为从干到足量的实测毫升，Base 落在 Role.Soil 承托上，Sow 为覆土点。直接子件 Crop.GreenShoot、Crop.TomatoShoot 和带 Fruit0 至 Fruit2 的 Crop.Vine |
| Crop.Tray | 一粒 Crop.Tomato 或 Crop.Greens。可归位子件 Crop.Harvest0，番茄另有 1、2。各自 Stem，番茄材质含 Ripeness。初始归位变换须容纳各份已采物 |
| Crop.Cradle | 子件 Crop.Can 具 Spout、Fill、FillEdge 和第七标签实测容量 ml。Crop.CisternTap 供水件带 Outlet，另一端 Inlet 与已绑定 Pen.Cistern 的 GardenOutlet 在 1 mm 内重合，否则禁止接水 |
| 可拿物 | 一比一网格、Movable、可见性查询碰撞、Grip。第 2 至 6 标签为质量 g、摩擦系数千分数、最大握力 N、握距 mm、身体上实测的握持插槽名。未校准的动作或旧 HUD 倍率不能填值 |

- N01 土面复用 `Unreal/Content/Python/outdoor_assets.py` 从既有 `Masters8K/M_Earth_0` 派生的 `/Game/Pineveil/Outdoors/M_Litter`。材质来源及授权沿用原地材，无新增下载。地图构建时检查 `SurfaceWetness`，由 `n01_level.py` 建无碰撞显示面并保存硬引用。原土面和 Dusk 干材质保留。未交付新二进制包，打包依赖、8K 实际驻留和受光待验。

## 家庭装配接口接收记录

复用既有角色配方、MetaHuman 原生集合、固定尺码及登记的衣服来源。核准的是身份区分与装配脚本的交接范围。服装入选依本人体型、版型、物件和覆盖层决定。不同衣物实例的湿度、重量、耐用度独立。现有测量值和编辑器预设都不能代替本人可发行模型。本批不分发原始身体、扫描、动作或衣物包。周野本人和运行时替换仍缺验收。

## 畜栏与谷仓分件来源

沿用 `tools/n01-furniture.mjs` 离线读源和坐标转换。分件只输出到隔离运行目录，不写入 Content 或替换已认可家具。无新增外部素材。保存每批表面名、线性色、法线、UV、三角形和原型局部 (x,z,y) × 0.8 cm，底部中心取 originCm + baseCm。需按对应原件的表面和来源登记复核实际 UE 材质，不能按家具色号猜测。

- 畜栏源 `estate-byre.js` 分框架、铰接小门和门闩。铰轴来自原转销。原型仍在同父级成批绘制。只取棚与栏，跳过动物加载和牛用干草架。水槽、蓄水罐和阀柄取 `pen-water.js`，空握点仅提供坐标，实体取其上级两根杆。蛋窝和单蛋取 `feed-portions.js`，四颗一批只读第一颗作为单件。
- 谷仓源 `estate-barn-interior.js` 只提取已有粮箱外壳、独立阁楼梯。排除粮堆，保留谷仓坐标，禁止把这些部件当作额外库存或没有承托的攀爬路线。外部料斗、相邻隔栏、蛋架、活动碰撞、UE 材质和单栏装配仍未验收。

## N01 庭院装配准入

`Unreal/Content/Python/n01_yard.json` 的 prefab 现为空。核准后只填项目内蓝图包路径，不带对象后缀。沿用下节唯一 Actor 和组件标签。局部 +Y 朝向住宅，地面基准来自实体 Pen.Frame 的 Ground 插槽。实体 Pen.Nest、Pen.Tray、Pen.Divider、Pen.Channel 各一件。四处可操作网格各自提供 Use 表面和 Stand 落脚插槽，核图从已装配网格取世界变换及眼肩射线。蛋架各槽共用窝内实物源，备用位暂隐藏，不能冒认独立生命。实物支撑、手部握点、门闩活动和动物动作还需同版验证。

- 已查 Estate 的 84 个静态资源名。Paddock 旧导出按整棚合批，可能含静态禽只。Hayloft 旧导出可跳过隐藏的谷仓内部。不能将整棚、整仓或院门当作料斗、隔栏和梯子。
- 原型 `estate-byre.js`、`feed-portions.js`、`pen-water.js`、`estate-barn-interior.js` 可定位棚栏、窝、单蛋、阀柄、谷仓粮箱及梯子。原型单位 8 mm，原窝蛋心约 552 mm，低于现试走臂展可达范围。需有实物承托的调整或本人弯身动作。原料箱没有鸡舍料斗控制机构，梯子须有真实阁楼承托。缺备用隔栏、承蛋架及完整分件验收，未接占位件。
- 沿用户外生态组登记的 FarmHen 及 Bill、Peck、Sip、Roost。已有来源记录，未据文件名判定骨架吻合、动作接触、发行或 Cook 通过。

## N01 单栏装配要求（未入图）

沿用 `n01_assembly.spawn` 的标签次序 `N01 / 唯一持久编号 / Role.Coop`。单栏为一个实际场景 Actor，父级与组件变换来自装配。工作面、蛋架和隔栏须相邻并有真实支撑。暂未验收任何新资产。优先核对环境组 FarmHen 骨架、Bill 及 Peck、Sip、Roost 的来源和同版依赖，现有母鸡探针与奶牛不能作正式地图交付。

|同一 Actor 的组件标签|实际用途与准入|
|---|---|
|`Pen.Hopper`、`Pen.Tap`、`Pen.Gate`|各一件可见的料斗控件、水阀和隔栏门闩。静态网格开启查询，阻挡 Visibility，按真实可碰面承接点击。|
|`Pen.Egg`、`Pen.StoredEgg`|窝内实物一件，蛋架每个可用位置一件同源网格。组件名稳定排序，允许初始 Hidden In Game，保持 Visible 标志。窝内蛋需有查询碰撞。禁止以重合网格扩容。|
|`Pen.Hen`、`Pen.ReserveHen`|各一份有资源的骨骼组件，分别位于主栏和相邻隔栏。新局备用位隐藏表示无库存。可见性只在初始化、整分钟推进、成功操作或载入后更新。|

装配前补充来源、许可证、版本、导入参数、材质、碰撞和包内引用。逐件核对工作高度、身体净空、相邻蛋位、转栏门和前后动作。在这一轮中尚未引入上述组合资产，也没有运行地图探针。

## N01 服装数据交接

当前只接收人物组[独立固定码定义](../Unreal/Content/Python/garments.json)和[试穿计算](../Unreal/Content/Python/subject_sizing.py)。开衫 104、114 来自项目既有试穿样衣的四片截线量测，单位厘米。没有引入新外部素材、许可或模型。量测含褶皱，合身区间、容水、保暖与干燥系数均为游戏估值。两码均为 `fitting_only`，没有核准绑定。不得据此替换正式角色、放大版型或声称已接入游戏穿着。人物组后续选装、源码依赖及 GLB 按各自交接版本另验。

## 首宅陈设 03 · 项目内派生

`tools/n01-furniture.mjs` 读取项目自有 bedroom-furniture.js 与 washroom-fittings.js 的原始局部几何和纹理坐标，沿用项目 0.8 cm 换算。衣柜 1008 × 750.8 × 1880 mm，浴缸本体宽 750、含架宽 766、长 1650 mm。三柜和两缸各共用一种网格。北卧撤掉独立相册柜。桌、显示器、键盘、鼠标、主机、软木板、洗衣机、干衣机和淋浴底盘花洒来自本项目 n01-desk.mjs、n01-equipment.mjs，属新制初版。均无外购或第三方成品。Three 仅是离线几何工具，不进入原生包。

`node tools/native-queue.mjs N01Stock` 在隔离任务目录生成 stock.json，n01_stock.py 通过 UE Geometry Script 和 furniture_parts.py 沿用 Farmhouse_kitchen 的碰撞及构建设置，模板 SHA-256 为 `0778eeb1b4a5da832fbaeadf3b4302a26f254c46faecc0381d7476f29363b31c`。不保留厨房几何，按各件恢复局部坐标、UV、法线与 PineFinish 槽，木面随关卡复用 Masters8K。只发布不存在的 N01_ 派生件，保留原件。两次输出 N01Stock-52e7275343b64b47a54631496b796bb4、N01Stock-5c5f00e2315d443eb9695c84720cf277，见各自 furniture.json。静态网格、独立可操作部件、真实手部接触和昼夜实机验收分开判定。

- N01 R2 采用关卡内的枢轴与旋向标识，首宅图纸运行时依赖仅为 `output/pdf/PV-01-N01-{1,2}.png`。UnrealBuildTool 将两页以 UFS 方式映射到 Plans。纸包位于储藏架，UE 材质、纸页和代理身形沿用主线资产。地图及 28 个摆件实例、15 个灯位详见[已登记实况](../output/pdf/PV-01-N01-scene.json)，当前记录不含人物姿势。

## PV-01 N01 R2

`Unreal/Content/Pineveil/Daily/N01.umap` 为独立地图，沿用项目自有 Estate 和 Daily，引用原网格、原材质槽、Masters8K 与原 Sky。N01_Main_bedroom、N01_Second_bedroom 由 n01_parts.py 对已登记的 Main_bedroom、Second_bedroom 按 fit_bedrooms 的源指纹和连通分件派生，去除共网格的原墙与床旁杂件，保留床品和 UV，同一单人床实例化两次。门窗墙体和细木工按 mm 参数用 UE 基础形状组装。未引入外购或新许可。来源、重建及实测边界见[首宅动线](requests/庄园房屋动线.md)。

- `output/pdf/PV-01-N01-fit.pdf` 从现有 Dusk 的餐桌、四椅、沙发、茶几和书桌测量切片生成。两种床垫取标高 49 cm 的支撑面。`homestead_n01.json` 只提供新宅固定结构和设备。S–04 与四页 `PV-01-N01-review.pdf` 仅供审阅，未引入第三方素材，不进入 Cook。复印证据见 `docs/requests/庄园房屋动线.md`。

- 接触预检取自人物组已有 `ue-native-body`、`ue-reach-body`、`ue-body-state` 对右臂绑定姿态的离线测量。父亲骨架摘要 `91f863694c5e907f2c76d1b6bbc1713208e92b23d385fd89b78274f17dcb01d6`，母亲 `5ecac4ec9c6d7f9cc4539861f4de5ad40b74dbcae4149eeb4152f24a2e5c2f3b`。肩高 137.87 / 128.04 cm，掌宽 6.33 / 6.01 cm。主角沿用临时成人包络。没有新增人物资源，骨架更新需重测。握持质量、接触摩擦、挤压力为暂定玩法值，未校准实物或物理材质。

- PV-01 H01 使用定版 Survey-4e8e6d5fbdb9409c9d27f568ffcc0c56 和 Contract-fd4575112ce7499d85c146bdcb549385 的 Dusk 结构层。PDF 摘要 12db6d02e767e98b56df315ca39dc9b640304072fabfa2397c5c8f601e6a9865，阅读页仍为 Unreal/Plans 下两张 220 dpi 的原生 UFS 文件。N01 只作独立设计稿。

- Dusk 的原始 25 盏 Practical 与 Walk 追加的餐桌、窗边两盏由 `build_estate.py`、`preview_map.py` 提供。`daily_fixtures.py` 按配置组装，仅改变吊灯挂点、发光半径和指定灯具投影，保留原光度、色调与材质来源，无新外部资产。

## 首宅 N01 新建方案

原创项目图，依据 `Unreal/Content/Python/homestead_n01.json` 的毫米参数编制。平面和门窗图不引用第三方图形或后置家具。对照稿单独嵌入本项目原宅 C 版测绘页。输出 `output/pdf/PV-01-N01*.pdf` 和同名 220 dpi PNG 仅供方案复核，不更换已装配的 Dusk 游戏页。溯源与复核见[庄园房屋动线](requests/庄园房屋动线.md)。

## 首宅家务架与长柄工具

自有模型源 `src/render/housekeeping-tools.js` 仅用于取各实例的端点、半径和色号。`tools/cleaning-stock.mjs` 按工具分离，`fit_cleaning.py` 使用 UE Geometry Script 按 0.82 厘米每源单位重建圆杆，复用下文 Store_shelves 的指纹、材质槽与授权范围。保留原工程模型和 Dusk 原关卡。材质以现有木作、浅色等槽代用，刷毛和拖布仍需实机验质。

仅当目标不存在时运行 `node tools/native-queue.mjs Cleaning`。生成记录 Cleaning-aa65153f8d234217bd5aaeb0039981ed 的 `furniture.json`。在 `/Game/Pineveil/Daily/Furniture/` 中，Cleaning_Stand、Cleaning_Broom、Cleaning_Mop 分别为 13、74、97 根，520、2960、3880 三角面，高约 117.26、142.45、135.71 厘米。输出由 Git LFS 管理。砂粒与鞋印临时用引擎 BasicShapes 的 Sphere，场景发布只依赖 UE 网格和材质。住宅图纸 C 版的制图输入和实测缺口见[家务区](requests/庄园房屋动线.md)。

## 首宅餐盘与木筷

`Crockery_Plate`、`Crockery_Chopsticks` 是项目内衍生件。沿用下文 `Store_shelves` 同一指纹、授权边界和材质，分别从器皿和柜体原件选取主材质。复用仓内 `src/render/kitchen-hutch.js` 的盘截面，筷子为新制一对渐细圆杆。仅制作时读取截面，发行包只使用 UE 网格。原始材质不改。

仅在目标资产缺失时运行 `node tools/native-queue.mjs PlaceSetting`。UE 5.9 通过 `fit_place_setting.py` 复用 `fit_crockery.py` 的选件及 `furniture_parts.py` 的验证和发布。制作记录 `PlaceSetting-5c3fed5e59a34aa0bcc0a14072efde84/furniture.json`，盘直径 24、高 2.9 厘米，768 三角面，木筷长约 23 厘米，192 三角面。装配在 `ManorCrockery.cpp`，与动态 Cook 清单一同检查。

## 储藏隔断及工程图 B 版

Dusk 原有 `Store_partition` 源 SHA-256 为 `1a8228eaccc2b5e5fc269f239bf290a9cfba7e6720e8217cbfb5dd352dd55787`。沿用项目原有授权和材质。独立衍生件 `/Game/Pineveil/Daily/Furniture/Fitted_Store_partition` 实际输出 SHA-256 为 `c703061faca3d6081f5ff6232f378993330ef1db48fdc87749acda87f7a335e2`。目标缺失时执行 `node tools/native-queue.mjs ServiceAisle`，以 `fit_service_aisle.py` 复用现有 Geometry Script 家具导出，保留 13 片、移动原端柱并截短横件 66.123 厘米，回读 264 三角面、相同材质槽。运行时装配于原变换，木箱只改位置，原始关卡不变。

[首宅工程图](requests/庄园房屋动线.md)更新至 B 版，新增木箱、矮隔断与图纸定位。包内只登记两张 PNG 阅读页，实物折页借用引擎立方体与材质临时表达。独立包内文件与解码仍待实测。

## 首宅工程图 PV·01

首宅 A 版两页由项目 Dusk 资产测绘生成，来源、未测项和再生成命令见[首宅图纸](requests/庄园房屋动线.md)。`output/pdf/Pineveil-01.pdf` 是 A3 矢量母版，`Unreal/Plans/Pineveil-01-{1,2}.png` 为同源 220 dpi 阅读页。使用系统等线字形子集，不附带字体文件。UE 临时导出的坐标、三角面、日志仅作制图校验，不随包分发。

## 首宅的餐具和杂物柜

沿用 Dusk 已登记的 `/Game/Pineveil/Manor/Geometry/Estate/StaticMeshes/Store_shelves` 及原有使用范围，无外部新增素材。源文件 SHA-256 为 `bf59a4cebe45255d627016bdd0032afa1091e999c2c288599d27bc7ae80a72c5`。仅在目标缺失的干净环境用 `node tools/native-queue.mjs Crockery`，UE Geometry Script 通过 `Content/Python/fit_crockery.py` 和与床共用的 `furniture_parts.py` 读取原始网格，核对源指纹、连通件、材质槽、回读拓扑和全精度碰撞。原件与夜景关卡不改写。

`/Game/Pineveil/Daily/Furniture/Crockery_` 下列三个后缀各指独立静态网格，Git LFS 追踪。Utility 保留非餐碗部分，Dresser 复用十四块柜板，Bowl 复用一只原碗的外形和材质。生成记录 `Crockery-2a864ee486a84c40abbee412073edf99/furniture.json` 中的非退化回读面数依次为 7048、168、320。运行时由 `ManorCrockery.cpp` 加载，Cook 清单读同一入口。暂不能以清单代替独立包加载。

在本轮禁用编辑器 MetaHumanCharacter 插件的无画面探针中，三份 MH 源件出现 `unknown custom version`，不可作为运行时人物已加载的证据。人物组仍维护独立源件与动作。按下文装配后的骨架、服装、动作及道具插槽交接，完整包还须检查非默认人物没有回退到 Table。

## Dusk 卧室家具衍生件

`Daily/Furniture/Fitted_Main_bedroom` 与 `Fitted_Second_bedroom` 来自项目自有 `Manor/Geometry/Estate/StaticMeshes` 下同名去前缀资产，沿用原模型、UV 和材质授权，无外购。保留原夜景关卡。源散列和厘米基准在 `Unreal/Content/Python/fit_bedrooms.py`，仅在目标不存在时可用 `node tools/native-queue.mjs Furniture` 离线生成，已有目标拒绝覆盖。引擎自带 Geometry Script 按连通部件调整床、被褥和相邻床头柜。重新计算法线与切线，保留全部源三角形供非 Nanite 和碰撞使用。原自动回退只有 3120 和 1971 面，新件分别为 27320 和 19088 面。装配与 Cook 根走 ManorStage 的显式引用，不用整个目录。正式包不执行 Python。

原位置和角色复核见[房屋动线](requests/庄园房屋动线.md)。编辑器生成留据 `Furniture-4f4c35c7dc1a41cd96c2f2425fc3e315/furniture.json`。原图视觉确认不自动适用于衍生资产，仍需对比白天、夜间、被褥和墙窗接缝。

## 首宅内墙与动作接口

Dusk 保留原关卡及 Landing。装配时按 ManorRooms 的厘米轴线将低栏替换为带双扇的木隔断，复用引擎 BasicShapes/Cube、项目 Masters8K 的 Wood_11 和 Wood_302。木作是运行时装配验证件，待实机核对纹理物理尺度、接缝、日夜光影及两侧把手。未改原夜灯和材质源。其他住宅需从各自的墙线、家具包围体、执手与通道生成站位并重测，不能套用 Dusk 坐标。

正式人物交接以稳定角色 ID 匹配父亲、母亲、周野各自的已编译身体和服装，再核对骨架版本、重定向、脚底原点、身高、道具插槽和待机退回。Table 只是姿态与接触检测基准，不能改名充当三人。坐下、进食、起身和躺卧的离线动作由人物组维护。座位给出座面、朝向、桌沿和退出点，床给出床头、床面与可用长度。状态机在到位后驱动相应动作，中断后以手上实物与已结算阶段恢复。洗手及餐具动作沿用同一插槽交接。未完成身体与衣物装配、后加载、动画打包和逐帧实机对照前均不标正式替换。

## 首宅公卫交互点

沿用 `/Game/Pineveil/Daily/Dusk` 中已有的 `Washstand` 与 `Water_closet`，保留现有来源、材质与授权范围，未新增外部模型。由 `ManorStage` 从场景查找洁具，按实物包围盒和通路确定使用位置。替换住宅时须复核两处设施及过道、净空、脚下支撑与隐私，不能复制本屋坐标。[检测记录与待验项目](requests/庄园房屋动线.md)。

## 基准住宅的场景部件

资产归属为现有 `/Game/Pineveil/Daily/Dusk` 与其引用的 Estate 静态网格。复用 Oak_floor、Tiled_floor、Entry_porch、Farmhouse_kitchen、dining_near、dining_east、Office、Lodge 和原有木材 Wood_11、Wood_302。门槛临时复用发行清单已含的 Engine BasicShapes/Cube，随门框固定，无新增外部素材、许可或购买。门与桌面定位见 `ManorFloor.h`，装配见 `ManorDecor.cpp`。本轮只改变运行时摆放和查询，不改地图包、人物或贴图。使用条件和退出标准见[首宅实测](requests/庄园房屋动线.md)。

## 原生 PC 资源归属与打包

| 来源与所有者 | 使用方式与验收 |
| --- | --- |
| 场景组维护 `/Game/Pineveil/Daily/Dusk`，视觉数值由 `Unreal/Content/Python/daily_standard.json` 指定 | 地图和依赖由 Cook 收集。22 个动态材质入口位于 Masters8K，见 `ManorDecor.cpp`。核对包内对象路径、纹理实际驻留与接触阴影。文件存在仅证明输入齐备。 |
| 人物组维护 People、骨架、服装与握点，主组读取其稳定标识 | Dusk 的 Table、Table_Anim、Hand_R、EnamelCup 为临时试验。现有两个角色共用父亲外形。换入独立人物后按同种子、同动作逐帧查身高、脚底、手杯接触、观察前后身份、重启复查。 |
| 主组维护门、操作及测试装配 | 临时门用引擎 Cube、Sphere。正式门须用场景铰链、把手、阻挡和摆幅；替换后核实无动态加载及构建引用再去掉旧项。 |
| 主组维护原生体感条，沿用仓库已有界面图形和文案 | 从 `src/ui/body-meters.js`、`src/icons.js` 和 `src/stories/body-meters-{zh-CN,en-US}.json` 生成 `Unreal/Source/Pineveil/ManorMeterData.inl`。在 Windows 用 `pwsh -NoProfile -File tools/native-meters.ps1` 重建，追加 `-Check` 只校验。使用系统 WPF 将 24 单位曲线路径以绝对容差 0.1 展平。游戏仅编译点列和文案。未引入外部图包或新增许可，沿用原项目权属，商业发包前仍须复核。 |

素材授权、来源和加工记录随资源保留。已授权给原型不自动等于允许随商业包再分发。Cook 前检查许可证与依赖，开发原件、网页运行时和测试目录不作为产品内容发布。

## 谷仓草卷

西侧储料使用项目现有的 [Poly Haven Riet 01](https://polyhaven.com/a/riet_01) 芦苇断面扫描，来源见 [thatch 条目](estate-scan-index.json)。原生颜色、法线和粗糙度位于 `public/art/estate/detail/thatch-*.webp`，每张 8192 × 8192。复用扫描只提供纤维表面，不是草卷整物扫描。卷芯、端面层次、压实底边和松散茎梢由 `src/render/hay-roll.js` 生成。靠近才生成散梢，离开后停止绘制。货架小捆、手持和食槽共用 `feed-portions.js`，取放时保持握持宽度。

## 野花近景

例外保留 [Poly Haven 花材 Gazania](https://polyhaven.com/a/flower_gazania) 的原始漫反射 JPG，CC0，摄影 Jenelle van Heerden，建模 James Ray Cock。路径 `public/art/estate/detail/flower-gazania-diff.jpg`，8192 × 8192，14,591,802 字节，发布方 MD5 `7572d99b918864f68a19353ef08a43cf`。近景视口命中时解码左上角 3072 × 4096，按原始像素密度采样。花瓣、花盘、茎叶共用，三种不同花形没有各自的整株扫描。离开近景 12 秒释放。网页服务器及单机资源表均收录 JPG，单机整包装载另验。

## 正篇按需加载的原尺寸贴图

来源、通道、校验、复测命令和仍在使用的低清版本见[正篇画质与交互核验](正篇画质与交互核验.md)。[补充扫描清单](estate-scan-index.json)列出 Poly Haven 各组公开文件和可用分辨率，清单中也保留了缺少 8K 版本的物件。`public/art/estate/detail/` 只放已核对的转换成品，原件及下载片段留在 E 盘。保留原 UV 和物体比例，梨皮只取图集的一块。共用材质不能作为树种或品种鉴定。

### 庭院和林地橡树

外形核对采用[俄勒冈州立大学的北美红橡资料](https://landscapeplants.oregonstate.edu/plants/quercus-rubra)及[新罕布什尔大学对树干基部与主根过渡的说明](https://extension.unh.edu/resource/planting-and-mulching-trees-and-shrubs-fact-sheet)。根部和干身沿用原树实例，调整了几何断面、分叉与光照接缝，未改变树冠随机序列。

使用 Poly Haven 的 [Jolcham Oak Bark 01](https://polyhaven.com/a/jolcham_oak_bark_01)（CC0），作为橡属纹理参考。原件是栎树树皮，项目内北美红橡的准确树种细节仍需另验。来源清单中 `oak-bark` 包含三个 JPG 文件的下载地址、字节数和 MD5。原图 8192 × 16384，核验后运行 `node tools/estate-masters.mjs E:/temp/Pineveil/PlayerRelease/Oak oak-bark`，输出 2048 方图常驻档和 8192 方图近景档。三通道沿纵轴各重复半次，保留扫描比例。取景 `care-01/oakwood.json` 中 `Estate oak` 的底色、OpenGL 法线、粗糙度均为 8192 × 8192。叶片与树干分开核对。

### 松枝与玻璃中的针叶倒影

[Poly Haven Pine Tree 01](https://polyhaven.com/a/pine_tree_01) 的 twig 图集按[CC0 许可](https://polyhaven.com/license)使用。底色、透明度、OpenGL 法线、环境遮蔽与粗糙度及金属度合并图的四份原始文件均为 8192 × 8192。文件清单、尺寸和校验见 [pine-sprig.json](pine-sprig.json)。使用原始文件名运行 `node tools/estate-masters.mjs E:/temp/Pineveil/PlayerRelease/Pine pine-sprig`。只将透明度写入底色的 alpha 通道，保留法线和合并图的 UV。近景为 8192 方图，常驻档为 2048 方图。

`src/render/pine-sprays.js` 用两块针叶区域沿枝干分叉，外窗与起居室的玻璃只从针叶岛取样。单个枝梢仅占图集的一部分。当前香柏和白松沿用同一图集，枝长、姿态与冠形各异。尚缺北美香柏专用的扁平鳞叶原图。

### 起居室地毯和井边铺石

- [克利夫兰艺术博物馆 1961.383](https://www.clevelandart.org/art/1961.383) 是 1890 年阿塞拜疆羊毛棉织地毯，馆方按 [Open Access](https://www.clevelandart.org/open-access) 开放。使用 [馆藏 TIFF](https://openaccess-cdn.clevelandart.org/1961.383/1961.383_full.tif) 的 9955 × 12495 原片。校验值和裁边参数固定在 `tools/estate-carpet.mjs`。原片及转换日志保存在 E:/temp/Pineveil/LivingEstate/detail-audit。去外沿后 8800 × 10904，缩采样到 8192²，WebP 质量 92，文件 24,444,870 字节。模型按裁后比例铺设，保持起居室原布局，实际尺寸按房间调整。底色全图不平铺，表面凹凸、粗糙度借用 flax 织物扫描。常规距离从相同源文件解码 2048 预览，近看由 `estate-detail.js` 切换三通道。
- [Poly Haven Cobblestone Floor 03](https://polyhaven.com/a/cobblestone_floor_03) 的底色、法线和粗糙度由 `tools/estate-masters.mjs` 转为 road，应用在 `well-apron.js` 的排水面，保留井座、辘轳和水桶的位置。庭院道路仍为 pebbles。

## 正篇果树与林木叶面

[ambientCG LeafSet009](https://ambientcg.com/view?id=LeafSet009) 使用 [CC0](https://docs.ambientcg.com/license/) 授权，作者标注 Approximation。使用同一套六个叶片样本配合各树种的网格和轮廓。原图保存在 E 盘 `temp/Pineveil/LivingEstate/OrchardLeaf/8`，游戏分发加工后的无损 WebP。详见[庄园林木和采摘](庄园林木和采摘.md)。

用 `node tools/orchard-leaf-fetch.mjs --fine` 校验 8192 × 8192 的 NormalGL 源图压缩包条目。源图 SHA256 为 `98c507993365e5028225fcb25c196d2723eac80767bdd6cfdf882e4c40c64b7b`。执行 `node tools/orchard-leaf.mjs --fine` 生成果树图集，追加 `--forest` 生成林木图集。更新基础色图、透明度和远景法线时使用同一组命令并去掉 `--fine`。

| 近景图集（2304 × 1536） | 字节 | SHA256 |
| --- | ---: | --- |
| `public/art/estate/orchard-leaf-veins.webp` | 3,987,242 | `553542a152179e359c1ee9b28c965b39cdf736cd6b01a9411a5c79e5a7f11e65` |
| `public/art/estate/woodland-leaf-veins.webp` | 3,967,476 | `7d99bba145150a98e5401abcf73876fc044fe75f52695066b54976d6e94b382f` |

`leaf-surface.js` 按材质组复用，`leaf-detail.js` 控制可见时加载与空闲回收。单组解码为 RGBA8 时约 13.5 MiB，包含完整 mip 链约 18 MiB。这是按像素计算的预算，显存实际占用另测。

## 正篇起居室 · 炉台、墙面与皮椅

下列三组使用 Poly Haven [CC0 许可](https://polyhaven.com/license)。来源页和下载清单按原始编号对照。

| 来源与原始编号 | 本地组 | 实机用途 |
| --- | --- | --- |
| [Rock 08](https://polyhaven.com/a/rock_08) · `rock_08` | hearthrock | `hearth-masonry.js` 中的拱券、拱肩和砌石立面，石面延伸到倒角 |
| [Worn Plaster Wall](https://polyhaven.com/a/worn_plaster_wall) · `worn_plaster_wall` | limewash | `hearth-mantel.js` 的炉台上方与两侧墙面，独立的第二组 UV 用于木饰和挂件附近的接触暗部 |
| [Brown Leather](https://polyhaven.com/a/brown_leather) · `brown_leather` | saddle | `hearth-chair.js` 的单人椅含座垫、靠背和卷边扶手，沿用座位、扶手高度和碰撞 |

取自 `https://api.polyhaven.com/files/{原始编号}` 的 2K JPG。核对三个通道的字节数和 MD5，原清单及输入文件保存在本机 `E:/temp/Pineveil/HearthFinish/{原始编号}.json`、`verified/{原始编号}-{通道}-full.jpg`。Diffuse、nor_gl、Rough 分别转为 `public/art/estate/{组}-diff.webp`、`-nor_gl.webp`、`-rough.webp`，用 FFmpeg libwebp 质量 96，保留 2048×2048。只有底色使用 sRGB。9 张合计 14,766,656 字节，按纹理路径保留共享缓存。8K 原件传输未完成，未用于游戏。

验收采用 2050 正篇网页固定俯视和玩家滚轮放大视距。`node tests/hearth.mjs` 核对九张贴图响应、着色器、取暖全过程和脚下禁入范围。`node tests/estate.mjs --materials` 输出场景已挂载材质清单。独立 UE 关卡和离线包未同步，新增显存和帧耗尚未单独测量。

## 本轮清点

本地正篇 `public/art/estate` 的 WebP 从 37 张增加到 55 张，其中 49 张为 1024²，6 张为 2048²。另有 5 个几何 JSON 和 3 个 GLB。旧素材来源见[原项目记录](庄园日常实机标准.md#素材和重建)与 `tools/estate-assets.mjs`。本次新增六套扫描按 [Poly Haven 的 CC0 许可](https://polyhaven.com/license)使用。未重审全部旧资产的发行凭证。

`tools/estate-finishes.mjs` 从本机 `E:/temp/Pineveil/MaterialMotion/Scans` 读取 1K JPG，输出底色、OpenGL 法线、粗糙度 WebP，质量 91、94、85。只对底色使用 sRGB。全组压缩与近景效果在正篇检查，材质引用、分辨率和贴图复用由 `tests/estate-finishes.test.mjs` 核对。

| 组及项目编号 | 来源编号或制作链 | 使用及边界 |
| --- | --- | --- |
| 木板 oak、瓦 tile | Poly Haven 的 old_planks_02、roof_tiles | `estate-craft`、`estate-surfaces`。木板三通道 2K，瓦面 1K。检查木纹尺寸、端纹与屋檐收口 |
| 砌石 masonry、灰泥 lime | [rock_face_03](https://polyhaven.com/a/rock_face_03)、[plastered_wall_02](https://polyhaven.com/a/plastered_wall_02) | 围墙、基石、井身、墙面。釉面仅取低强度微纹理，保留接待墙原有灰浆颜色 |
| 金属 forged、木作 siding | [metal_plate_02](https://polyhaven.com/a/metal_plate_02)、[weathered_brown_planks](https://polyhaven.com/a/weathered_brown_planks) | 铁件、黄铜、斧、涂装板件和家具。按物件重设颜色、金属度和粗糙度 |
| 树皮 bark、皮面 hide | [bark_willow_02](https://polyhaven.com/a/bark_willow_02)、[leather_white](https://polyhaven.com/a/leather_white) | 树干、原木及皮椅。树种共用树皮，尚缺分树种的真实树皮。软垫鼓度、扣点和边缘褪色在 `upholstery.js` |
| 林地 duff、草地 meadow | forest_floor、aerial_grass_rock | `estate-soil` 以院落坐标混合林地与草面。路口同位置有改前改后实机，坡度和远处重复仍需复核 |
| 碎石 scree、卵石 pebbles | rocky_terrain_03、ganges_river_pebbles | 林道、院内磨损带及河岸。雨水灯影另在 `estate-weather` 计算 |
| 旧石路 road | cobblestone_floor_03 | 底色、法线、粗糙度 2K，位移 1K。保留源资产。当前院路用 pebbles，已否决整院亮砖 |
| 岩石 rocks、草 grass、灌木 shrub | rock_moss_set_01、grass_medium_01、shrub_02 | 部分网格和 1K 底色、法线、ARM。路沿、河岸和外围岩簇主石使用扫描网格，外围小碎石仍是简化几何 |
| 桶 cask、油灯 lamp | wine_barrel_01、vintage_oil_lamp | `estate-verge`、`estate-bridge` 等加载网格与 ARM。光源和模型分开验收 |
| 奶牛、鸡、鸭 | tevy.dev 的 dairy-cow，mint.gg 的 farm-hen、mallard-duck | `estate-animals` 加载 GLB，`dairy-cow` 适配比例和动作。用户照片用于鼻盘、口鼻长度、耳宽与躯干比例对照 |
| 房屋、围墙、家具与松林 | `estate-rooms`、`estate-facade`、`estate-perimeter`、`interior-craft`、`estate-grove` | 本地生成几何与混合材质。存在临时形体，不能按扫描成品统计。另有 `art/garden` 农地纹理，发行前核验来源 |
| 人物与造型 | `miniature-portrait`、`miniature-strands`、`inspection-mesh`、`portrait-studio`、本地 MetaHuman 派生资源 | [动作与建模](动作与建模.md)、[三维观察](三维观察.md)说明来源与用途。区分导出网格、程序毛发和 UE 原生效果。未作整包授权复核 |
| 插画与肖像 | `public/art`、`tools/art-prompts.md` | 按 README 区分原画与运行资源。顾卫东三张原画只作造型对照，不能作为实时动作证据 |

## UE 户外生态切片

详见[资产与复测](requests/原生户外生态.md)。`/Game/Pineveil/Outdoors/M_Litter` 沿用 Poly Haven forest_floor 的三张 Masters8K 纹理，未另存贴图。母鸡复用上表 mint.gg 的 farm-hen，原 GLB 的 SHA-256 为 `8833425fdcee6b34ff40c6bd8cd27801f1009a491bd4fc0b58b7894272dc80e0`。Outdoors/Poultry/FarmHen 保留 2K 图，新增项目骨骼绑定和 Peck、Sip、Roost 动作。来源许可按[既有 CC0 登记](庄园日常实机标准.md#素材和重建)，未重新下载。另行核实发行凭证与 Cook 依赖。

## 参考图落实情况

本次按缩略图复核本机 `Desktop/临时/伪人建模` 根目录 19 张及 `庄园` 内 26 张图。目录内容有变化，不沿用旧记录的 29 张计数。未将外部参考复制进发行包。以下文件名相对该目录，图片只供对照。

| 参考 | 提取标准 | 实际差距 |
| --- | --- | --- |
| 庄园内 images (16)、(17)、(4)、(5) | 铁门双扇、砌体落脚、连续院界，谷仓相对于屋舍、车辆和通路的尺度 | 轮廓与通行有基础，墙垛过于重复，谷仓净宽与内部分区需按用途复量 |
| 庄园内 images (9)、(14)、(18)、(19)、(3) | 林下地被、枯枝和断木、河岸砾石过渡、水面与桥影 | 当前草石有扫描网格，外围树形、林下层次与倒影仍弱 |
| 庄园内 images.jpg、t01da717be3b3f54fcb.jpg、w700d1q75cms.jpg | 建筑依地势布置，路肩、植被贴墙、窗洞深度和屋面转折 | 保留项目自己的灰蓝瓦与木石结构。直边地面、整齐屋檐和立面消隐仍显人工 |
| 0b4e…、10cc…、9112…、9507…、a9be…、c1f6…、dbc1… 的截图 | 雨雾穿光、受限俯视构图、湿地反射、木材横截面和室内灯光衰减 | 只判断截图可见的空间和受光，不推断视频帧率。具体镜头编号见[既有对照表](庄园日常实机标准.md#美术参考与镜头) |
| 2.jpg、3.jpg、download.jpg 和 gu.webp、gu-barn.webp、gu-turn.webp | 眼睑、湿发分束、疲态、肩线和头颈，正侧背识别一致 | 有角色配准，日常发丝、布料、手部精度和切镜一致性未过 |
| 用户左右手握机照片、门廊与院地红框截图 | 同手别看掌背方向、拇指对捏和前臂轴。门窗要有真实结构，院路随动线磨损 | 手机有独立动作链。仍缺左右手连续实机。庭院撤去整块亮砖，林地交界改为共用坐标的混合带 |

后续正式引入资产时，在这里记下来源链接、授权凭据位置、原始编号、转换工具及参数、使用模块、观看距离、性能开销和替换状态。私人参考图不作为已获发行授权的纹理。

## 观察格衫与随身物件

[ambientCG Fabric080](https://ambientcg.com/view?id=Fabric080) 的 CC0 实拍布料用于观察时的家人格衫。[源文件记录](inspection-plaid.json)包含归档 SHA256、各通道文件名、尺寸和校验值。运行 `node tools/estate-masters.mjs <解压目录> plaid` 转换颜色、OpenGL 法线与粗糙度。三个原始通道都是 8192×4096，原比例保存到 `public/art/estate/detail/plaid-*.webp`，基础图在上一级目录，2048×1024。验收按原尺寸记录，不能计作 8192 方图。

近景钥匙沿用庄园黄铜，绳结与布章衬底沿用亚麻，布章和草木图的印花取自项目已有 `public/art/search-finds.webp`。这些局部图案仍受原图集像素限制。此前衣物图和用户提供的产品照片只作比对。

## 草木图折页

[ambientCG Paper003](https://ambientcg.com/view?id=Paper003) 为 [CC0](https://docs.ambientcg.com/license/) 纸张。按官方压缩包目录的文件长度及 CRC32 核对颜色、OpenGL 法线和粗糙度，三者均为 8192×8192。[文件校验清单](inspection-paper.json)用于 `node tools/estate-masters.mjs <解压目录> paper`。原尺寸 WebP 在 `public/art/estate/detail/paper-*.webp`，2048 方图在上一级。折页正面保留原草木图图案，纸背使用同一张纸材质。图案本身的分辨率仍由旧图集限制。
