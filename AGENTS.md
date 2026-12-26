# 雾松庄园 · 项目开发规范

## 正篇视觉与协作

恢复上下文或开工先看[用户视觉总纲](docs/VISUAL_STANDARD.md)、[当前状态与分工](docs/PROJECT_STATE.md)和对应[已知问题](docs/KNOWN_ISSUES.md)。玩法、接口、素材与决策分别查[项目规格](docs/PROJECT_SPEC.md)、[架构](docs/ARCHITECTURE.md)、[资产登记](docs/ASSET_REGISTRY.md)、[决策记录](docs/DECISIONS.md)。日常主镜头按照片级写实目标验收，2.5D 只约束视角和操作。

- 先核对同类资产与共用代码，再规划修改。用户确认代表性实机样段之前，暂停复制未通过的方案和扩铺场景。重大架构变更、额外成本和不可逆操作须先确认。
- 按[日常实机标准](docs/庄园日常实机标准.md)对照同一条连续路线。分列正篇 WebGL、封装包和 UE 独立关卡的来源、版本、镜头、输入、帧时间与未测项。测试通过不能代替画面确认。占位资产、效果图与离线宣传画不得冒充实机。
- 跨会话先协调共用入口及文件归属。单项记录各自维护，重要变更由负责方汇总到对应专题与[变更记录](CHANGELOG.md)。不得覆盖并行改动。

## 先定位，再读代码

每次先确定要改的是内容、规则、表现还是操作。只读对应模块、直接调用处和相关测试，遇到跨层问题再沿调用关系展开。无需先通读所有角色、历史记录或整套游戏。浏览器版入口为 `public/index.html` 和 `src/vigil.js`。旧版 `public/first-night.html` 与独立的 `Unreal/` 仅在任务涉及它们时处理。

