# Beyond Text · Frontier Model Showcase

用最新的大模型做文字以外的东西：网页动画、实时 3D、商品视频、配乐和配音。按模型分目录收录代码、素材、工具和说明；由既有项目继续开发的案例，在各目录说明其来源。

| 模型 | 案例 | 类型 | 技术 | 内容 |
|---|---|---|---|---|
| [Claude Opus 5.5](opus-5.5/README.md) | 01 [临《兰亭集序》](opus-5.5/01-lantingxu/) | 网页动画 | Canvas 2D · Web Audio | 从神龙本扫描中逐字切分、推出笔路，一管毛笔逐笔临写全篇 324 字，写毕落款、钤印、展卷 |
| [Claude Opus 5.5](opus-5.5/README.md) | 02 [大力神 · 挖地虎合体](opus-5.5/02-devastator/) | 实时 3D 动画 | Three.js（WebGL 2）· GLSL · Web Audio | 六台工程车依次变形、对接，合成 G1 大力神；模型、PBR 材质、音效和进行曲配乐全部由代码生成 |
| [Claude Opus 5.5](opus-5.5/README.md) | 03 [闻境 · 香水产品视频工厂](opus-5.5/03-perfume/) | 商品视频工厂 | Three.js（WebGL 2）· GLSL · Canvas 2D · Web Audio · Node + Playwright + ffmpeg | 程序建模的八角玻璃瓶，玻璃与液体分层折射、带焦散；四款香型各有场景和配乐，配 Kokoro 配音，按比例、语言、长度、活动批量出片 |
| [Claude Opus 5.5](opus-5.5/README.md) | 04 [有集 · 年度购物报告](opus-5.5/04-year-review/) | 数据驱动盘点视频工厂 | Three.js（WebGL 2）· GLSL · Canvas 2D · Web Audio · Node + Playwright + ffmpeg | 按每位顾客的订单数据生成年度盘点视频；数字由代码算出，人设标题和旁白由模型按数据写成，配 Kokoro 配音 |
| [Claude Opus 5.5](opus-5.5/README.md) | 05 [啵茶 BOCHA · 奶茶广告](opus-5.5/05-bubble-tea/) | 商品视频工厂 | Three.js（WebGL 2）· GLSL · Canvas 2D · Web Audio · Node + Playwright + ffmpeg | 珍珠落杯用定步长模拟烘成表，薄壁 PP 杯分层折射，奶柱冲出大理石奶纹、冰块碰撞、杯壁凝水、吸管刺破封膜；四款口味四种风格批量出片，配 Kokoro 配音 |
| [Claude Opus 5.5](opus-5.5/README.md) | 06 [锦时 JINSHI · 丝巾](opus-5.5/06-silk-scarf/) | 真丝广告（LTX 文生视频 + 程序化双实现） | LTX-2.5（EC2 GPU）· ffmpeg · Pillow · Kokoro TTS；方式一 Three.js（WebGL 2）· Web Audio | 虚构品牌「锦时」四款方巾各一套分镜（敦煌飞天 / 宋锦织造 / 青花裹瓶 / 云鹤掠月）；方式二 LTX-2.5 文生视频 + ffmpeg 后期出 12 条，方式一保留 Three.js 程序化布料与配乐，配 Kokoro 配音 |
| [Claude Opus 5.5](opus-5.5/README.md) | 07 [开物 KAIWU · 开箱 ASMR](opus-5.5/07-unboxing/) | 开箱 ASMR（LTX 文生视频 + 程序合成拟音） | LTX-2.5（EC2 GPU）· numpy 拟音合成 · ffmpeg · Pillow · Kokoro TTS | 虚构品牌「开物」笔记本（苹果式白盒 + 银色机身审美，无真标识）与无人机开箱；LTX-2.5 文生视频，拟音（胶带 / 纸 / 气流 / 叮 / 低频）由 numpy 程序合成，ffmpeg 混旁白 + 拟音出 6 条，配 Kokoro 配音 |
| [Claude Opus 5.5](opus-5.5/README.md) | 08 [有集次日达 · 一个包裹的旅程](opus-5.5/08-parcel-journey/) | 物流广告视频工厂 | Three.js（WebGL 2）· GLSL · Canvas 2D · Web Audio · LTX-2.5 · Node + Playwright + ffmpeg | 营地灯、电竞耳机、咖啡豆三条送货故事线，每条有代码渲染版和 LTX-2.5 实拍版；实拍版的字幕、片尾卡、价签、配音和配乐仍由引擎叠加，共 19 条成片 |
| [Claude Opus 5.5](opus-5.5/README.md) | 09 [星潮 STARTIDE · 双11 零点大屏](opus-5.5/09-singles-day/) | 数据大屏视频工厂 | Three.js（WebGL 2）· GLSL · Canvas 2D · Web Audio · Node + Playwright + ffmpeg | 双11 零点作战大屏：倒计时归零，全国订单像星座点亮，实例化弧线飞向仓库，GMV 计数器狂飙，里程碑爆屏；用抽象「订单星座」布局，不画任何地理边界 / 标准地图；四款主题各一套视角，数字为固定种子的虚构数据，配 Kokoro 配音 |
| [Claude Opus 5.5](opus-5.5/README.md) | 10 [有集直播 · 直播间秒杀 motion pack](opus-5.5/10-live-flash-sale/) | 直播带货视频工厂 | LTX-2.5 · Three.js（WebGL 2）· Canvas 2D · Web Audio · Node + Playwright + ffmpeg | LTX-2.5 生成真人主播实拍画面，引擎叠弹幕、倒计时上链接、购物车弹窗、红包雨、库存条到「已抢光」；先对比了 LTX-2.5、Wan 2.2、MiniMax H3，三件商品共 9 条成片 |
| [Claude Opus 5.5](opus-5.5/README.md) | 11 [琉光 · 液态玻璃主题视频工厂](opus-5.5/11-liquid-glass/) | 商品视频工厂 | GLSL 全屏着色器（WebGL 2，经 Three.js）· Canvas 2D · Web Audio · Node + Playwright + ffmpeg | 弥散渐变壁纸上的磨砂小组件和数字时钟，液态玻璃滑过、折射、相融；三款主题各有配色和配乐，配 Kokoro 配音，批量出片 |
| [Claude Opus 5.5](opus-5.5/README.md) | 12 [六只绒毛波普猫猫](opus-5.5/12-pop-cats/) | 矢量插画 | SVG（程序生成）· resvg | 参照宠物零食的波普海报画出六只不同品种的猫：短绒毛团子脸、马克笔式淡描边、花色边缘一丝一丝晕开；每只猫由带种子的纯函数生成，导出 SVG / PNG 和拼贴海报 |
| [Claude Opus 5.5](opus-5.5/README.md) | 13 [纽约地铁 · 百年沙画](opus-5.5/13-nyc-subway-sandart/) | 沙画解说视频 | Canvas 2D · Node + Playwright + ffmpeg · Kokoro TTS | 金色沙粒带压感逐笔落在纸上，12 幕画出纽约地铁从 1869 到今天的发展史，换幕用流沙吹散再堆成下一幕；每幕绘制时长由配音时长驱动，中文旁白用部署在 AWS 的 Kokoro Lambda 合成，片尾定格在官方风格的实心彩色线路字母球 |
| [Claude Opus 5.5](opus-5.5/README.md) | 14 [Roadster 2 · 飞行原理讲解](opus-5.5/14-roadster2-remotion/) | 科技讲解视频（Remotion） | Remotion · React · SVG · Kokoro TTS · ffmpeg | 用 Remotion 把每幕写成 React 组件，9 幕讲解特斯拉 Roadster 2「SpaceX Package」冷气推进器让车短暂离地的原理（含牛顿第三定律受力图、COPV 高压罐与喷口布局）；每幕时长由配音驱动，中文旁白走 AWS 上的 Kokoro Lambda，配极客风背景音乐。片中注明该套件仍是未量产概念 |
| [GPT-6.2 Astra](gpt-6.2-astra/README.md) | 01 [涡扇发动机拆解](gpt-6.2-astra/01-turbofan/index.html) | 交互式 3D 科普 | Three.js · Blender · glTF | 沿轴向展开双转子涡扇发动机，逐步拆解风扇、压气机和涡轮，切开机匣观察内外涵气流 |
| [GPT-6.2 Astra](gpt-6.2-astra/README.md) | 02 [云端电车](gpt-6.2-astra/02-cloud-tram/index.html) | 3D 驾驶游戏 | Three.js · Web Audio | 驾驶复古电车穿过浮岛间的海桥，控制弯道车速、平稳进站接送乘客，用小费改装车厢 |
| [GitHub Copilot fleet · Auto](copilot-fleet/README.md) | 01 [千里江山](copilot-fleet/01-qianli-jiangshan/index.html) | 3D 山水影像 | Three.js · Web Audio · Node + Playwright + ffmpeg | Auto 基线：GitHub Copilot 协作构建的三分钟程序生成山水飞行，带配乐、播放控制和视频导出工具 |
| [GPT-6 Astra](gpt-6-astra/README.md) | [中国古建筑](gpt-6-astra/chinese-architecture/index.html) | 交互式 3D 可视化 | Three.js（WebGL 2）· SVG | 六座木构的三维外观、材质、光照、结构剖面与分层拆解 |
| [GPT-6 Astra](gpt-6-astra/README.md) | [清明上河图](gpt-6-astra/qingming-scroll/index.html) | 原画动画 | WebGL 1 · GLSL | 原画人物、轿子、动物、树木与水面的局部动态，完整展卷和图片导出 |
| [Claude Fable 5](fable5/README.md) | [太阳系课堂动画](fable5/solar-system/index.html) | 课堂演示 | Canvas 2D | 八大行星轨道、课堂导览、行星竞速、真实直径比例带、开普勒椭圆轨道与等面积演示 |

