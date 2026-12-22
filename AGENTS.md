# 雾松庄园 · 项目开发规范

## 先定位，再读代码

每次先确定要改的是内容、规则、表现还是操作。只读对应模块、直接调用处和相关测试，遇到跨层问题再沿调用关系展开。无需先通读所有角色、历史记录或整套游戏。浏览器版入口为 `public/index.html` 和 `src/vigil.js`。旧版 `public/first-night.html` 与独立的 `Unreal/` 仅在任务涉及它们时处理。

| 要改的内容 | 从这里开始 |
| --- | --- |
| 人物、对白、喜好、日程及异常台词 | [编剧指南](docs/出演与剧本.md) 与 `src/stories/<角色>.json` |
| 出场、特征池、动作配置、环境事件 | `src/stories/` 下的 `night.json`、`actions.json`、`events.json` |
| 读剧本、组装人物、随机抽取及伪人偏移 | `src/core/` 下的 `catalog.js`、`characters.js`、`random.js`、`traits.js`、`trait-contracts.js` |
| 单人行为、多人协调、事件因果、追问条件 | `src/core/` 下的 `humans.js`、`household.js`、`events.js`、`encounter.js` |
| 人物技能、动作门槛、家具占地和座位 | `src/stories/skills.json`、`actions.json`、`furniture.json` 与 `src/core/skills.js`、`furniture.js` |
| 行走、碰撞、站稳、开箱和递物 | `src/core/` 下的 `room.js`、`navigation.js`、`gait.js`、`handling.js` |
| 俯视骨骼、画风和画面合成 | `src/render/actor-rig.js` 共用接触点和姿态，`lodge-style.js` 切换，`illustration.js` 合成，`props.js` 道具，`lens.js` 镜头 |
| 人物造型 | `src/render/cast.js`、`sculpt.js`、`surface.js` 处理立体造型。`miniature-profile.js` 定义头部截面和五官形状，`miniature-head.js` 生成网格与表情，`miniature-hair.js` 生成发束，`miniature-costume.js` 与 `miniature-fabric.js` 处理服装。可选版画用 `woodcut-cast.js`、`woodcut-puppet.js` 和 `woodcut-portrait.js`，认人头像复用同一图集索引 |
| 输入、场景标记、对话界面和回顾 | `src/ui/` 下的 `input.js`、`overlay.js`、`dialogue.js`、`results.js` |
| 环视、脱外套和翻找 | `src/ui/inspection.js` 管理一次观察，`src/render/inspection-stage.js` 管镜头和命中，`inspection-person.js`、`inspection-head.js`、`inspection-hair.js` 管身体、头部和毛发。角色 `appearance.search` 对应 `src/stories/search.json`，物证和故事条件见 `src/core/search.js` |
| UE 角色与网页头模 | [三维观察](docs/三维观察.md)。独立工程 `Unreal/Pineveil.uproject`，`Content/Python/household.json` 以剧本编号关联角色。`tools/inspection-faces.mjs` 转换几何，`inspection-ao.mjs` 烘焙遮蔽，`inspection-uv.mjs` 校验 UV，`inspection-textures.mjs` 转换贴图。网页和 UE 的实机验收分别记录 |
| 独立捏脸与体型 | [造型室](portrait-studio/进度.md) 由 `portrait-studio/server.mjs` 在本机 2051 端口运行。`schema.js` 校验造型，`model.js` 组装脸、身形、毛发和皮肤，`preview.js` 仅在造型室的游戏预览中应用。人物 JSON 保存在本机，不能参与抽取。 |
| 造型室胡须和眼唇 | `portrait-studio/beards.js` 定义胡型与分区，`whiskers.js` 将胡须绑定到脸部三角面，`features.js` 管眼唇预设，`sculpt.js` 塑形，`face-panel.js` 展示选项。用 `beard-cards.mjs --publish` 更新缩略图，`features-test.mjs`、`parts-test.mjs` 和 `audit.mjs` 验证实际画面。 |
| 角色背景故事 | `portrait-studio/story-editor.js` 管保存窗口和本地富文本编辑，`story.js` 校验故事格式和生成摘要。故事仅用于角色档案，长文存取和游戏预览用 `node portrait-studio/story-test.mjs` 验证。 |
| 造型室手模与训练服 | `portrait-studio/hand_mesh.py` 从本机身体 DNA 生成 E 盘缓存，`hands.js` 共用手型，`fitting-shape.js` 管体型形变，`fitting.js` 和 `training-kit.js` 管完整身体和训练服。验收运行 `fit-test.mjs` 和 `fit-geometry.mjs`，部件与滑块用 `parts-test.mjs` 和 `audit.mjs`。 |
| 造型室衣橱 | `portrait-studio/clothes.js` 登记单品和套装，`closet-panel.js` 管试穿，`wardrobe.js` 管部件与轮廓，`textiles.js` 管面料。用 `closet-cards.mjs` 生成实拍缩略图，`wardrobe-test.mjs` 和 `test.mjs` 验证换装、存读与游戏预览。 |
| 造型室配饰 | `portrait-studio/ornaments.js` 管款式与套组，`jewelry.js` 与 `eyewear.js` 生成几何，`accessories.js` 绑定头模，`jewel-fit.js` 校验尺寸与塑形，`accessory-panel.js` 管分侧编辑。缩略图用 `jewel-cards.mjs`，验收用 `accessory-test.mjs`、`jewel-audit.mjs`、`piece-audit.mjs`。运行全部逐项测试后用 `audit-report.mjs` 汇总到 E 盘。 |
| 顾卫东观察细节 | `src/render/inspection-mesh.js` 读取网格与眼球，`inspection-skin.js` 管近景皮肤，`inspection-locks.js` 和 `inspection-stubble.js` 管发绺、眉毛和胡须。`inspection-hands.js`、`inspection-coat.js`、`inspection-pack.js` 分管手部、衣领和背包。顾卫东对照 `gu.webp`、`gu-barn.webp`、`gu-turn.webp` 检查侧脸和全身比例 |
| 登记和复查 | `src/stories/scenes.json`、人物的 `visits` / `afterAdmission`、`src/core/rounds.js`、`src/ui/rounds.js` |
| 标题、收藏、管理页、远行与调查界面 | `src/ui/` 下的 `title.js`、`archive.js`、`campaign-pages.js`、`operations.js`、`travel.js`、`fieldwork.js`、`reports.js` 和 `public/manor.css`、`ledger.css` |
| 生存、物价、岗位、地区和解锁 | `src/stories/survival.json`、`archive.json`，`src/core/estate.js`、`provisions.js`、`expeditions.js`、`fieldwork.js` 和 `src/ui/findings.js` |
| 天气预报、应对代价与结算 | `src/stories/hazards.json` 和 `src/core/weather.js`，界面见 `src/ui/weather.js` |
| 夜间案件、视野、声音衰减 | `src/core/inquiry.js`、`senses.js` 与 `src/render/sight.js`、`clock.js` |
| 跨天操作、存档、跨局图鉴 | `src/ui/campaign.js` 调度，`src/core/checkpoint.js` 序列化和恢复，`src/ui/library.js` 本地读写 |
| 文字与环境音效 | `src/stories/locale-*.json`、`src/languages.js`、`src/ambience.js` |

