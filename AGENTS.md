# 雾松庄园 · 项目开发规范

## 正式目标与迁移门槛

- 唯一正式交付为 UE 原生 Windows PC 游戏，目标平台 Steam。先看 [迁移覆盖表](docs/requests/原生PC主线.md) 与 [模块边界](docs/ARCHITECTURE.md)。网页、Electron 和 Walk 保留作行为与画面对照。发行包不得依赖或携带 Electron、Three.js、网页服务器或测试脚本。
- 开工先查仓库已有实现、当前 UE 的内置能力和有授权的资产。已有方案能满足时必须复用。证明具体缺口后才允许新增实现，把候选、验证结果、所有者、维护成本和移除条件记入 [决策](docs/DECISIONS.md)。禁止为同一职责再建一套框架。
- 规则、资产、视角、序列化各有唯一事实源。先约定共享文件和接口，再改调用方。输入只发意图，表现读取规则状态，持久化只保存已发生的结果。禁止跨层读写或复制人物、时钟、库存与剧情状态。
- 每项迁移保留原型入口、用例和失败样本，逐项记录原生差距。规则、地图探针、打包实测分开报告。旧档、输入中断、重复操作和原生画质不得退化。未迁、未测与失败不可勾选通过。
- 移除前列出静态及动态引用、配置、Cook、迁移、工具与测试依赖，核对资产来源和回退提交。仅在这些链路均无用、替代路径验过后小范围清理并复测。不要批删原型、旧档或其他组资源。

## 正篇视觉与协作

**8K 视觉基准已由用户确认。** 开工与恢复时先看[实机原图](docs/visual-reference/daily-8k.png)和[制作与验收规范](docs/庄园日常实机标准.md)。全项目沿用同一斜俯视尺度、材质受光、接触影和空间层次。原生 7680 × 4320 起，保留实际互动。按[参数](Unreal/Content/Python/daily_standard.json)核查，运行 `node --test tests/visual-standard.test.mjs`。不得以性能测试档、低清放大或离线效果图替代。静帧方向已定，连续动作、性能和发行另验。

恢复上下文或开工先看[用户视觉总纲](docs/VISUAL_STANDARD.md)、[当前状态与分工](docs/PROJECT_STATE.md)和对应[已知问题](docs/KNOWN_ISSUES.md)。玩法、接口、素材与决策分别查[项目规格](docs/PROJECT_SPEC.md)、[架构](docs/ARCHITECTURE.md)、[资产登记](docs/ASSET_REGISTRY.md)、[决策记录](docs/DECISIONS.md)。日常主镜头按照片级写实目标验收，2.5D 只约束视角和操作。

- 先核对同类资产与共用代码，再规划修改。用户确认代表性实机样段之前，暂停复制未通过的方案和扩铺场景。重大架构变更、额外成本和不可逆操作须先确认。
- 按[日常实机标准](docs/庄园日常实机标准.md)对照同一条连续路线。分列正篇 WebGL、封装包和 UE 独立关卡的来源、版本、镜头、输入、帧时间与未测项。测试通过不能代替画面确认。占位资产、效果图与离线宣传画不得冒充实机。
- 跨会话先协调共用入口及文件归属。单项记录各自维护，重要变更由负责方汇总到对应专题与[变更记录](CHANGELOG.md)。不得覆盖并行改动。

## 先定位，再读代码

正式入口为 `Unreal/Pineveil.uproject` 和 `Unreal/Source/Pineveil.Target.cs`。先确定要改的是内容、规则、表现还是操作。只读对应模块、直接调用处和相关测试，遇到跨层问题再展开。原型从 `public/index.html` 和 `src/vigil.js` 查找，旧单夜入口仅按需处理。下表中 JS 路径均用于查找原型行为。

完整的[模块、资产与验证命令索引](docs/MODULES.md)按需查看。用 `node tools/code-map.mjs 喝水` 查主题，或 `node tools/code-map.mjs src/ui/life.js` 查文件的函数行号、依赖与引用方。

| 任务 | 优先入口 |
| --- | --- |
| [卧室、餐桌与厨房](docs/卧室与餐厨.md) | `src/core/bedroom-layout.js`、`bedroom-life.js`、`kitchen-layout.js`、`seasoning.js` 管家具与操作。餐厨表现从 `src/render/estate-kitchen.js`、`kitchen-range.js`、`kitchen-hood.js`、`dining-chair.js` 进入。 |
| [UE 原生 PC 主线](docs/requests/原生PC主线.md) | `Unreal/Source/Pineveil.Target.cs`、`Unreal/Source/Pineveil/PineveilPlay.cpp`。运行时输入、日程和存档在 C++，隔离验证见 `tools/native-pc.ps1`。 |
| 启动、当前局、时钟与输入 | `src/vigil.js`、`src/ui/game-start.js`、`play-commands.js` |
| [正篇机位与缩放](docs/requests/正篇机位与缩放.md) | `src/ui/game-start.js` 选择机位。网页正篇默认 `src/render/manor-camera.js` 斜俯视，`src/ui/input.js` 转换鼠标位置。仅 `view=eyes` 走 `src/ui/estate-eyes.js` 的眼高分支。 |
| 点地走路、场景物件与家务 | `src/ui/room-pointer.js`、`room-objects.js`、`life.js`、`place-options.js` |
| 选人、交谈、观察与复查 | `src/ui/visit-session.js`、`visitor-dialogue.js`、`resident-chat.js`、`inspection.js` |
| 模拟、碰撞、剧情与存档 | `src/core/`、`src/stories/`，剧本见[编剧指南](docs/出演与剧本.md) |
| 庄园、人物、动作、造型 | `src/render/estate-view.js`、`actor-rig.js`、`cast.js`、`portrait-studio/` |
| 试玩、离线包与独立 UE | `tools/play-local.mjs`（2050）、[单机说明](desktop/README.md)、[实机标准](docs/庄园日常实机标准.md) |