## 模型对比测试

同一段提示词交给多个模型各跑一次，独立实现并记录验证证据。既有视频对照放在 [`model-tests/`](model-tests/) 下；《千里江山》的模型固定版本保留在各模型目录。

| 测试 | 参测模型 | 内容 |
|---|---|---|
| 01 [鹈鹕骑自行车](model-tests/01-pelican-bicycle/) | Claude Opus 5.5 · GPT-6.2 Astra · Amazon Ergo 1.0 · Kimi K3（经 Kiro，参考对照）· Kimi K3.1（⏳ 待补充） | 经典的「鹈鹕骑自行车」测试的 10 秒视频版：侧面跟拍后切前视角走 S 形，看蹬踏、车轮、车把转向；模型写自包含 HTML 动画，脚本用虚拟时钟逐帧录成 MP4。分统一 32k 上限和各模型最大上限两轮，另用英文提示词给 Opus 5.5、GPT-6.2 Astra、Amazon Ergo 加跑一轮，各模型的 HTML 都入库 |
| 02 千里江山 | [Gemini 4 Neon](gemini-4-neon/01-qianli-jiangshan/index.html) · [GPT-6.3 Astra](gpt-6.3-astra/01-qianli-jiangshan/index.html) · [Claude Opus 5.6](claude-opus-5.6/01-qianli-jiangshan/index.html) | 同一中文需求，经 GitHub Copilot fleet 固定模型独立实现 180 秒山水动画：入山、神游、归隐。可直接打开各版 HTML；单元测试、浏览器检查及 3 秒 1080p MP4 smoke 已验证。完整 180 秒离线 MP4 与人工视听验收尚未完成，证据与限制见各案例 README；Auto 基线在上方主展示表 |
| 03 [千里江山 · 视频生成对比](foundry-video/01-qianli-jiangshan/index.html) | Fal-MiniMax-H3-Max · Fal-Kling-V3-Pro | 六镜 × 15 秒末帧 I2V 链式生成，双播放器离线同步对比与 2×3 联系表；1920×1080 / 24fps，实际 88.0 / 87.8 秒，累计生成约 4.0 / 70.6 分钟。不是完整 180 秒交付；音频与连续性限制见案例 README |
| 04 [千里江山 · Three.js / WebGL2 升级版](claude-opus-5.6/01-qianli-jiangshan-threejs/index.html) | Claude Opus 5.6 | 独立离线版：高分辨率山体、矿物着色、水面与云层、ACES + Bloom、三幕配乐与交互；浏览器验收和 3 秒 1080p smoke 通过。反射仍为近似，缺少基线瀑布、房屋和片尾题名；真实 GPU、人工视听及完整 180 秒 MP4 未验收，见案例 README |

