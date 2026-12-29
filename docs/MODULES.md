# 雾松庄园模块索引

## 原生 PC 主线

- N01 可搬物由 `DefaultGame.ini` 的 `Portable` 绑定实物、原支撑和 `ManorDishes.h` 物权槽。`ManorCarry.cpp` 处理点击，`ManorCarryMotion.cpp` 读本人腕部曲线，`ManorCarrySurface.cpp` 检查承托和扫掠，`ManorCarrySave.cpp` 随 `ManorSurveyCheckpoint.cpp` 整批还原。`CarryTarget` 仅供正式人物动画读取。

- N01 住户选择沿用 `ManorSurveyActions.cpp` 的 `ResidentTarget` 和 `VisibleWatch`。`ManorStage.cpp` 从物理视线决定可见目标，`ManorSurveyResident.cpp` 和 `ManorSurveyNotice.cpp` 按人处理活动和回应，`ManorSurveyCheckpoint.cpp` 在存读前核对同一户成员。

- N01 试走版本核对沿用 `tools/native-queue.mjs` 和 `tools/native-pc.ps1`。提供 `-Trial` 与 `-Revision` 后调用 `tools/native-receipt.ps1` 复核双地图和整包摘要。`tests/native-receipt.ps1` 只测文本回执。

- 人物动作导入见 `Unreal/Content/Python/subject_motion.py`、`subject_reach.py`、`daily_motion.py`。正式审核入口 `subject_release.py` 读取既有装配与尺码，检查见 `tests/ue-release.py` 和 [来源登记](ASSET_REGISTRY.md#n01-动作来源与上线条件)。

- N01 隔离试玩沿用 tools/native-queue.mjs。ManorSurveyCheckpoint.cpp 记录手动 QA 读写结果，ManorRunCheck.cpp 在 F8 起止记录视点、日光和帧间隔。Verify 的自动操作只覆盖 Dusk。

- N01 公卫沿用 ManorSurveyWash 与 ManorWash.inl。n01_check.py 按 n01-wash-contacts.json 的原网格局部候选点核对旋钮和出水口，仅供装配回读。

- [果树与乔木近景](requests/果树与乔木近景.md) 的 tools/n01-tree-fit.mjs 复核枝条、果位和叶图来源，仅作装配前检查。

- [单巢与蛋架](requests/巢蛋存续.md) 由 ManorEcology 保存已产蛋，ManorPen 完成连续拾取，ManorEcologySave 校验户外 v1/v2。

- ManorStride::GroundMotion 保存各人当次实走距离，ManorStage 只采样。ManorCropContact 提供当前身体的手持快照，ManorCropStation 和开发检查共用实际握点与负重。ManorFamily 按生理状态分段恢复。

- subject_binding.py 只在量体模式列出发色候选槽，subject_skin.py 从本人原件和已绑定材质读取肤色、眼部、材质输入及关节距离。只读，不生成身体或修改材质。

- tools/native-ecology.ps1 的 Assets 和 Check 共用显式开关。-CultivatedSoil 调用 n01_soil_master 验三通道、水膜和共享世界投影，-GrassSources 调用 tools/n01_grass_fit.py 验几何原流、图集及独立遮罩。两者均不改 Dusk。

- N01 公卫分区见 n01_interiors.json 的 sharedWashZone。n01_fittings 随洁具安装操作点，n01_check 复测通道。ManorSurveyWash 只管到位、隐私和占用，ManorWash 继续独占耗时与身体变化。

- 容器量尺见 tools/n01_water_fit.py 与 tests/n01-water-fit.py。ManorContact 的 PayloadGrams 复用实际握持测试。ManorCrops 按当前持有者和余量限流，ManorCropContact 复核握点、遮挡和原托架。

- 原型菜畦的种子、浇水、逐果标识和夜班结算见 src/core/garden-stock.js，跨夜温度与湿度积分见 crop-climate.js，由 garden.js 和 provisions.js 调用。短测见 tests/garden-shift.test.mjs、tests/garden-short-cases.test.mjs。

- N01 的第二位场景家人由 ManorSurveyResident 绑定，ManorSurveyNotice 复用目击和接触，ManorResidentShift 保管个人工作进度，ManorSurveyCheckpoint 按身份和实物站位恢复。人物资产交由造型组正式装配。

- `ManorFamily` 内的 `ResidentDay` 仅保存本人的需要和进度，`Family` 管唯一餐水与照护。`ManorService` 按 N01 当前接触整组推进。`Unreal/Tests/ManorServiceChecks.h` 含分帧、同工位和末份争用反例。

- `subject_binding.py` 按角色读取 `subject_fit.py` 关节和接触面，以及 `subject_lod.py` 的模板映射。`daily_motion.py` 复用 `table_carry.py` 中 Table 导入来源。运行时试走遮罩在 `ManorStage.cpp` 绑定一次。短检查为 `tests/ue-pair.py`、`tests/ue-subject-lod.py` 与 `tests/native-pc.test.mjs` 的 Table 项。

- N01 菜畦由 `ManorCrops` 和 `ManorCropSave` 处理实物、按畦成长和存档。`ManorCropBind` 读实体，`ManorCropContact` 接交互，`ManorCropStation` 同步表现。`ManorWorkPoint` 共用鸡栏和菜畦的接触核验。轻量检查 `tests/n01-crops.test.mjs`，原生待跑 `Unreal/Tests/ManorCropChecks.h`。

- `tools/n01-garden-fit.mjs` 与 `tools/n01_coop_fit.py` 仅从原件提取尺寸，配套 `tests/n01-garden-fit.test.mjs`、`tests/n01-coop-fit.py`。`n01_coop.py` 和 `ManorPenStation` 共同检查主槽、管路和两个闩点。

- `n01_yard.soil_finishes` 从承托尺寸裁出显示面，`n01_level`、`n01_check` 装配与复核。`ManorGround` 把 UE 静态遮挡、真实脚下承托与独立材质绑定至 `ManorWeather::GroundCell` 的同钟水膜，`ManorSurveyCheckpoint` 恢复同布局局部值。

- 首宅鸡栏由 `ManorPenStation` 校验持续接触，`ManorPen.h` 负责隔栏用水、照料、清栏与整只转移。`ManorEcologySave` 统一校验主鸡与隔栏个体，`ManorSurveyCheckpoint` 仅在检查完成后替换旧档余额。

- `Unreal/Content/Python/subject_catalog.py` 汇合人物配方与剧本身份，供 build、finish、check、export_faces 共用。`subject_wardrobe.py` 调已有定码接口，`assemble_subject.py` 处理单人装配，`subject_binding.py` 结合 `subject_fit.py`、`subject_takes.py` 回读骨架、材质和动作来源。仅制作期使用。

- `tools/native-queue.mjs N01YardParts` 经原家具取件器和 `tools/n01-yard-parts.mjs` 分离现有棚栏、窝、阀、谷仓零件。只输出离线候选，不修改场景库存。

- N01 庭院沿用 `n01_level.py` 与 `n01_check.py`。`n01_yard.json` 和 `n01_yard.py` 从房型派生土面、台阶与服务区，`n01_coop.py` 装配已登记的单栏并核对开口到实物的往返扫掠。动态寻路、库存仍由 `ManorNavigation`、`ManorPenStation` 和既有生态存档负责。

- 两宅试走统一由 `ManorStage.cpp::BindTablePreview` 选择现有 Table 代理及步幅比例，Dusk 不再复制父亲当前网格。模型读入与正式人物审批独立。

- 原生 Development 隔离试玩中，`ManorRunCheck.cpp` 复用现有计时缓冲。F8 记录手动段，`ManorFrame.h` 汇总控制器帧时，手动结果与离屏自动 PASS 分开。

- N01 单栏由 `ManorPenStation.h/.cpp` 在装配时绑定实际工作面与蛋架，`ManorPen.h` 处理单项意图和中断，结果交回 `ManorEcology` 与 `ManorSurveyCheckpoint`。测试入口 `ManorPenChecks.h` 随原生生态规则执行。缺场景组件时禁用。

- 新宅找物见 `ManorSurveyNotice.cpp` 和 `ManorRecollection.h`。`DefaultGame.ini` 绑定任务实例，`ManorSurveyResident` 根据个人目击确定接近点，`ManorSurveyCheckpoint` 保存见闻与短时注意。见[仓储对照](requests/原生PC主线.md#新宅仓储任务的三个对照)。

- 新宅的 `ManorNavigation` 在 UE Recast 上保留每名行走者的路径与少量统计。`ManorSurveyResident` 只给目的地，`ManorSurvey` 处理点地和手动接管，门椅与读档在原入口通知缓存失效。见[动态通行复验](requests/原生PC主线.md#n01-动态通行复验)。

- 新宅 `ManorSurveyResident.cpp` 读取已挂接的实际工位，`ManorService.h` 按抵达结果调用共享家庭规则。照护和视线读取现场，`PineveilHUD.cpp` 复用体感、移动和照护提示。跨场景规则由 `ManorFamily.cpp` 处理。

- 衣物试穿复用 `Unreal/Content/Python/subject_sizing.py` 与 `garments.json`。传本人尺寸和版型、固定码给 `check_fit`，`review_worn` 只读已穿实例。每件以 id 区分，表湿、里湿、耐久、最后结算的绝对游戏分钟独立保存。通风无雨才用 `air_dry_until`。地面积水不能代替衣物湿度，派生重量和保暖不另存。属于编辑期合同，尚无原生物权存档。

- [办公期调度](requests/原生PC主线.md#办公期间的测试边界)由 `tools/test-slot.mjs` 管同一工作区的排他、待确认记录和回执核对。`tools/private-probe.mjs` 只构造微型常量任务，沿用已获准的传输。短测用 `node --test --test-concurrency=1 tests/test-slot.test.mjs`，不连接私网。

- 新宅共用 `ManorFamily` 和 `ManorSession` 的时间、需求与库存。`ManorService.h` 处理目的地与到位结算，`ManorSurveyResident.cpp` 连接关卡家具挂点和 UE 角色移动，`ManorSurveyCheckpoint.cpp` 负责 N01 双人恢复。无画面地图碰撞由 `n01_check.py` 验证，日程由 `ManorServiceChecks.h` 验证。

- 新宅家具离线导入从 `tools/n01-furniture.mjs`、`n01-equipment.mjs` 和 `n01-desk.mjs` 到 `Unreal/Content/Python/n01_stock.py`，共用 `furniture_parts.py`。N01Stock 在 N01Build 之前运行。`n01_interiors.json` 提供局部摆位，固定结构仍在 `homestead_n01.json`。

- N01 的试走代码在 `ManorSurvey.cpp`、`ManorSurveyActions.cpp` 与 `ManorSurveySave.h`，从 PineveilPlay 分派，复用 ManorStage 的角色采样和 ManorPlan 的翻页。启动、存档隔离和限制见[原生验收](requests/原生PC主线.md)。

- 首宅 N01 独立关卡由 `Unreal/Content/Python/n01_level.py` 组装。n01_assembly 管 UE 实例与墙洞，n01_fittings 管室内陈设，n01_parts 仅拆源床，n01_check 在重新加载的游戏世界查碰撞和资产。固定结构及图纸复验见[首宅动线](requests/庄园房屋动线.md)。

- 新宅设计复核从 `tools/home_fit.py` 进入，读取 `house_geometry.py` 的原件三角网格，复用 `home_checks.py` 的门和线路检查。历史施工图、陈设试排与开发实况各自输出。

- `ManorFloor.h` 的 `Fittings` 保存装配时的局部参照，`ManorStage.cpp` 读取组件。`ManorContact.h` 负责伸距与握持预检，`ManorPassages.cpp` 查询世界阻挡。用 `Unreal/Tests/ManorContactChecks.h` 验位姿、负载、中断及 v10，地图绑定还需 `native_telemetry.py`、`SceneContract.cpp`。

- `tools/house_archive.py` 复用测绘图的结构层生成 H01，`tests/house-record.py` 复核历史图与方案版本。`ManorInspector.cpp` 只在开发构建按需读取场景，和玩家读图相互独立。

- 灯具依托 `DefaultGame.ini` 的 `Pineveil.DuskFixtures`、`daily_fixtures.py` 与 `ManorDecor::FinishRoom`。`native_telemetry.py` 仅在开发检查时记录实例、骨点和光源，不随发行包运行。

- 首宅新方案 `homestead_n01.json` 定墙体、开口与固装。`tools/home_proposal.py` 复用 `house_sheet.py` 出图，`home_checks.py` 复核走线，`home_comparison.py` 仅出审核对照。保留原宅测绘链。

- `cleaning-stock.mjs`、`fit_cleaning.py` 仅制作家务架和工具。`ManorCleaning.cpp` 装配与指向，`ManorCleaning.inl` 处理打扫、日程中断和归还。`ManorDishes` 统一持物与落点，`ManorCheckpoint.cpp` 兼容到 v10。`native_cleaning_check.py` 回查实际动线与 C 版图纸用的架体外包。

- `fit_place_setting.py` 制作下层瓷盘和筷子，`ManorDishes.h/.inl` 统一取放，`ManorCrockery.cpp` 装配、命中与表现，`ManorCheckpoint.cpp` 和 `PineveilPlay.cpp` 兼容到 v9。Dusk 核验由 `native_furniture_check.py` 运行。

- 储藏架取放与图纸沿用 `ManorDishes.h/.inl` 的物件编号、支撑点与互斥，`ManorCheckpoint.cpp` 读 v1–v8，`ManorCrockery.cpp` 选中架面与物件，`ManorPlan.cpp` 负责手中折页、两页读图与缩放。仅持有时可展开。矮隔断由 `fit_service_aisle.py` 处理，装配见 `ManorStage.cpp`。

- 首宅工程图由 `tools/native-queue.mjs Survey` 排队，`Unreal/Content/Python/survey_house.py` 只读测绘，`tools/house_geometry.py` 校验装配并取剖切、跨度，`house_sheet.py` 定义印刷图框与尺寸线，`house_drawing.py` 生成两页。详见[房屋动线](requests/庄园房屋动线.md)。

- 原生首宅餐具由 `ManorDishes.h`、`ManorDishes.inl` 管每只碗的身份、支撑和拿放，`ManorCrockery.cpp` 将同一状态映射至网格与点选。复跑 `node tools/native-queue.mjs Rules`、`Contract` 和 `Roots`。生成路径见[资产登记](ASSET_REGISTRY.md)。

- `fit_bedrooms.py` 只在制作期用 UE Geometry Script 生成两张床所在房间的衍生网格。`ManorStage.cpp` 绑定实物，`native_furniture_check.py` 复测床面、座椅和旧档落点。

- 首宅隔断由 `ManorRooms.h` 定义墙线、开口和遮挡。`ManorScreens.cpp` 装配木作、剖屋并命中把手，`ManorPanels.inl` 处理操作、占用和防夹。`native_passage_check.py` 在原地图重测关门、开门与公共走道。

- 首宅空间复核用 `tools/native-pc.ps1` 的 `Contract` 入口。`native_passage_check.py` 记录实际移动通路、地板支撑和公共位置看向公卫及卧室的几何遮挡，入口单独报告无遮挡数量。见[分区缺陷](requests/庄园房屋动线.md)。

- 公卫由 `ManorStage.cpp` 绑定坐便器与洗手台，`ManorWash.inl` 管独占、转身走位、洗手和中断，`ManorCheckpoint.cpp` 管 v4 兼容。规则复测见 `ManorWashChecks.h`，关卡复测见 `SceneContract.cpp` 与 `native_scene_contract.py`。

- [首宅动线与收纳](requests/庄园房屋动线.md)由 `ManorFloor` 管开口和现有路线，`ManorPassages.cpp` 绑定场景地板、碰撞和厨房台面，`ManorDecor` 装配，`native_passage_check.py` 对照真实 Dusk 几何。

- `ManorFrame.h` 过滤中断帧，`ManorFamily` 管需求、消化、共享食水和照护，`ManorSession` 接收意图，`ManorRoutine.inl` 管日程到达和中断。`ManorStage` 从地图取得洁具与净空，`ManorWash.inl` 管单人使用与返回。`ManorCheckpoint` 读 V1 至 V3，写 V3。运行 `node tools/native-queue.mjs Rules` 和 `node tools/native-queue.mjs Contract`，两者均无画面。

- 主角六项体感由 `PineveilHUD.cpp` 和 `ManorMeterBar.h` 共用布局。`tools/native-meters.ps1` 从项目图标与本地化词条生成 `ManorMeterData.inl`，用 `-Check` 对照。

- [迁移覆盖与打包路径](requests/原生PC主线.md)按原型用例查验收缺口。时钟和太阳弧从 `ManorSession` 查，`ManorStage` 只呈现。运行 `node tools/native-queue.mjs Roots` 核对按需打包输入，Verify 检查独立包两次启动，`ManorRunCheck` 只接离屏开发检查。

- [Win64 目标和验收边界](requests/原生PC主线.md)见 `Unreal/Source/Pineveil.Target.cs`。游戏模块内 `PineveilPlay` 接收输入和存读，`PineveilHUD` 绘制标题和操作层，`ManorStage` 管机位和人物，`ManorDecor` 管门、材质和灯光。
- `ManorSession` 管日程、持物和跟随，`ManorFloor` 校验脚下空间，`ManorStride` 采样步态，`ManorCheckpoint` 保存已发生的状态。`tools/native-pc.ps1` 区分规则、无画面地图联测和打包实机。

## 补光取景与全局录像

- `src/render/estate-present.js` 记录同一帧可重用的颜色与遮挡，`camera-light.js` 固定当帧光束，`camera-finder.js` 单独绘制小屏。全画幅录像和照片仍使用原生合成结果。实测见 `tests/native-finder.mjs` 和[限制与证据](requests/补光取景与全局录像.md)。

## 观察时走动

- `src/core/watch-route.js` 处理视线、让行、跟随和跨门。站位复用 `inspection-meeting.js` 的 approachPoint。观察本身不发出跟随命令。
- `src/ui/watch-live.js` 令实景缩图和点地共用同一投影。`watch-pad.js`、`walking-keys.js` 和 `public/watch-pad.css` 负责左下方向盘与键盘，失焦或物件交接时中断。用例见 `tests/watch-route.test.mjs`、`tests/watch-pad.test.mjs`，实机路径见 `tests/native-watch.mjs`。
- `src/core/resident-attention.js` 根据可见时长、手头工作和双方距离决定是否回头询问。`src/ui/visitor-dialogue.js` 在等待期间接收观察可见性。`tests/watch-remark.test.mjs` 核对日程、读档、中英回应与站立或行走时的观察入口。
- `src/render/inspection-surface.js` 管原生观察的背景、人物和暗角，切换相机、物证和离开观察时恢复完整画布。`tests/inspection-surface.test.mjs` 验证贴合层次和退出释放。

## 隔离副本逐步试玩

- `tools/solo-play.mjs` 接受逐步键鼠输入并返回独立浏览器截图。只供已授权的同机隔离副本使用。见[操作和限制](requests/隔离试玩.md)及 `tests/solo-play.test.mjs`。

## 取景与地表湿迹

- `src/render/camera-finder.js` 管理原生场景帧、透明绘画层和视野层，`camera-buffer.js` 留存原生色彩缓冲并给小屏取样。拍照或开始录像时合成，连续录像沿用完整舞台。`src/ui/field-camera.js` 负责快门、收起与挂起时释放。`tests/camera-finder.test.mjs` 和 `tests/camera-buffer.test.mjs` 验证生命周期、像素方向和兼容路径。
- `src/render/estate-weather.js` 以真实湿度控制道路反光。`src/render/cup-spill.js` 将水迹限制在承托面上并跟随车辙。`tests/road-reflection.test.mjs` 与 `tests/cup-ground.test.mjs` 核对湿地反光、落点与消退。
- `tests/native-finder.mjs` 和 `tests/native-cup-ground.mjs` 分别实测摄影与出门投杯，使用独立浏览器和测试存储。流程与测量边界见[取景与地表湿迹](requests/取景与地表湿迹.md)。

## 原生帧时间与落杯

- `src/render/estate-present.js` 负责斜俯视原生画面、视野投影和需要整张画面的取景、录像、导出。`estate-light-cost.js` 检查当前渲染器的点光源片元循环，只在兼容时略过零贡献光源。`tests/native-cost.mjs` 从标题页实测室内外操作和渲染间隔。
- `src/core/cup-spill.js` 记录落杯、原水源、水量和湿痕。`src/render/stationary-cups.js` 与 `cup-spill.js` 处理离手、触地、搪瓷杯回弹、液滴和退湿。`tests/cup-spill.test.mjs` 验规则与模型，`tests/native-cup.mjs` 验操作和存读。见[实测条件](requests/原生帧时间与落杯.md)。

## 跨夜行动与清晨

- 床边选项在 `src/core/night-plan.js` 做距离和手持检查。`night-schedule.js` 排夜班、用餐与睡眠，供 `provisions.js` 结算和 `inquiry.js` 查询事件发生时的房间。`morning-rest.js` 保留人物位置，`src/ui/night-routine.js` 显示主角的安排、时间和实耗。
- `src/core/temperature.js` 管理燃料、余火和冷却。`src/render/hearth-fire.js` 与房间照明读取同一个开关。`tests/workday-route.mjs` 验证完整工作日，`tests/calendar-review.mjs` 验证实机输入和绘制间隔。见[跨夜行动与清晨](requests/跨夜行动与清晨.md)。

## 庄园日历与自给

- `src/core/estate-calendar.js` 和 `aging.js` 共用一年长度。自然季节在 `temperature.js` 的 `syncCalendar` 按开局、读档和清晨接续，`sunlight.js` 用同一条年内曲线。`src/ui/heat-panel.js` 管日期与手动改季。
- `src/core/bedtime-skip.js` 的 `advanceClock` 驱动正篇走时，`household-plan.js` 恢复旧档短动作。`provisions.js` 结算配给和日夜消耗。验收见 [庄园日历与自给](requests/庄园日历与自给.md)。

## 年龄与体力

- `src/core/aging.js` 定义游戏日、白发和静息前倾曲线。`life-years.js` 在开局、调参、过夜和读档接入同一年龄。`stamina.js` 处理职业训练、体力上限与恢复。
- `src/render/age-appearance.js` 同步日常与观察的 `hair-age.js` 和 `skin-years.js`。`age-posture.js` 在手部求解前调整上身，保留抬眼和脚底接触。
- [逐年体态与猎人体力](requests/逐年体态与猎人体力.md)收录设计目标及测试入口。

## 拿取、尝食和投放

- `src/core/hand-state.js` 判断手是否空闲、物件是否在空中。`held-plant.js` 保留同一株的毒性、口感、份量和来源，`held-supply.js` 控制鸡蛋、柴捆与收纳点。`hand-placement.js` 处理落地和拾回，`hand-flight.js` 校验抛距、遮挡并推进飞行。
- `src/ui/plant-use.js`、`supply-use.js`、`hand-placement.js` 分别处理人物自身、收纳点和落点图标。`src/render/plant-grip.js` 协调掌心、送入口中和离手位置，`plant-model.js`、`hand-fruit.js`、`harvest-supply.js` 管造型，`toss-motion.js` 管飞行。
- [范围与验收](requests/手中植物与投放.md)。回归入口为 `tests/plant-placement.test.mjs`、`tests/held-plant.test.mjs` 和 `tests/plant-grip.test.mjs`。

## 精力与体感

- [体感与步速](requests/精力与体感.md)的上限、恢复率和劳动成本见 `src/core/stamina.js`。移动在 `room.js` 累计路程，`exertion.js` 结算和换挡，`body-needs.js` 计算睡眠与长期疲劳。点击与方向键分别由 `route-pace.js`、`manual-walk.js` 传递步速。
- 正篇顶栏见 `src/ui/body-meters.js`、`public/manor-hud.css` 和 `src/stories/body-meters-*.json`。专项为 `tests/stamina.test.mjs`、`tests/pace-input.test.mjs`、`tests/body-meters.test.mjs`。

## 手中物与场景动作

- `src/ui/action-button.js` 和 `action-glyph.js` 生成动画按钮，`room-pointer.js` 负责命中。`src/core/hand-placement.js` 验证手中物及落点，`src/ui/hand-placement.js` 负责走近和中断，`src/render/placed-items.js` 显示放下的物件。
- `src/core/cup-sources.js`、`drinking.js` 管供水与杯子，`src/ui/cup-target.js` 命中实物，`src/render/cup-motion.js` 驱动握持。`src/core/leaf-litter.js` 与 `leaf-gather.js` 管落叶和拾扫。详见[手持物与直接操作](requests/手持物与直接操作.md)。
- `src/ui/tree-work.js` 区分爬树、持斧伐木、取放、浇水和采果。`walking-keys.js` 传递攀爬方向，`src/core/tree-climb.js` 计算接触、负荷、失足和着地，`src/render/climb-surface.js` 复用树干截面，`tree-climb-pose.js` 驱动手脚。用 `node --test tests/tree-climb.test.mjs tests/tree-work.test.mjs` 核对。

## 日常与观察人物同源

- `src/render/resident-model.js` 与 `portrait-studio/game-cast.js` 按造型编号构建人物，`keeper-model.js` 装配主角的头、身体和服饰。`plan-figures.js` 负责开场装配和日常可见人物，`plan-resident.js` 绑定日常动作和观察小窗。`plan-player-hands.js`、`plan-forearm.js` 和 `wrist-seam.js` 对齐手掌与袖口。`inspection-tool-grip.js` 处理长柄工具。
- `src/render/plan-surface.js` 和 `plan-body-hit.js` 从本帧网格取命中点与高度，`manor-camera.js` 保留鼠标锚点。验收用 `node tests/plan-models.mjs --draw`，比较各角色的脸部几何、UV、三角形及双手。

## 正篇转向、人物近看与附近说话

- `src/core/plan-angle.js` 是地面正反投影。`src/render/manor-camera.js` 处理机位与复位，`estate-plan.js` 同步三维相机，`plan-cutaway.js` 只在当前帧移开遮挡。按钮、人物命中见 `src/ui/plan-compass.js` 和 `plan-pick.js`。验收用 `node tests/plan-turn.mjs`。
- `src/render/inspection-presentation.js` 控制抬手和放下，`inspection-pad.js` 在当前手模上定位指腹，`inspection-orbit.js` 跟踪目标，`src/ui/inspection-guide.js` 显示位置、方向和倍率。验收用 `node tests/inspection-close.mjs --native`。
- `src/core/nearby-speech.js` 处理时机、去重和回应，`src/ui/nearby-speech.js` 与 `visit-panels.js` 将原句放到说话人附近。验收用 `node tests/nearby-speech.mjs`。

## 正篇斜俯视与眼高测试

- `src/ui/mouse-sensitivity.js` 负责两处设置中的同一项设备偏好。`src/ui/walking-keys.js` 处理起跳意图，`src/core/player-jump.js` 管头顶净空与落地时间，`src/render/stride-pose.js` 与眼位共用缓冲曲线。输入验证用 `--eyes --jump`。

- 鼠标自由转头和边缘转向速度见 `src/ui/eye-look.js`，画面外的留黑区及按钮边界由 `src/ui/input.js` 区分。以鼠标指向缩放的透视计算在 `src/render/eye-camera.js`。浏览器验证用 `--eyes --look`。

- `render/eye-hands.js` 在原始握持控制点之间细分手指和手掌，`eye-body.js` 在眼高、镜面和离开场景时切换。接触点与闭拳形变见 `tests/first-person-hands.test.mjs`。

- 窗下盆栽的落脚点和湿度见 `core/step-over.js`、`core/window-ivy.js`。交互由 `ui/window-ivy.js` 分发，`render/eye-planter.js` 画盆土，`cup-motion.js` 计算杯口。运行 `tests/farmstead.mjs` 的 `--eyes --ivy` 分支检查浇灌。

- 两个浴室的镜片共用 `render/eye-mirrors.js` 的离轴相机。人物本体和镜中姿势见 `eye-body.js`，主卫取景、照镜和灯具分开核对。
- `render/hay-roll.js` 和 `feed-portions.js` 生成谷仓储料与小捆，`ui/eye-actions.js` 将货架、草卷、柴堆等实体连接到 `farm-use.js`。用 `--eyes --bale --native` 核对贴图、取料和库存。

- [默认机位与鼠标缩放](requests/正篇机位与缩放.md)由 `ui/game-start.js` 选择，`ui/input.js` 换算画布坐标，`render/manor-camera.js` 保持鼠标下的场景点，`ui/room-pointer.js` 处理点击和寻路。显式传 `view=eyes` 时使用[第一人称](requests/第一人称正篇.md)的 `render/eye-camera.js`、`eye-target.js` 和 `ui/eye-actions.js`。
- 房屋剖面从 `eye-enclosure.js` 进入。墙体与檐顶在 `eye-lining.js` 和 `eye-roof.js`，窗位见 `home-windows.js`，固定上亮与间接采光分别见 `eye-transoms.js` 和 `eye-daylight.js`，六盏室内吊灯由 `eye-pendants.js` 接入原开关系统。
- 人物近景使用 `eye-detail.js`、`eye-detail-nearby.js` 和 `inspection-stage.js`。转肩、跨步与门洞通行见 `core/passage-stride.js`、`step-over.js`、`manual-walk.js`。键鼠验收执行 `node tests/farmstead.mjs 独立英文目录名 --eyes --controls`，眼高原帧使用 `--eyes --native`。这两项各用一个新目录。

- [本轮试玩、测试范围与残项](正篇三百项试玩意见.md)。菜单指针走 `title.js`、`title-art.js` 和 `title-keepsakes.js`，复测 `tests/title-hover.mjs`。
- 开局热汤由 `opening-soup.js` 接 `hot-dishes.js`，托碗动作在 `serving-pose.js`。近景衣物由 `inspection-tailoring.js` 绑定 `inspection-shell.js` 和 `inspection-belt.js`，造型裤腿净空见 `portrait-studio/arm-clearance.js`。可跑 `node tests/inspection-detail.mjs --waist`。
- 足下接触从 `foot-plants.js` 到 `wildflowers.js`，三维花冠与局部贴图查 `flower-geometry.js` 和 `flower-surface.js`。复核用 `node tests/farmstead.mjs fresh-tag --return-scenes`，替换目录标签避免重写。

## 家庭作息与户外照料

- [UE 原生户外生态](requests/原生户外生态.md)由 `ManorWeather`、`ManorEcology` 和 `ManorEcologySave` 提供。Dusk 的 `PineveilPlay.cpp` 和 N01 的 `ManorSurveyResident.cpp` 按会话时钟推进。`ManorSlots.cpp` 管共享户外快照与 Dusk 读写，`ManorSurveyCheckpoint.cpp` 管 N01 恢复。隔离机器授权后用 `node tools/native-ecology.mjs Rules` 验证 `Unreal/Tests/ManorEcologyRules.cpp`。`tools/estate-hen-bind.mjs`、`outdoor_assets.py` 和 `outdoor_world.py` 属于独立资产探针。原型[十年合账](requests/户外经营试算.md)仍需补齐未交接依赖。

- `src/core/leisure.js` 记录到达后的闲时活动、时长和当日历史，`estate-controls.js` 在参数板显示最近三项。家庭行动由 `daily-life.js` 排程，忙碌和生理需要优先。
- `src/core/animal-needs.js` 定义个体、摄食、供水份额和健康，`livestock.js` 维护饲料、咬合时间和位置，`pen-sips.js` 维护饮水路径、吞咽时刻和分次扣水。`pen-visit.js` 用同一位置判断点击，`src/ui/farm-use.js` 负责查看或携饲料前往。规则见 `tests/animal-needs.test.mjs` 和 `tests/pen-sips.test.mjs`。实机运行 `node tests/farmstead.mjs sip-check --pen-drink`，另用 `--sweep --valve --channel --areas=pen` 核对两槽供水。取图时换用空闲的输出目录名。
- `src/core/orchard-care.js` 维护果树根区和旱情。浇水沿用 `tree-work.js` 的接近和动作完成逻辑。水杯与阀门共用 `src/render/water-jet.js`。给 `tests/farmstead.mjs` 传入独立批次名和 `--living --sweep --care --areas=oakwood`，核对点击目标、饲料、水杯和根区水量。
- `node tools/estate-quality.mjs` 分开统计原始尺寸和同名高清版。追加 JSON 输出路径可查来源分类及 GLB 内嵌图对应的材质编号、通道和 UV。造型卡片单列，正篇实际显示仍需查对应机位的绘制记录。资产目录由 `tools/estate-scan-index.mjs` 生成，转换见 `tools/estate-masters.mjs`。近景加载与回收见 `src/render/estate-detail.js`。

## 庄园取帧

树木实例见 `src/render/forest-specimens.js`，针叶网格、材质和窗面采样见 `src/render/pine-sprays.js`。以 `--areas=sprays,pinestand,pine` 核对枝叶、林地与树干。使用 `tools/estate-frame-audit.mjs` 和 `tools/estate-frame-review.mjs` 的 `--archive` 选项可在保留旧报告的同时重验历史原图，命令见[百项核验](正篇百项试玩核验.md)。

牛棚水槽在 `src/core/pen-water.js` 管储量、开关与过夜结算，`src/render/pen-water.js` 管水柱、水位和阀柄。井周铺石与植物共用 `src/core/well-site.js`，`src/render/well-apron.js` 管网格和潮湿表面。地毯转换见 `tools/estate-carpet.mjs`。使用 `tests/farmstead.mjs` 的 `--sweep --valve` 复测栏外开关，`--timed` 记录原生画幅帧时间。`tools/estate-frame-audit.mjs` 核对原图和绘制记录，`tools/estate-frame-review.mjs` 生成可切换机位的本地对照页。

正篇 8K 近景、庭院实物与分区核验见[正篇画质与交互核验](正篇画质与交互核验.md)。`src/render/estate-detail.js` 选择当前视野内的材质并回收位图，`leaf-master.js` 管理叶面原图采样。雨水、柴架和筒仓的状态与站位在 `src/core/farm-fixtures.js`，操作从 `src/ui/home-actions.js` 进入，`estate-verge.js` 和 `estate-farm-silo.js` 更新实物与握点。

卧室收纳、就寝与过夜、厨具、烟机、餐椅和日照的入口与验证见[卧室与餐厨](卧室与餐厨.md)。
窗扇、帘、书、药箱和打火机的操作与归位见[家中物件与窗帘](家中物件与窗帘.md)。卫浴和清扫见[室内尺度、清洁与洗浴](卧室与餐厨.md#室内尺度清洁与洗浴)。
独立第一人称室内试玩保留在 `preview/first-person` 分支，入口是该分支的 `public/eye.html`，说明见同一分支的 `docs/requests/first-person.md`。
工具架位置在 `src/core/house-stations.js`。玩家和日程共用 `src/core/floor-care.js` 的扫拖记录，玩家操作入口为 `src/ui/cleaning.js`。
卫浴托架和泵瓶定位在 `src/core/wash-layout.js`，装配和卷巾分别在 `src/render/washroom-fittings.js`、`src/render/bath-linen.js`。

以下代码和命令均从仓库根目录定位。先查一项，再读相关函数和直接调用处。

- `node tools/code-map.mjs 喝水` 按关键词查最多五条记录。搜索时也可用文件名，如 `drinking.js`。
- `node tools/code-map.mjs src/ui/room-objects.js` 查看行数、字节量、直接依赖、引用方和函数起始行。行号为文本定位提示，静态依赖通过 Node 的模块解析器提取，不执行游戏逻辑。
- `node tools/code-map.mjs --largest` 按 UTF-8 体积查看前十个文件。行数与字节用于估算阅读成本，各模型的实际 token 数会有差异。
- `node --test tests/maintainability.test.mjs tests/boundaries.test.mjs` 检查静态循环依赖、渲染层反向依赖界面、入口反向依赖、规则层隔离与文件规模。覆盖 `src/` 和 `portrait-studio/` 的运行时 JS。动态加载还要跑对应入口用例。
- 新模块的默认检查值为 320 行、16 KiB，存量超限文件在测试中单列。拆分后移除相应例外。先按数据归属和生命周期划分，再决定文件大小，勿用压行绕过检查。

| 要改的内容 | 从这里开始 |
| --- | --- |
| 正篇启动、存读与帧循环 | `src/vigil.js` 组装当前一局，推进模拟与渲染。`src/ui/game-start.js` 负责语言、入口、种子和单夜预览，`threshold.js` 管加载状态和首帧交接，`play-commands.js` 处理菜单优先级和全局快捷键。验证 `npm run campaign` 和 `npm run smoke`。 |
| 正篇并行载入 | `src/render/lodge-style.js`、`cast.js` 准备人物与场景，`estate-stock.js` 预取畜栏模型，`estate-surfaces.js` 共享扫描图与叶片图源，`estate-upload.js` 分批上传，`estate-programs.js` 预编译树影、蒙皮与轮廓，`estate-warmup.js` 核验首次实绘。运行 `node --test tests/estate-loading.test.mjs tests/estate-warmup.test.mjs`。 |
| 第一人称走动与转向 | `src/core/aisle-step.js` 管沿墙和窄路纠偏，`sofa-vault.js` 判定翻越，`vault-step.js` 推进腾空和落地。`src/ui/eye-look.js` 处理转头，`src/render/eye-detail-nearby.js` 预热同场人物，`estate-visibility.js` 管人物可见性，`eye-outdoor-culling.js` 排除实墙背后被完全挡住的室外批次。参数和复测见 [第一人称正篇](requests/第一人称正篇.md)。 |
| 入口偏好与观察中断 | `src/ui/display-settings.js` 按设备记忆语言、声音和动效。`inspection.js` 处理加载中退出，`inspection-guide.js` 显示日常小图、身体取景范围与方位。用 `node tests/entry-continuity.mjs` 验证跨画风、回标题及换人。 |
| 观察与物品交接 | `src/core/inspection-bearing.js` 计算位置和视角，`inspection-handoff.js` 校验可递接条件。`src/ui/inspection-items.js` 处理出示、拉链和物证。`src/render/pack-handle.js` 与 `inspection-transfer.js` 共用提手握点，`inspection-handoff.js` 驱动近景，`inspection-preview.js` 和 `inspection-receive.js` 同步小图中的两人和包，`inspection-pockets.js` 绘制隔层。验证用 `node --test tests/inspection-pack.test.mjs` 和 `node tests/inspection.mjs`。 |
| 物件与观察材质 | `src/render/inspection-keepsakes.js` 建实体物件，`inspection-pockets.js` 管提起和转动，`inspection-stage.js` 接入 `estate-detail.js` 的高清通道缓存。`node tests/inspection-detail.mjs` 核对主图与小窗大小、材质上传、释放和退出。见[复核记录](观察与认知复核.md)。 |
| 思考与自评 | `src/core/reflection.js` 仅读取已获得的线索并记忆回想进度，`self-knowledge.js` 区分自评、经历与真值。验证用 `node --test tests/reflection.test.mjs tests/self-knowledge.test.mjs`。 |
| 床边与住户分工 | `src/ui/bedroom.js` 处理床边休息和过夜，`resident-chat.js` 提供当面分工，`reports.js` 绘制夜间安排。用 `node tests/bedside.mjs` 验证未回应门铃时连续过夜，用 `npm run campaign` 检查读档和多日流程。 |
| 选人、对话、观察与复查 | `src/ui/visit-session.js` 维护当前人物、视角、动作与复查会话，`visitor-dialogue.js` 处理话题与口供，`visit-panels.js` 管字幕、问题和提示时钟，`visit-overlay.js` 管相卡、操作区和定位。验证 `node tests/person-menu.mjs`、`node tests/inspection.mjs` 和 `npm run rounds`。 |
| 点击走路、场景物件与到达动作 | `src/ui/room-pointer.js` 处理点击、悬停、座位与双击升级。`room-objects.js` 统一登记簿、厨房、收音机、送汤等物件的到达与后续操作。验证 `npm run furniture`、`node tests/run-manor.mjs` 和 `npm run smoke`。 |
| 日常交互与住户闲聊 | `src/ui/life.js` 负责日常移动和动作分发，`place-options.js` 组装地点选项，`life-status.js` 刷新洗漱与疲劳提示，`resident-chat.js` 负责邀请、闲聊、回忆和约定。验证 `node tests/life.mjs`、`node tests/water-life.mjs` 和 `node tests/place-menu.mjs`。 |
| 正篇材质、受光和步态复核 | `src/render/estate-surfaces.js` 管扫描材质与木纹，`estate-craft.js` 管砌块及构件，`estate-textiles.js`、`upholstery.js` 和 `estate-fruit.js` 管织物、皮垫与果实，`estate-soil.js` 管地表。灯与接触影在 `estate-view.js` 和 `estate-weather.js`。资源来源和转换见[资产登记](ASSET_REGISTRY.md)。正篇运行 `node tests/estate.mjs --materials`、`node tests/estate-pace.mjs` 和 `node tests/estate-performance.mjs`，分别核对加载材质、正常速度步态和帧时，条件见[本轮记录](PROJECT_STATE.md) |
| 本机单机试玩与正篇三维日常 | 双击 `雾松庄园-单机试玩.cmd` 使用 `tools/play-local.mjs` 检查或启动 2050。本机原型的默认日常场景见 `src/render/estate-view.js`，房屋与设备见 `estate-house.js`、`estate-facade.js`、`estate-rooms.js`、`estate-kitchen.js`，院落与植被见 `estate-yard.js`、`estate-animals.js`、`estate-grove.js`、`estate-verge.js`、`estate-orchard.js`，光照、网格和材质见 `estate-weather.js`、`estate-craft.js`、`estate-surfaces.js`。验收 `node tests/estate.mjs`。 |
| Windows 离线包和存档迁移 | [单机说明](../desktop/README.md) 介绍 `desktop/build.mjs`、`main.mjs`、`test.mjs` 的独立构建与验收。加 `--performance` 使用 `desktop/performance.mjs` 测量独立窗口帧间隔。`public/transfer.html` 和 `src/ui/save-transfer.js` 负责用户选择、备份与导入。运行 `node tests/legacy-saves.mjs` 在内存中重建历史版本存档。 |
| 起步和视野 | `src/render/estate-warmup.js` 在载入时预热人物、阴影与轮廓材质。`mesh-buffer.js` 解码头部和地形几何。`sight.js` 与 `src/core/senses.js` 共用视野边界。运行 `node --test tests/sight-mask.test.mjs` 核对遮罩。 |
| 自制树枝和随身收放 | `src/core/branch-craft.js` 管拾取、削制与持有人，`src/render/branch-motion.js` 定义工具位置、握点与触碰，`src/ui/yard-work.js` 处理拖动。运行 `node --test tests/branchcraft.test.mjs` 和 `node tests/branchcraft.mjs` 复核。 |
| 正篇帧率与首次行走 | `src/render/estate-batches.js` 合并固定零件，`estate-craft.js` 划分植被与岩石，`estate-view.js` 控制可见范围与阴影，`cast.js` 预热材质，`cast-poses.js` 按可见人物解算姿态和交接。用 `tests/estate-batches.test.mjs`、`tests/cast-poses.test.mjs`、`tests/navigation.test.mjs` 验证。独立运行 `node tests/estate-performance.mjs` 测真实帧间隔，环境变量 `VIEWS=walk` 单测首次步行，`SCALE=1.5` 测高分屏。 |
| 庄园边界与河谷劳动 | `src/core/property-line.js`、`orchard.js`、`grounds.js`、`valley-space.js` 约束门扇、果树、林道与河谷坐标。`river.js`、`yard-work.js` 管工具尖端、可触范围及命中结算。输入与举杆、松手、入水由 `src/ui/input.js`、`src/ui/yard-work.js` 驱动。`src/render/estate-hills.js`、`estate-trail.js`、`estate-sedge.js`、`estate-river.js`、`estate-fishing.js`、`estate-woodlot.js` 管山地、河床和工具。`fishing-motion.js`、`woodlot-motion.js`、`actor-rig.js`、`arm-reach.js` 共用双手握点。`river-camera.js` 保持侧面操作与光标一致。验证 `tests/valley.test.mjs`、`node tests/valley.mjs` 和 `node tests/landscape.mjs`。 |
| UE 离线动作检查 | `tools/estate-father.mjs --table` 与 `tools/ue-table.mjs` 制作取杯动画，`tools/estate-father-check.mjs --table` 复核接触。`tools/ue-preview.ps1` 调用 `Unreal/Content/Python/preview_map.py`、`preview_check.py` 在独立 Preview 路径生成和复查关卡，保存原关卡不变。静态导出和实机验证分开记录。 |
| UE 庄园关卡与素材 | [庄园日常实机标准](庄园日常实机标准.md)。`tools/estate-assets.mjs`、`estate-cow.mjs` 处理资产，`estate-export.mjs`、`estate-father.mjs`、`estate-cow-bind.mjs` 导出。`Unreal/Content/Python/import_estate.py`、`estate_father.py`、`estate_livestock.py` 导入，`build_estate.py` 创建空白新关卡，`estate_highres.py` 调整河岸混合网格，`estate_finishes.py` 重建河水、鳟鱼和林道材质，`check_estate.py` 离屏复查；不覆盖已有美术关卡。 |
| 人物、对白、喜好、日程及异常台词 | [编剧指南](出演与剧本.md) 与 `src/stories/<角色>.json` |
| 出场、特征池、动作配置、环境事件 | `src/stories/` 下的 `night.json`、`actions.json`、`events.json` |
| 读剧本、组装人物、随机抽取及伪人偏移 | `src/core/` 下的 `catalog.js`、`characters.js`、`random.js`、`traits.js`、`trait-contracts.js` |
| 单人行为、多人协调、事件因果、追问条件 | `src/core/` 下的 `humans.js`、`household.js`、`events.js`、`encounter.js` |
| 人物点数、起居、院落、闲聊和记忆 | [人物与日常](人物与日常.md)。`src/core/` 下的 `nature.js`、`daily-life.js`、`grounds.js`、`small-talk.js`、`recollections.js`。话题在 `src/stories/small-talk.json`。人物浮窗与场景交互在 `src/ui/nature-panel.js`、`src/ui/life.js` 和 `public/life.css`。验证用 `tests/life.test.mjs` 和 `tests/life.mjs` |
| 空闲活动与试玩 | `src/core/leisure.js` 按岗位和技能调度，记录实际到达的活动。专项 `tests/leisure.test.mjs`。多条浏览器路线通过 `tests/play-session.mjs` 共用 PORT 与 INSPECTION_OUTPUT，见[百项核验](正篇百项试玩核验.md)。 |
| 牛、鸡鸭与果树养护 | `animal-needs.js` 管个体、咬合后的饱腹和跨日供水健康。`livestock.js` 提供进食时间、姿势和谷粒分布。`husbandry-controls.js` 接库存参数。`orchard-care.js` 管根区蓄水与干旱，`tree-work.js` 校验拿杯浇树，`cup-motion.js` 管手杯动作。运行 `node --test tests/animal-needs.test.mjs tests/orchard-care.test.mjs tests/livestock.test.mjs tests/farm-contact.test.mjs`。 |
| 人物数值可见性 | 正篇 P 默认只读本人。`src/ui/nature-panel.js` 管人物窗，`relationship-panel.js` 管主观评价。显式 `?stats=edit` 保留本机旧编辑入口。验证 `tests/person-controls.test.mjs` 与 `tests/water-life.mjs` |
| [左侧参数板](日常参数与谷仓.md) | `src/ui/estate-parameters.js` 与 `public/estate-parameters.css` 管显示和输入，`src/core/estate-controls.js` 分派到 environment、person、scenery 对应的 controls 模块。环境覆盖在 `environment-preview.js`，库存和门扇受原规则约束。验证 `tests/parameters.mjs` 与 `tests/estate-controls.test.mjs` |
| 身体需求与体型 | `src/core/body-needs.js` 管困意、身体疲劳、清洁与如厕，`exertion.js` 管跑步和休息，`washroom.js` 管排队。`src/render/keeper-fit.js` 按杯沿口点校准头模。验证 `tests/body-needs.test.mjs`、`tests/keeper-fit.test.mjs` |
| 正篇连续庄园与门廊 | `src/core/property-space.js` 统一脚下坐标，`grounds.js` 与 `household.js` 处理穿门和来客到达，`src/render/property.js`、`iron-gate.js`、`manor-camera.js` 与 `illustration.js` 共用地图和镜头。用 `tests/property.test.mjs`、`node tests/continuous.mjs` 检查行走、存读和过门，追加 `--record` 可在 E 盘录制 |
| 庄园围栏与铁门 | `src/core/property-line.js` 定义闭合院界、门扇尺寸和开启范围。`src/render/estate-perimeter.js` 构建石基、立柱和铁栏，`estate-yard.js` 驱动门扇。通行与门扇间距见 `tests/valley.test.mjs`，全景见 `node tests/estate.mjs`。 |
| 外围范围验证 | `src/core/country-space.js` 定义尺度与分区，`country-path.js` 接院外道路，`src/render/estate-country.js` 是外围验证原型。用 `node --test tests/perimeter.test.mjs tests/estate-reach.test.mjs` 核对辖区及往返，`node tests/estate-reach.mjs` 抽查四向实机。当前仅验证范围，视觉未通过。 |
| 正篇庭院地面 | `src/render/estate-yard.js` 管土路走向、路肩和碎石，`estate-weather.js` 混合泥土、落叶与局部积水反光。用 `node tests/courtyard-earth.mjs` 复看出门后的昼夜和近景。 |
| 跑步、疲劳与休息 | `src/ui/input.js` 将双击升级为跑步。`src/core/room.js` 累计里程，`exertion.js` 处理耐力、喘息及强制休息，`provisions.js` 管精力保底和归零判定。`src/core/run-cycle.js` 插值脚踝和骨盆轨迹，`gait.js` 处理落脚和改向，`src/render/actor-rig.js` 处理摆臂、疲惫步态和坐地。验证用 `node --test tests/run-cycle.test.mjs tests/exertion.test.mjs`、`node tests/estate-pace.mjs` 和 `node tests/run-manor.mjs --steps`。 |
| 物件动作气泡 | 正篇悬停与点击共用 `src/ui/room-pointer.js`。可用动作见 `room-offers.js`，气泡与动图见 `action-bubbles.js`、`action-glyph.js` 和同名样式。实物投影见 `door-target.js`、`porch-ground.js`、`jar-target.js`、`src/render/door-positions.js` 和 `lamp-switches.js`。调料架共用 `src/core/spice-layout.js`。入口验收 `node tests/action-bubbles.mjs`，详见[物件动作气泡](requests/物件动作气泡.md)。 |
| 正篇物件视野与菜单 | `src/core/interaction-range.js` 复用 `senses.js` 判断视野和操作距离，`src/ui/place-menu.js` 与 `public/place-menu.css` 管图标、锚点和两级选择。`src/ui/place-options.js` 生成现场选项，`src/ui/life.js` 分发意图，`yard-work.js` 与 `heat-panel.js` 提供家务及端菜选项。拖动找路见 `tests/ground-input.mjs` 和 `node tests/valley.mjs`。放行后原地等候见 `tests/free-choice.test.mjs`。其他测试见 `tests/interaction-range.test.mjs`、`node tests/place-menu.mjs`、`tests/courtyard.mjs` 和 `tests/hot-meal.mjs`。 |
| 声源、听距与声音辨认 | `src/core/hearing.js` 从步态、家务和事件采集声音，依据听距与熟悉程度辨认。`room-acoustics.js` 复用 `room-sight.js` 的门洞和隔墙，按材质、通行和开度计算增益与高频衰减。`recollections.js` 与 `senses.js` 共用听距。人物落脚轻重在各自剧本的 `animation.tread`。混音见 `src/household-audio.js`、`src/ambience.js`。脚印、透明度及避让见 `src/ui/hearing.js`，动作图案与节拍见 `src/ui/household-marks.js` 和 `public/hearing.css`。门铃仅发声一次。验证见[来客与室内听觉](requests/来客与室内听觉.md)、`tests/footfalls.mjs` 和 `tests/courtyard.mjs`。 |
| 洗漱、家务与镇民电话 | `src/core/washroom.js` 管两处排队和使用，`yard-work.js` 管家务结算，`neighbours.js` 与 `src/stories/neighbours.json` 管来电和包裹。操作见 `src/ui/life.js`、`yard-work.js` 与 `directory.js`。用 `tests/courtyard.mjs`、`tests/neighbours.mjs` 验收 |
| 观察穿脱与造型衔接 | `src/render/inspection-dressing.js` 与 `inspection-coat.js` 处理穿脱和手部握点。验证用 `node portrait-studio/actor-detail-test.mjs lodge geometry close wear` |
| 温度、蒸汽与防烫用品 | [温度与端菜](人物与日常.md#温度与端菜)。`src/core/temperature.js` 管热量与环境，`hot-dishes.js` 管取用、端菜和归还，`handling.js` 管递汤。表现见 `src/render/kitchen-heat.js` 和 `kitchen-textiles.js`，操作见 `src/ui/heat-panel.js` 和 `public/heat.css`。验证用 `tests/temperature.test.mjs`、`node tests/hot-meal.mjs` 和 `node tests/hot-meal.mjs --towel` |
| 第一人称菜畦 | [菜畦操作](人物与日常.md#第一人称菜畦)。`src/core/garden.js` 管土壤、种子、熟练度、农具与目击。`src/ui/life.js` 接入 `src/ui/garden.js` 和 `public/garden.css`。`src/render/garden-view.js` 管相机与拾取，`garden-earth.js`、`garden-plants.js`、`garden-gear.js` 管地形、植株与工具，`garden-verge.js`、`garden-lens.js` 和 `garden-craft.js` 管周边与材质。规则用 `tests/garden.test.mjs`，正篇用 `node tests/garden.mjs`、`node tests/courtyard.mjs`。 |
| 水井、饮水（喝水）与归置 | `src/core/drinking.js` 管取水、接水喝、杯子归属、目击与收拾，`daily-life.js` 协调日程。交互见 `src/ui/drinking.js` 和 `public/drinking.css`，相机占手见 `src/ui/field-camera.js`。俯视绘制兜底见 `src/render/yard-well.js`，`cup-positions.js` 共用杯架和桌面坐标，模型见 `water-models.js`、`stone-well.js`、`enamel-cup.js` 和 `cup-motion.js`。用 `tests/water-life.test.mjs`、`node tests/water-life.mjs`、`node tests/cup-access.mjs` 检查结算、读档、移动改点和图标 |
| 饭前提醒、传话和赴席 | `src/core/daily-life.js` 推进做饭与用餐，`src/core/meal-calls.js` 管提醒、托人叫饭和应答，台词在 `src/stories/meal-calls.json`。验证用 `tests/meal-calls.test.mjs`、`node tests/meal-calls.mjs` 和 `node tests/hot-meal.mjs --towel --calls`。 |
| 人物技能、动作门槛、家具占地和座位 | `src/stories/skills.json`、`actions.json`、`furniture.json` 与 `src/core/skills.js`、`furniture.js` |
| 行走、碰撞、站稳、开箱和递物 | `src/core/room.js` 推进路线和餐椅绕行，`navigation.js` 管地面和家具，`walk-plane.js` 换算脚点，`traffic.js` 管人物避让，`seat-actions.js` 管起坐，`gait.js` 管脚步，`handling.js` 管开箱和交接。验证见 `tests/walk-plane.test.mjs` |
| 壁炉与取暖 | `src/core/hearth.js` 提供炉台尺寸、禁行范围和炉前站位。`estate-rooms.js` 据此建模，`room.js` 处理通行与落点，日程用 `hearth` 指定站位。运行 `node --test tests/hearth.test.mjs` 和 `node tests/hearth.mjs`，单夜另加 `--classic`。 |
| 起居室近景 | `src/render/hearth-masonry.js` 管砌石与拱券，`hearth-mantel.js` 管炉架、挂饰和烛台，`hearth-fire.js` 管柴架、炉火和火星，`hearth-ivy.js` 管垂植。`hearth-chair.js` 供单人椅装配皮面，`parlour-tv.js` 按原电视机位装配木柜、显像管与旋钮。扫描出处见[资产登记](ASSET_REGISTRY.md)。 |
| 正篇建筑比例和动线 | `src/core/estate-layout.js` 管电视、卫生间入口和谷仓定位。`door-space.js`、`doorways.js` 管前门、铁门和仓门的通过、让行与关门。`src/ui/farm-use.js` 接点击。验证 `tests/doorways.test.mjs` 和 `tests/estate-layout.test.mjs` |
| 谷仓与喂养 | `src/core/barn-space.js`、`barn-ladder.js`、`livestock.js` 管站位、攀爬、取料与进食。`src/render/estate-barn.js`、`estate-barn-interior.js`、`farm-motion.js`、`feed-portions.js` 负责表现。实机步骤见[日常参数与谷仓](日常参数与谷仓.md) |
| 院内奶牛 | `src/render/estate-animals.js` 放置牛和草料，`dairy-cow.js` 在网页模型载入时调整体形、抬头及啃草姿态。用 `node --test tests/dairy-cow.test.mjs` 检查一轮动作的蹄底和鼻端。 |
| 俯视骨骼、画风和画面合成 | `src/render/actor-rig.js` 共用姿态，`actor-contacts.js` 管握点和座位，`long-prop.js` 管长道具，`lodge-style.js` 切换，`illustration.js` 合成，`lodge-occlusion.js` 管前后遮挡，`props.js` 道具，`lens.js` 镜头。接口和验证见[动作与建模](动作与建模.md) |
| 室内家具与餐具 | `src/render/interior-models.js` 建家具网格，`interior-craft.js` 管工艺和材质，`interior-pass.js` 管家具投影及遮挡，`tableware.js` 管餐具。空房底图为 `public/art/interior-shell.png`。用 `tests/interior-models.mjs` 检查平移和遮挡 |
| 正篇前台内墙 | `src/render/estate-rooms.js` 定位隔墙和柜子，`reception-wall.js` 建传菜窗、木饰面及台板。运行 `node tests/reception-wall.mjs` 检查窗洞、遮挡和圆凳入座。 |
| 人物造型 | `src/render/cast.js`、`sculpt.js`、`surface.js` 处理立体造型。`miniature-portrait.js` 用既有头模配准四人的日常五官、眼球与表情，`miniature-strands.js` 生成发束和盘发。`miniature-head.js` 提供图集和眼镜，头模不可用时复用 `miniature-profile.js` 和 `miniature-hair.js`，`miniature-costume.js` 与 `miniature-fabric.js` 处理服装。可选版画用 `woodcut-cast.js`、`woodcut-puppet.js` 和 `woodcut-portrait.js`，认人头像复用同一图集索引。`node tests/daily-portraits.mjs` 检查四人日常头模、眨眼和多角度对照，`node tests/person-menu.mjs` 验证实机相卡与观察返回 |
| 鞋靴与接地 | `src/render/footwear.js` 负责左右鞋楦、靴筒随动和鞋底接触，`miniature-costume.js` 接大厅步态，`inspection-person.js` 接观察站姿。造型室 `?view=boots` 打开鞋柜，`?view=feet` 查看训练服下的裸足。运行 `node tests/footwear.mjs` 与 `node tests/inspection-leg.mjs` 检查落脚和脚踝拾取。 |
| 输入、场景标记、对话界面和回顾 | `src/ui/` 下的 `input.js`、`overlay.js`、`dialogue.js`、`results.js` |
| 选人、分组交谈、行为与关系 | `src/core/conversation.js` 管话题、动作和广播解锁，`temperament.js` 管固定与生成缺点，`relationships.js` 管双向关系、情绪和共同经历。`src/ui/identity-card.js` 共用选人和核验相卡，分组界面见 `question-book.js`、`relationship-panel.js` 和 `public/question-book.css`，渲染见 `src/render/identity-photo.js`、`social-pose.js`。规则测 `tests/social.test.mjs`，实机测 `tests/person-menu.mjs`、`tests/relationships.mjs`、`tests/question-book.mjs` 和 `tests/dialogue.mjs`。 |
| 字幕与观察提问 | `public/dialogue.css`、`flourish.svg` 和 `dialogue-crown.svg` 管字幕、花饰和提问区。`src/ui/dialogue.js` 维护滚动提示。用 `node tests/dialogue.mjs` 检查大小窗口、追问、回顾和退出。 |
| 环视、脱外套和翻找 | `src/ui/inspection.js` 管理一次观察，`src/render/inspection-stage.js` 管镜头和命中，`inspection-person.js`、`inspection-head.js`、`inspection-hair.js` 管身体、头部和毛发。角色 `appearance.search` 对应 `src/stories/search.json`，物证和故事条件见 `src/core/search.js` |
| 观察位置与手部 | `src/render/inspection-orbit.js` 管眼高、环绕及局部放大，`inspection-space.js` 和 `inspection-room.js` 管门廊、室内和遮挡。`portrait-studio/hands.js` 管手模及材质，`phone-grip.js` 管握持、触屏和滑动形变，`sixth.js` 管第六指与掌缘连接。手型与线索测 `tests/phone-grip.mjs`、`tests/sixth-digit.mjs` 和 `tests/hand-traits.test.mjs` |
| 手机动作包 | `src/core/phone-actions.js` 管掏取、查看、递出、等待和收回，`src/vigil.js` 每帧推进一次。`src/render/phone-motion.js` 给俯视和观察共用，`inspection-gesture.js` 建立近景手机，`phone-display.js` 管实际屏幕。用 `tests/phone-attention.mjs` 验收真实入口，`tests/phone-motion.mjs` 录制见[三维观察](三维观察.md) |
| 主角手持相机 | `src/render/field-camera.js` 复用 HUD 绘图面，`camera-body.js`、`camera-optics.js` 装配机身及镜组，`camera-hardware.js`、`camera-finish.js`、`camera-engraving.js` 负责零件、材质和铭文。`camera-light.js` 管第一人称和俯视补光，观察沿用 `inspection-stage.js`。`src/ui/field-camera.js` 取景，`camera-media.js` 从游戏画布和混音录制，`camera-roll.js` 回放。`/camera` 由 `camera-card.mjs` 独立存储。用独立端口 PORT 和 E 盘测试目录 PINEVEIL_MEDIA 启动 server.mjs 后，同端口运行 `node tests/field-camera-model.mjs --large` 查模型或 `node tests/field-camera-play.mjs` 查第一人称拍摄。 |
| UE 角色与网页头模 | [三维观察](三维观察.md)。独立工程 `Unreal/Pineveil.uproject`，`Content/Python/household.json` 以剧本编号关联角色。`tools/inspection-faces.mjs` 转换几何，`inspection-ao.mjs` 烘焙遮蔽，`inspection-uv.mjs` 校验 UV，`inspection-textures.mjs` 转换贴图。网页和 UE 的实机验收分别记录 |
| 独立捏脸与体型 | [造型室](../portrait-studio/进度.md) 由 `portrait-studio/server.mjs` 在本机 2051 端口运行。`schema.js` 校验造型，`model.js` 组装脸、身形、毛发和皮肤，`preview.js` 仅在造型室的游戏预览中应用。人物 JSON 保存在本机，不能参与抽取。 |
| 造型室角色库与头模融合 | `portrait-studio/portraits.js` 定义完整底稿，`library.js` 管预览、原件与副本，`anatomy.js` 定义分区与细调，`identity.js` 按同拓扑网格混合。`face-studies.js` 管脸型起点和按部位随机微调。用 `library-test.mjs` 验证切换、退出及另存，`studies.mjs` 看同机位实机对照。 |
| 造型室胡须和眼唇 | `portrait-studio/beards.js` 定义胡型与分区，`whiskers.js` 将胡须绑定到脸部三角面，`features.js` 管眼唇预设，`sculpt.js` 塑形，`face-panel.js` 展示选项。用 `beard-cards.mjs --publish` 更新缩略图，`features-test.mjs`、`parts-test.mjs` 和 `audit.mjs` 验证实际画面。 |
| 造型室眼部细节 | `portrait-studio/eyes.js` 管瞳孔、虹膜与眼白受光，`lashes.js` 沿上下眼睑绑定睫毛，`surface.js` 与 `sculpt.js` 共用闭眼修正。大小与眼皮预设独立，`features-test.mjs` 逐一验证组合与存读。 |
| 低头与试装 | `src/render/inspection-neck.js` 管颈根绑定与喉结，`inspection-posture.js` 管视线和颈肩协调，`inspection-hair-motion.js` 管发尾下垂和后领避让。`inspection-shirt.js` 管衬衫胸背、翻领、纽扣和胸袋。造型室 `?view=shirt` 打开内搭斜侧机位，低头预览不写入角色。用 `node portrait-studio/neck-test.mjs --record` 在 E 盘生成动作对照，游戏观察另跑 `node tests/inspection.mjs`。 |
| 造型室脸型、胖瘦与面部笔触 | `portrait-studio/face-fields.js` 定义局部参数，`face-studies.js` 与 `build-presets.js` 定义组合。`identity.js` 分配体积，`sculpt.js` 和 `fitting-shape.js` 分别变形。用 `detail-panel.js` 在中性头模上拾取落点，`face-paint.js` 生成皮肤和胡须遮罩，`detail-data.js` 校验存档。运行 `detail-test.mjs`、`fit-geometry.mjs` 和 `nose-study.mjs` 检查。 |
| 造型室贴图库 | `portrait-studio/map-library.mjs` 只在本机服务读取 DCC 头图和按内容编号保存导入图。`map-panel.js` 管导入，`skin-maps.js` 管材质切换和实际分辨率。独立验证端口 2052，测试临时目录只用 E 盘。`map-test.mjs` 使用诊断 PNG 检查 4K、8K 上传，不用诊断图评价肤质。 |
| 角色背景故事 | `portrait-studio/story-editor.js` 管保存窗口和本地富文本编辑，`story.js` 校验故事格式和生成摘要。故事仅用于角色档案，长文存取和游戏预览用 `node portrait-studio/story-test.mjs` 验证。 |
| 造型室手模与训练服 | `portrait-studio/hand_mesh.py` 从本机身体 DNA 生成 E 盘缓存，`hands.js` 共用手型，`fitting-shape.js` 管体型形变，`fitting.js` 和 `training-kit.js` 管完整身体和训练服。`palm-pattern.js` 管独立掌纹编号，`palm-surface.js` 在手模原始坐标上生成掌纹与指纹，`?view=palmDetail` 和 `?view=finger` 打开特写。验收运行 `palm-test.mjs`、`fit-test.mjs` 和 `fit-geometry.mjs`，部件与滑块用 `parts-test.mjs` 和 `audit.mjs`。 |
| 造型室衣橱 | `portrait-studio/clothes.js` 登记单品和套装，`closet-panel.js` 管试穿，`wardrobe.js` 管部件与轮廓，`textiles.js` 管面料。用 `closet-cards.mjs` 生成实拍缩略图，`wardrobe-test.mjs` 和 `test.mjs` 验证换装、存读与游戏预览。 |
| 造型室配饰 | `portrait-studio/ornaments.js` 管款式与套组，`jewelry.js` 与 `eyewear.js` 生成几何，`accessories.js` 绑定头模，`jewel-fit.js` 校验尺寸与塑形，`accessory-panel.js` 管分侧编辑。缩略图用 `jewel-cards.mjs`，验收用 `accessory-test.mjs`、`jewel-audit.mjs`、`piece-audit.mjs`。运行全部逐项测试后用 `audit-report.mjs` 汇总到 E 盘。 |
| 顾卫东观察细节 | `src/render/inspection-mesh.js` 读取网格与眼球，`inspection-skin.js` 管近景皮肤，`inspection-locks.js` 和 `inspection-stubble.js` 管发绺、眉毛和胡须。`inspection-hands.js`、`inspection-coat.js`、`inspection-pack.js` 分管手部、衣领和背包。顾卫东对照 `gu.webp`、`gu-barn.webp`、`gu-turn.webp` 检查侧脸和全身比例 |
| 登记和复查 | `src/stories/scenes.json`、人物的 `visits` / `afterAdmission`、`src/core/rounds.js`、`src/ui/rounds.js` |
| 标题与收藏册 | `src/ui/title.js`、`title-art.js`、`display-settings.js`、`archive.js` 和 `src/render/title-keepsakes.js`。进入正篇后由 `hud-renderer.js` 将菜单的绘图上下文交给手持相机。运行 `node tests/manor-opening.mjs`，英文另加 `--english`。 |
| 管理页、远行与调查界面 | `src/ui/` 下的 `campaign-pages.js`、`operations.js`、`travel.js`、`fieldwork.js`、`reports.js` 和 `public/manor.css`、`manor-hud.css`、`ledger.css` |
| 生存、物价、岗位、地区和解锁 | `src/stories/survival.json`、`archive.json`，`src/core/estate.js`、`provisions.js`、`expeditions.js`、`fieldwork.js` 和 `src/ui/findings.js` |
| 日常镜头、走跑、雨具、采花、开灯与卧室 | [庭院风雨与居家操作](庭院风雨与居家操作.md) 说明按键、状态、动线与正篇验收。入口见 `src/ui/walking-keys.js`、`src/ui/home-actions.js`，规则见 `src/core/home-gear.js`、`rain-cycle.js` 与 `bedroom-passages.js`。 |
| 雨压和叶面 | [庄园林木和采摘](庄园林木和采摘.md) 记录树种与图集。`src/core/home-gear.js`、`canopy-weather.js` 保留水量与脱落。`src/render/rain-strikes.js`、`plant-bending.js`、`leaf-surface.js` 处理命中、形变和可见水珠。`src/render/leaf-detail.js` 按需加载、混合和释放近景叶脉。 |
| 草地和花 | `src/core/plant-index.js` 分区查询，`foot-plants.js` 处理鞋底接触、拔取和恢复，`src/render/plant-stands.js` 同步实例。`src/ui/field-intent.js` 管右键和点自己，`home-actions.js` 管走近及伸手。实测入口 `tests/field-study.mjs`。 |
| 自我认识和礼让 | `src/core/self-knowledge.js`、`self-opinion.js`、`reflection.js` 管体验、说法与思考，`src/ui/self-talk.js`、`self-radar.js` 管交互和六维图。`traffic.js` 调用 `right-of-way.js` 协调迎面避让。 |
| 天气预报、应对代价与结算 | `src/stories/hazards.json` 和 `src/core/weather.js`，界面见 `src/ui/weather.js` |
| 夜间案件、视野、声音衰减 | `src/core/inquiry.js`、`senses.js` 与 `src/render/sight.js`、`clock.js` |
| 跨天操作、存档、跨局图鉴 | `src/ui/campaign.js` 调度，`src/core/checkpoint.js` 序列化和恢复，`src/ui/library.js` 本地读写 |
| [多语言与交付检查](多语言.md) | `src/stories/locales.json` 登记主包与分包，`src/languages.js` 负责加载与回退，`src/ui/localized-view.js` 刷新常驻界面，`tools/check-locales.mjs` 负责发行校验。 |
| 日常问答与来电翻译 | `src/ui/spoken.js` 显示交谈和回忆，`src/ui/contact-words.js` 将通讯录、来电、包裹和回信与 `village` 语言分包对应。换语言保留原来的名字、请求和剧情。 |
| 加载与环境音效 | `src/ui/loading-scene.js` 依据加载阶段切换提示与背景，`src/ui/threshold.js` 控制首帧交接，`src/ambience.js` 管环境声。用 `node tests/loading-motion.mjs` 模拟慢加载，验证扫光进度边界、切景与减少动效。实机进场另用 `node tests/manor-opening.mjs`。 |

### 主卫、储藏和门廊
- `src/core/primary-bath.js` 定义主卫边界和门洞。`wash-layout.js` 定义洁具和通道。`src/render/primary-suite.js` 组装主卫。`src/core/room-sight.js` 给日常人物、观察与门扇提供共用的视线和通行判断。
- `src/core/house-stations.js` 统一工具挂钩、站位和朝向。`src/render/entry-bay.js` 将门槛投影到外墙、屋顶和门廊。`estate-grade.js` 给人物、鞋底与地面物件取得同一阶高。
- 无头视频和四张原生静帧用 `node tests/farmstead.mjs entry03 --house-replay --east` 录制。标签需未使用，产物在 E 盘。用 `node tests/house-film.mjs entry03` 检查每个视频帧及渲染坐标，并人工看大幅变化处。