| 要改的内容 | 从这里开始 |
| --- | --- |
| 正篇材质、受光和步态复核 | `src/render/estate-surfaces.js` 管扫描材质与木纹，`estate-craft.js` 管砌块及构件，`estate-textiles.js`、`upholstery.js` 和 `estate-fruit.js` 管织物、皮垫与果实，`estate-soil.js` 管地表。灯与接触影在 `estate-view.js` 和 `estate-weather.js`。资源来源和转换见[资产登记](docs/ASSET_REGISTRY.md)。正篇运行 `node tests/estate.mjs --materials`、`node tests/estate-pace.mjs` 和 `node tests/estate-performance.mjs`，分别核对加载材质、正常速度步态和帧时，条件见[本轮记录](docs/PROJECT_STATE.md) |
| 本机单机试玩与正篇三维日常 | 双击 `雾松庄园-单机试玩.cmd` 使用 `tools/play-local.mjs` 检查或启动 2050。本机原型的默认日常场景见 `src/render/estate-view.js`，房屋与设备见 `estate-house.js`、`estate-facade.js`、`estate-rooms.js`、`estate-kitchen.js`，院落与植被见 `estate-yard.js`、`estate-animals.js`、`estate-grove.js`、`estate-verge.js`、`estate-orchard.js`，光照、网格和材质见 `estate-weather.js`、`estate-craft.js`、`estate-surfaces.js`。验收 `node tests/estate.mjs`。 |
| Windows 离线包和存档迁移 | [单机说明](desktop/README.md) 介绍 `desktop/build.mjs`、`main.mjs`、`test.mjs` 的独立构建与验收。加 `--performance` 使用 `desktop/performance.mjs` 测量独立窗口帧间隔。`public/transfer.html` 和 `src/ui/save-transfer.js` 负责用户选择、备份与导入。运行 `node tests/legacy-saves.mjs` 在内存中重建历史版本存档。 |
| 起步和视野 | `src/render/estate-warmup.js` 在载入时预热人物、阴影与轮廓材质。`mesh-buffer.js` 解码头部和地形几何。`sight.js` 与 `src/core/senses.js` 共用视野边界。运行 `node --test tests/sight-mask.test.mjs` 核对遮罩。 |
| 自制树枝和随身收放 | `src/core/branch-craft.js` 管拾取、削制与持有人，`src/render/branch-motion.js` 定义工具位置、握点与触碰，`src/ui/yard-work.js` 处理拖动。运行 `node --test tests/branchcraft.test.mjs` 和 `node tests/branchcraft.mjs` 复核。 |
| 正篇帧率与首次行走 | `src/render/estate-batches.js` 合并固定零件，`estate-craft.js` 划分植被与岩石，`estate-view.js` 控制可见范围与阴影，`cast.js` 预热材质，`cast-poses.js` 按可见人物解算姿态和交接。用 `tests/estate-batches.test.mjs`、`tests/cast-poses.test.mjs`、`tests/navigation.test.mjs` 验证。独立运行 `node tests/estate-performance.mjs` 测真实帧间隔，环境变量 `VIEWS=walk` 单测首次步行，`SCALE=1.5` 测高分屏。 |
| 庄园边界与河谷劳动 | `src/core/property-line.js`、`orchard.js`、`grounds.js`、`valley-space.js` 约束门扇、果树、林道与河谷坐标。`river.js`、`yard-work.js` 管工具尖端、可触范围及命中结算。输入与举杆、松手、入水由 `src/ui/input.js`、`src/ui/yard-work.js` 驱动。`src/render/estate-hills.js`、`estate-trail.js`、`estate-sedge.js`、`estate-river.js`、`estate-fishing.js`、`estate-woodlot.js` 管山地、河床和工具。`fishing-motion.js`、`woodlot-motion.js`、`actor-rig.js`、`arm-reach.js` 共用双手握点。`river-camera.js` 保持侧面操作与光标一致。验证 `tests/valley.test.mjs`、`node tests/valley.mjs` 和 `node tests/landscape.mjs`。 |
| UE 离线动作检查 | `tools/estate-father.mjs --table` 与 `tools/ue-table.mjs` 制作取杯动画，`tools/estate-father-check.mjs --table` 复核接触。`tools/ue-preview.ps1` 调用 `Unreal/Content/Python/preview_map.py`、`preview_check.py` 在独立 Preview 路径生成和复查关卡，保存原关卡不变。静态导出和实机验证分开记录。 |
| UE 庄园关卡与素材 | [庄园日常实机标准](docs/庄园日常实机标准.md)。`tools/estate-assets.mjs`、`estate-cow.mjs` 处理资产，`estate-export.mjs`、`estate-father.mjs`、`estate-cow-bind.mjs` 导出。`Unreal/Content/Python/import_estate.py`、`estate_father.py`、`estate_livestock.py` 导入，`build_estate.py` 创建空白新关卡，`estate_highres.py` 调整河岸混合网格，`estate_finishes.py` 重建河水、鳟鱼和林道材质，`check_estate.py` 离屏复查；不覆盖已有美术关卡。 |
| 人物、对白、喜好、日程及异常台词 | [编剧指南](docs/出演与剧本.md) 与 `src/stories/<角色>.json` |
| 出场、特征池、动作配置、环境事件 | `src/stories/` 下的 `night.json`、`actions.json`、`events.json` |
| 读剧本、组装人物、随机抽取及伪人偏移 | `src/core/` 下的 `catalog.js`、`characters.js`、`random.js`、`traits.js`、`trait-contracts.js` |
| 单人行为、多人协调、事件因果、追问条件 | `src/core/` 下的 `humans.js`、`household.js`、`events.js`、`encounter.js` |
| 人物点数、起居、院落、闲聊和记忆 | [人物与日常](docs/人物与日常.md)。`src/core/` 下的 `nature.js`、`daily-life.js`、`grounds.js`、`small-talk.js`、`recollections.js`。话题在 `src/stories/small-talk.json`。人物浮窗与场景交互在 `src/ui/nature-panel.js`、`src/ui/life.js` 和 `public/life.css`。验证用 `tests/life.test.mjs` 和 `tests/life.mjs` |
| 人物数值可见性 | `src/core/skills.js` 的 `canReadStats` 检查主角的洞察能力，`src/ui/nature-panel.js` 控制人物窗与只读状态，`relationship-panel.js` 展示关系和变化明细。场景不自动显示人物心情与关系点数。仅本机显式使用 `?stats=edit` 进入调试。用 `tests/water-life.mjs` 检查三个入口，用 `tests/relationships.mjs` 检查关系记录 |
| 正篇连续庄园与门廊 | `src/core/property-space.js` 统一脚下坐标，`grounds.js` 与 `household.js` 处理穿门和来客到达，`src/render/property.js`、`iron-gate.js`、`manor-camera.js` 与 `illustration.js` 共用地图和镜头。用 `tests/property.test.mjs`、`node tests/continuous.mjs` 检查行走、存读和过门，追加 `--record` 可在 E 盘录制 |
| 庄园围栏与铁门 | `src/core/property-line.js` 定义闭合院界、门扇尺寸和开启范围。`src/render/estate-perimeter.js` 构建石基、立柱和铁栏，`estate-yard.js` 驱动门扇。通行与门扇间距见 `tests/valley.test.mjs`，全景见 `node tests/estate.mjs`。 |
| 外围范围验证 | `src/core/country-space.js` 定义尺度与分区，`country-path.js` 接院外道路，`src/render/estate-country.js` 是外围验证原型。用 `node --test tests/perimeter.test.mjs tests/estate-reach.test.mjs` 核对辖区及往返，`node tests/estate-reach.mjs` 抽查四向实机。当前仅验证范围，视觉未通过。 |
| 正篇庭院地面 | `src/render/estate-yard.js` 管土路走向、路肩和碎石，`estate-weather.js` 混合泥土、落叶与局部积水反光。用 `node tests/courtyard-earth.mjs` 复看出门后的昼夜和近景。 |
| 跑步、疲劳与休息 | `src/ui/input.js` 将双击升级为跑步。`src/core/room.js` 累计里程，`exertion.js` 处理耐力、喘息及强制休息，`provisions.js` 管精力保底和归零判定。`gait.js` 和 `src/render/actor-rig.js` 处理跑姿、疲惫步态和坐地。验证用 `tests/exertion.test.mjs` 和 `node tests/run-manor.mjs`。 |
| 正篇物件视野与菜单 | `src/core/interaction-range.js` 复用 `senses.js` 判断视野和操作距离，`src/ui/place-menu.js` 与 `public/place-menu.css` 管图标、锚点和两级选择。`src/ui/life.js` 分发意图，`yard-work.js` 与 `heat-panel.js` 提供家务及端菜选项。测试见 `tests/interaction-range.test.mjs`、`node tests/place-menu.mjs`、`tests/courtyard.mjs` 和 `tests/hot-meal.mjs`。 |
| 声源、听距与声音辨认 | `src/core/hearing.js` 从步态、家务和事件采集声音，依据听距与熟悉程度辨认。`recollections.js` 与 `senses.js` 共用听距。人物落脚轻重在各自剧本的 `animation.tread`。混音见 `src/household-audio.js`、`src/ambience.js`。脚印、字幕及避让见 `src/ui/hearing.js`，动作图案与节拍见 `src/ui/household-marks.js` 和 `public/hearing.css`。验证用 `tests/hearing.test.mjs`、`tests/footfalls.mjs`、`tests/hearing.mjs` 和 `tests/courtyard.mjs`。 |
| 洗漱、家务与镇民电话 | `src/core/washroom.js` 管两处排队和使用，`yard-work.js` 管家务结算，`neighbours.js` 与 `src/stories/neighbours.json` 管来电和包裹。操作见 `src/ui/life.js`、`yard-work.js` 与 `directory.js`。用 `tests/courtyard.mjs`、`tests/neighbours.mjs` 验收 |
| 观察穿脱与造型衔接 | `src/render/inspection-dressing.js` 与 `inspection-coat.js` 处理穿脱和手部握点。验证用 `node portrait-studio/actor-detail-test.mjs lodge geometry close wear` |
| 温度、蒸汽与防烫用品 | [温度与端菜](docs/人物与日常.md#温度与端菜)。`src/core/temperature.js` 管热量与环境，`hot-dishes.js` 管取用、端菜和归还，`handling.js` 管递汤。表现见 `src/render/kitchen-heat.js` 和 `kitchen-textiles.js`，操作见 `src/ui/heat-panel.js` 和 `public/heat.css`。验证用 `tests/temperature.test.mjs`、`node tests/hot-meal.mjs` 和 `node tests/hot-meal.mjs --towel` |
| 第一人称菜畦 | [菜畦操作](docs/人物与日常.md#第一人称菜畦)。`src/core/garden.js` 管土壤、种子、熟练度、农具与目击。`src/ui/life.js` 接入 `src/ui/garden.js` 和 `public/garden.css`。`src/render/garden-view.js` 管相机与拾取，`garden-earth.js`、`garden-plants.js`、`garden-gear.js` 管地形、植株与工具，`garden-verge.js`、`garden-lens.js` 和 `garden-craft.js` 管周边与材质。规则用 `tests/garden.test.mjs`，正篇用 `node tests/garden.mjs`、`node tests/courtyard.mjs`。 |
| 水井、饮水与归置 | `src/core/drinking.js` 管取水、接水喝、杯子归属、目击与收拾，`daily-life.js` 协调日程。交互见 `src/ui/drinking.js` 和 `public/drinking.css`，相机占手见 `src/ui/field-camera.js`。俯视绘制兜底见 `src/render/yard-well.js`，`cup-positions.js` 共用杯架和桌面坐标，模型见 `water-models.js`、`stone-well.js`、`enamel-cup.js` 和 `cup-motion.js`。用 `tests/water-life.test.mjs`、`node tests/water-life.mjs`、`node tests/cup-access.mjs` 检查结算、读档、移动改点和图标 |
| 饭前提醒、传话和赴席 | `src/core/daily-life.js` 推进做饭与用餐，`src/core/meal-calls.js` 管提醒、托人叫饭和应答，台词在 `src/stories/meal-calls.json`。验证用 `tests/meal-calls.test.mjs`、`node tests/meal-calls.mjs` 和 `node tests/hot-meal.mjs --towel --calls`。 |
| 人物技能、动作门槛、家具占地和座位 | `src/stories/skills.json`、`actions.json`、`furniture.json` 与 `src/core/skills.js`、`furniture.js` |
| 行走、碰撞、站稳、开箱和递物 | `src/core/room.js` 推进路线和餐椅绕行，`navigation.js` 管地面和家具，`walk-plane.js` 换算脚点，`traffic.js` 管人物避让，`seat-actions.js` 管起坐，`gait.js` 管脚步，`handling.js` 管开箱和交接。验证见 `tests/walk-plane.test.mjs` |
| 正篇建筑比例和动线 | `src/core/estate-layout.js` 统一电视、卫生间入口和谷仓定位，`src/render/estate-barn.js` 生成仓体、侧间和推拉门。验证 `tests/estate-layout.test.mjs` 和 `node tests/continuous.mjs` |
| 院内奶牛 | `src/render/estate-animals.js` 放置牛和草料，`dairy-cow.js` 在网页模型载入时调整体形、抬头及啃草姿态。用 `node --test tests/dairy-cow.test.mjs` 检查一轮动作的蹄底和鼻端。 |
| 俯视骨骼、画风和画面合成 | `src/render/actor-rig.js` 共用姿态，`actor-contacts.js` 管握点和座位，`long-prop.js` 管长道具，`lodge-style.js` 切换，`illustration.js` 合成，`lodge-occlusion.js` 管前后遮挡，`props.js` 道具，`lens.js` 镜头。接口和验证见[动作与建模](docs/动作与建模.md) |
| 室内家具与餐具 | `src/render/interior-models.js` 建家具网格，`interior-craft.js` 管工艺和材质，`interior-pass.js` 管家具投影及遮挡，`tableware.js` 管餐具。空房底图为 `public/art/interior-shell.png`。用 `tests/interior-models.mjs` 检查平移和遮挡 |
| 正篇前台内墙 | `src/render/estate-rooms.js` 定位隔墙和柜子，`reception-wall.js` 建传菜窗、木饰面及台板。运行 `node tests/reception-wall.mjs` 检查窗洞、遮挡和圆凳入座。 |
| 人物造型 | `src/render/cast.js`、`sculpt.js`、`surface.js` 处理立体造型。`miniature-portrait.js` 用既有头模配准四人的日常五官、眼球与表情，`miniature-strands.js` 生成发束和盘发。`miniature-head.js` 提供图集和眼镜，头模不可用时复用 `miniature-profile.js` 和 `miniature-hair.js`，`miniature-costume.js` 与 `miniature-fabric.js` 处理服装。可选版画用 `woodcut-cast.js`、`woodcut-puppet.js` 和 `woodcut-portrait.js`，认人头像复用同一图集索引。`node tests/daily-portraits.mjs` 检查四人日常头模、眨眼和多角度对照，`node tests/person-menu.mjs` 验证实机相卡与观察返回 |
| 鞋靴与接地 | `src/render/footwear.js` 负责左右鞋楦、靴筒随动和鞋底接触，`miniature-costume.js` 接大厅步态，`inspection-person.js` 接观察站姿。造型室 `?view=boots` 打开鞋柜，`?view=feet` 查看训练服下的裸足。运行 `node tests/footwear.mjs` 与 `node tests/inspection-leg.mjs` 检查落脚和脚踝拾取。 |
| 输入、场景标记、对话界面和回顾 | `src/ui/` 下的 `input.js`、`overlay.js`、`dialogue.js`、`results.js` |
| 选人、分组交谈、行为与关系 | `src/core/conversation.js` 管话题、动作和广播解锁，`temperament.js` 管固定与生成缺点，`relationships.js` 管双向关系、情绪和共同经历。`src/ui/identity-card.js` 共用选人和核验相卡，分组界面见 `question-book.js`、`relationship-panel.js` 和 `public/question-book.css`，渲染见 `src/render/identity-photo.js`、`social-pose.js`。规则测 `tests/social.test.mjs`，实机测 `tests/person-menu.mjs`、`tests/relationships.mjs`、`tests/question-book.mjs` 和 `tests/dialogue.mjs`。 |
| 字幕与观察提问 | `public/dialogue.css`、`flourish.svg` 和 `dialogue-crown.svg` 管字幕、花饰和提问区。`src/ui/dialogue.js` 维护滚动提示。用 `node tests/dialogue.mjs` 检查大小窗口、追问、回顾和退出。 |
| 环视、脱外套和翻找 | `src/ui/inspection.js` 管理一次观察，`src/render/inspection-stage.js` 管镜头和命中，`inspection-person.js`、`inspection-head.js`、`inspection-hair.js` 管身体、头部和毛发。角色 `appearance.search` 对应 `src/stories/search.json`，物证和故事条件见 `src/core/search.js` |
| 观察位置与手部 | `src/render/inspection-orbit.js` 管眼高、环绕及局部放大，`inspection-space.js` 和 `inspection-room.js` 管门廊、室内和遮挡。`portrait-studio/hands.js` 管手模及材质，`phone-grip.js` 管握持、触屏和滑动形变，`sixth.js` 管第六指与掌缘连接。手型与线索测 `tests/phone-grip.mjs`、`tests/sixth-digit.mjs` 和 `tests/hand-traits.test.mjs` |
| 手机动作包 | `src/core/phone-actions.js` 管掏取、查看、递出、等待和收回，`src/vigil.js` 每帧推进一次。`src/render/phone-motion.js` 给俯视和观察共用，`inspection-gesture.js` 建立近景手机，`phone-display.js` 管实际屏幕。用 `tests/phone-attention.mjs` 验收真实入口，`tests/phone-motion.mjs` 录制见[三维观察](docs/三维观察.md) |
| 主角手持相机 | `src/render/field-camera.js` 生成机身，`camera-light.js` 和 `inspection-stage.js` 分别给俯视与三维观察补光。`src/ui/field-camera.js` 取景，`camera-media.js` 从游戏画布和游戏混音录制，`camera-roll.js` 回放。`server.mjs` 的 `/camera` 交给 `camera-card.mjs`，相册和剧情存档独立。运行 `node tests/field-camera.mjs`，测试自启 2057 服务，使用独立 E 盘相册 |
| UE 角色与网页头模 | [三维观察](docs/三维观察.md)。独立工程 `Unreal/Pineveil.uproject`，`Content/Python/household.json` 以剧本编号关联角色。`tools/inspection-faces.mjs` 转换几何，`inspection-ao.mjs` 烘焙遮蔽，`inspection-uv.mjs` 校验 UV，`inspection-textures.mjs` 转换贴图。网页和 UE 的实机验收分别记录 |
| 独立捏脸与体型 | [造型室](portrait-studio/进度.md) 由 `portrait-studio/server.mjs` 在本机 2051 端口运行。`schema.js` 校验造型，`model.js` 组装脸、身形、毛发和皮肤，`preview.js` 仅在造型室的游戏预览中应用。人物 JSON 保存在本机，不能参与抽取。 |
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
- 正篇未放行的旅客在院外铁门登记，单夜片段保留门廊登记。复查沿用相同人物实例、证件、记忆与特征。场景按地点和模型编号取图，固定发型、面貌、衣领、衣色和挎包，验收对照俯视、近景和复查实机。未观察或未听说的信息不得出现在追问和记录里。
- 存档用稳定的角色、特征、话题、岗位和案件编号。新字段要有旧档回退或版本迁移。存档只续接已发生的动作结果，不重播交互回调。重开不清除手动档和收藏。夜间实际经历、玩家感知、证人说法与已检查的物证分别存放。未检查的内容不得自动记进收藏。
- 语言包只放文字和含字画面的本地化映射。默认简体中文，缺译逐条回退。按地区代码独立注册，避免语言分支参与剧情、抽取与存档。人物不配音，禁止引入语音合成、角色录音资源或重听对白按钮。保留环境和动作音效。
- 更新模块职责或入口时同步修改上表。详细规则和长日志分开存放，项目规范只保留共用约定和定位入口。

## 验收

本机后续大缓存、烘焙和中间文件仅写入 E 盘。启动重任务前先核对 UE DDC、着色器、临时目录与导出路径，未能落实时先说明限制，不回退到 C、D 盘。

改动三维观察或随身物时运行 `node tests/inspection.mjs`。点击空口袋或滑过衣物不能解锁证物。检查退出、重复翻找、回到俯视位置、换人及复查。浏览器原型和独立 UE 角色分别标明实际渲染来源。

规则改动运行 `npm test`，内容改动运行 `npm run stories`。新增规则要有针对性用例。切换画风、搜寻后继续走动和原地观察返回用 `node tests/lodge-style.mjs`。按影响范围在本机独立无头浏览器验证，门廊和语言用 `npm run porch`，入住后复查用 `npm run rounds`，完整接待用 `npm run smoke`，新游戏到过夜读档用 `npm run campaign`，家具绕行用 `npm run furniture`，家庭行为用 `npm run household`，随机组合用 `npm run variants`，事件用 `npm run incidents`。启动前核对项目与端口归属，试玩和运行说明见 [README](README.md)。