### 千里江山：人工观察与升级路线

用户对四个纯代码版本的主观排序为 **Claude Opus 5.6 > GPT-6.3 Astra > Gemini 4 Neon > Auto**，重点观察水面光影与反射、山脊褶皱和鸟的飞行姿态；这不是量化性能排名，也不等同于完整成片验收。

四版仍有「像素感 / low-fi」观感：当前离线基线优先保证 `file://` 播放、无运行时 CDN 请求及 CPU 云端验证，程序化几何、表面细节与光照预算有限，高分辨率微地形、完整 PBR 材质、体积云和光线追踪反射仍需升级。**它们已经使用本地打包的 Three.js，不是全部仅用原始 Canvas 2D / 手写 WebGL，也不是零依赖单文件。** 离线播放本身不限制画质；本地浏览器可使用 GPU，而云端 CPU 软件渲染与性能预算会限制验证吞吐。

| 工具与 Fleet 定位 | 目标与边界 |
|---|---|
| **Three.js / WebGL2**：当前 Fleet 可直接开发，无需 GPU 服务器 | 下一代实时 Web / 独立游戏级视觉目标：高分辨率置换山体、自定义 PBR 矿物着色器、大气散射与云层、Fresnel 反射水面、ACES Filmic + Bloom；通过本地浏览器 GPU 加速，不能把工具选型当作已实现的画质保证 |
| **Blender（`bpy`、Cycles / EEVEE）**：开源脚本化建模与渲染 | 电影级岩石、植被、云和水的制作路线；Cycles 光线追踪与 EEVEE 实时渲染不同。该路线计划使用 GPU 加速，但 Blender/Cycles 并非技术上只能在 GPU 上运行 |
| **Remotion**：React + FFmpeg 程序化剪辑 / 合成 | 组装 Blender 帧或 AI 视频片段，添加转场、标题和同步音频；不替代三维渲染器 |

