# 视觉素材与资产登记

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