## 单一职责

- 一个模块负责一类变化。新功能优先放到所属模块，出现独立的数据、生命周期或测试需求时再分文件。入口负责组装、切换视角和推进实时画面。避免万能工具箱、跨层循环引用和传递整个游戏状态的大对象。
- 新人物先写独立剧本。主角、父母和来客共享行为规则。性格、负重、动作和随机差异共同影响行为。外观与言语偏移按特征组合，认知偏移通过角色剧本预留的钩子生效。禁止在通用行为里按人名硬编码特例。
- 随机抽取使用稳定的种子和独立标识。新增台词或事件不得消耗其他人的抽取序列。同一版本、种子和操作应能重演。
- 散点、种子与组合结果是观察模式的基准。美术导出、加载模型、环绕、缩放、切换机位不得重新创建人物、改写特征配置或调用人物的随机通道。改观察前后用同组种子核对身份、异常、动作与口供。
- `core` 决定条件、状态与结算，必须能在 Node 中独立运行。不得依赖 DOM、WebGL、声音播放器或界面。输入只分发意图，界面按规则返回的可用话题展示，画面与音效只呈现结果。动作中断和重复触发不得重复扣物或结算。
- 技能授权与空间阻挡各自独立。技能按人物档案和动作要求匹配，玩家、日程和随机反应共用判断。家具有占地，即使没人会布置也要绕行。座位、朝向、起身通道和交谈站位随家具定义，不能用某个人名或某个动作判断坐姿。俯视验收要看连续入座、交谈、起身、绕行、途中改点与前后遮挡。
- 散点是可组合的配置。复用既有效果只写数据。新效果在 `trait-contracts.js` 声明初值、参数校验、适用条件和叠加规则，抽取、显式组合和编剧检查复用同一约束。没有对应形象、事实或剧情钩子时跳过。禁止为了增加一种组合复制整个人物或改全局抽取算法。
- 未放行的旅客在门廊登记。复查沿用相同人物实例、证件、记忆与特征。场景按地点和模型编号取图，固定发型、面貌、衣领、衣色和挎包，验收对照俯视、近景和复查实机。未观察或未听说的信息不得出现在追问和记录里。
- 存档用稳定的角色、特征、话题、岗位和案件编号。新字段要有旧档回退或版本迁移。存档只续接已发生的动作结果，不重播交互回调。重开不清除手动档和收藏。夜间实际经历、玩家感知、证人说法与已检查的物证分别存放。未检查的内容不得自动记进收藏。
- 语言包只放文字和含字画面的本地化映射。默认简体中文，缺译逐条回退。按地区代码独立注册，避免语言分支参与剧情、抽取与存档。人物不配音，禁止引入语音合成、角色录音资源或重听对白按钮。保留环境和动作音效。
- 更新模块职责或入口时同步修改上表。详细规则和长日志分开存放，项目规范只保留共用约定和定位入口。

## 验收

本机后续大缓存、烘焙和中间文件仅写入 E 盘。启动重任务前先核对 UE DDC、着色器、临时目录与导出路径，未能落实时先说明限制，不回退到 C、D 盘。

改动三维观察或随身物时运行 `node tests/inspection.mjs`。点击空口袋或滑过衣物不能解锁证物。检查退出、重复翻找、回到俯视位置、换人及复查。浏览器原型和独立 UE 角色分别标明实际渲染来源。

规则改动运行 `npm test`，内容改动运行 `npm run stories`。新增规则要有针对性用例。切换画风、搜寻后继续走动和原地观察返回用 `node tests/lodge-style.mjs`。按影响范围在本机独立无头浏览器验证，门廊和语言用 `npm run porch`，入住后复查用 `npm run rounds`，完整接待用 `npm run smoke`，新游戏到过夜读档用 `npm run campaign`，家具绕行用 `npm run furniture`，家庭行为用 `npm run household`，随机组合用 `npm run variants`，事件用 `npm run incidents`。启动前核对项目与端口归属，试玩和运行说明见 [README](README.md)。