- [ ] **Phase II TODO：Blender（Cycles / EEVEE）+ Remotion on Azure GPU（keyless Managed Identity）**。后续单独实施；采用无密钥工作负载身份、最小权限、分离管理角色与网络控制，不在仓库记录云资源标识或凭据。当前不部署 GPU，完整 180 秒离线 MP4 仍待后续验证。
- [x] **Claude Opus 5.6 的 Three.js / WebGL2《千里江山》视觉升级版**已入库，保留独立离线目录、180 秒三幕、配乐、交互与可复现验证；画面取舍与未完成验收见上方比较表及案例 README。

WebGL 是浏览器里的 OpenGL ES（WebGL 1 对应 ES 2.0，WebGL 2 对应 ES 3.0），GLSL 是它的着色器语言；Three.js 是建在 WebGL 之上的 3D 库。Canvas 2D 用来画字、界面和平面动画，Web Audio 用代码合成音效和配乐。视频工厂用 Node 驱动 Playwright 里的无头 Chromium 逐帧渲染，再由 ffmpeg 编码成片。

## 目录约定

- 目录名是模型名的小写短横线写法，如 `opus-5.5/`、`gpt-6-astra/`、`gpt-5.6-sol/`。
- `fable5/` 使用迁移时指定的模型目录名；案例来源见该目录 README。
- 每个模型目录自成一体：有自己的 README、`package.json` 和工具，命令都在这个目录下执行，不引用别的模型目录里的代码。
- 新建案例按 `NN-name/` 编号，编号在各模型目录里各自排；迁入案例可保留原名，避免破坏工具路径。
- 成片和渲染产物（`out/`）不入库。
- 跨模型的对比测试放在 `model-tests/NN-name/`，每个测试自带工具和 `package.json`，各模型的原始输出、HTML 和成片放在 `runs/<轮次>/<模型>/` 下；这里的 MP4 是对比结果本身，强制入库。

## 参考

同样探索「用前沿模型做视频」的两个外部项目，收录在此作为参考与对照：

- [yihui-dev/awesome-opus5-5-videos](https://github.com/yihui-dev/awesome-opus5-5-videos) —— 一份持续更新的精选清单，收集用 Claude Opus 5.5 做出的爆款视频，并公开它们背后的提示词；每条都把原作和 Skillry 上的实时复刻放在一起对照。偏「作品 + 提示词」的 awesome-list，覆盖 creative-coding、motion-graphics、Three.js 等方向。
- [Vincentwei1021/video-shotcraft](https://github.com/Vincentwei1021/video-shotcraft) —— 面向 Claude Code / Codex 的 AI 视频技能（agent skill），用 Remotion 做电影感商品视频：提供 152 张分镜配方卡、209 个动效预览和一套可直接投产的模板。偏「工程化 + 可复用管线」，把分镜、动效和产出模板沉淀成 agent 可调用的技能。
- [GPT-6.2 Astra 3D 案例](https://threejs.cc/topic/gpt-6-2-astra/) -- 先在未来城市跑一圈，或走进黄昏的森林。前五个作品来自 OpenAI 官方演示，后十个来自 Artificial Analysis 的 AA-3D 评测，使用 GPT-6.2 Astra (Max)。