## 单一职责

- 一个模块负责一类变化。新功能优先放到所属模块，出现独立的数据、生命周期或测试需求时再分文件。入口负责组装、切换视角和推进实时画面。避免万能工具箱、跨层循环引用和传递整个游戏状态的大对象。
- 新人物先写独立剧本。主角、父母和来客共享行为规则。性格、负重、动作和随机差异共同影响行为。外观与言语偏移按特征组合，认知偏移通过角色剧本预留的钩子生效。禁止在通用行为里按人名硬编码特例。
- 随机抽取使用稳定的种子和独立标识。新增台词或事件不得消耗其他人的抽取序列。同一版本、种子和操作应能重演。
- 散点、种子与组合结果是观察模式的基准。美术导出、加载模型、环绕、缩放、切换机位不得重新创建人物、改写特征配置或调用人物的随机通道。改观察前后用同组种子核对身份、异常、动作与口供。
- `core` 决定条件、状态与结算，必须能在 Node 中独立运行。不得依赖 DOM、WebGL、声音播放器或界面。输入只分发意图，界面按规则返回的可用话题展示，画面与音效只呈现结果。动作中断和重复触发不得重复扣物或结算。
- 技能授权与空间阻挡各自独立。技能按人物档案和动作要求匹配，玩家、日程和随机反应共用判断。家具有占地，即使没人会布置也要绕行。座位、朝向、起身通道和交谈站位随家具定义，不能用某个人名或某个动作判断坐姿。俯视验收要看连续入座、交谈、起身、绕行、途中改点与前后遮挡。
- 散点是可组合的配置。复用既有效果只写数据。新效果在 `trait-contracts.js` 声明初值、参数校验、适用条件和叠加规则，抽取、显式组合和编剧检查复用同一约束。没有对应形象、事实或剧情钩子时跳过。禁止为了增加一种组合复制整个人物或改全局抽取算法。
- 正篇未放行的旅客在院外铁门登记，单夜片段保留门廊登记。复查沿用相同人物实例、证件、记忆与特征。场景按地点和模型编号取图，固定发型、面貌、衣领、衣色和挎包，验收对照俯视、近景和复查实机。未观察或未听说的信息不得出现在追问和记录里。
- 存档用稳定的角色、特征、话题、岗位和案件编号。新字段要有旧档回退或版本迁移。存档只续接已发生的动作结果，不重播交互回调。重开不清除手动档和收藏。夜间实际经历、玩家感知、证人说法与已检查的物证分别存放。未检查的内容不得自动记进收藏。
- 语言包只放文字和含字画面的本地化映射。默认简体中文，缺译逐条回退。按地区代码独立注册，避免语言分支参与剧情、抽取与存档。人物不配音，禁止引入语音合成、角色录音资源或重听对白按钮。保留环境和动作音效。
- 更新模块职责或入口时同步修改[模块索引](docs/MODULES.md)，一级入口变化时再更新上表。新增代码用 `tests/maintainability.test.mjs` 检查模块大小和依赖方向。详细规则和长日志分开存放，项目规范只保留共用约定和定位入口。

## 验收

本机后续大缓存、烘焙和中间文件仅写入 E 盘。启动重任务前先核对 UE DDC、着色器、临时目录与导出路径，未能落实时先说明限制，不回退到 C、D 盘。

改动三维观察或随身物时运行 `node tests/inspection.mjs`。点击空口袋或滑过衣物不能解锁证物。检查退出、重复翻找、回到俯视位置、换人及复查。浏览器原型和独立 UE 角色分别标明实际渲染来源。

规则改动运行 `npm test`，内容改动运行 `npm run stories`。新增规则要有针对性用例。切换画风、搜寻后继续走动和原地观察返回用 `node tests/lodge-style.mjs`。按影响范围在本机独立无头浏览器验证，门廊和语言用 `npm run porch`，入住后复查用 `npm run rounds`，完整接待用 `npm run smoke`，新游戏到过夜读档用 `npm run campaign`，家具绕行用 `npm run furniture`，家庭行为用 `npm run household`，随机组合用 `npm run variants`，事件用 `npm run incidents`。启动前核对项目与端口归属，试玩和运行说明见 [README](README.md)。
