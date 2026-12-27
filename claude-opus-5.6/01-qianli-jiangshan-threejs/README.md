# 千里江山 · Three.js 版

180 秒的青绿山水航拍，分入山、神游、归隐三幕，画面和配乐全部由代码生成。双击 `index.html` 即可打开，不需要服务器，需要支持 WebGL 2 的浏览器。

**完整的 180 秒 MP4 尚未渲染，也还没有人评审画面、试听配乐。** 详见[验收状态](#验收状态)。

![神游，112 秒](../evidence/v2/screens/act-2-shenyou.jpg)

## 原始需求

180 秒的三维山水动画短片，地形与山势上参考宋代王希孟的千里江山图，如果是近景要有那种拔地而起、峰峦叠错、孤峰插云的意象。视觉效果上，《中国国家地理》和 BBC 纪录片那种大尺度航拍穿梭的感觉，如果环球影城那种穿越地平线一样视角，带着观众在山河大地穿行，真正感受山水之乐和悠然意境。全篇分成三幕：入山，神游，归隐-让人安静下来。你充分发挥想象去设计，拍摄和配乐，音乐要和画面配合。画质1080P足够。整个制作作为beyond-text-frontier-model-showcase的一个case commit到repo。

## 来源

- 本案例是同一需求的第二版，由 `claude-opus-5.6` 经 Copilot fleet（GitHub Copilot 云端编码代理）编写。模型名来自任务分配，仓库里没有可以独立核验它的记录（未验证）。
- [第一版](../01-qianli-jiangshan/README.md)原样保留，可以单独打开。两版的差别，包括本版不如第一版的地方，见[同一时刻对比](../evidence/v2/compare.md)。
- 《千里江山图》只作为配色和山势的参考，仓库里没有原画图像。

## 操作

| 操作 | 作用 |
|---|---|
| 空格，或“播放/暂停”按钮 | 播放、暂停 |
| 1 / 2 / 3，或“入山”“神游”“归隐”按钮 | 跳到 0、55、135 秒 |
| ← / →，或拖动时间轴 | 后退、前进 5 秒；跳到任意时刻 |
| , / . | 逐帧后退、前进 |
| M，或“静音”按钮；音量滑块 | 静音、调节音量 |
| Q，或“高画质”按钮 | 切换高、低画质 |

浏览器要求先有用户操作才能发声，点击任一控件或按快捷键后声音才会开启。画面卡顿时请切到低画质：

| | 地形网格 | 地形顶点 | 云层 | 鹤 | 泛光 |
|---|---|---|---|---|---|
| 高 | 512 × 768 | 394,497 | 6 | 24 | 有 |
| 低 | 192 × 288 | 55,777 | 3 | 8 | 无 |

## 模块

各文件都是普通脚本，按 `index.html` 里的顺序加载，挂到全局 `QJ`；Node 测试用 `require` 加载同一份文件。画面只取决于绝对时间，跳转后再回来仍是同一画面。

| 文件 | 内容 |
|---|---|
| `timeline.js` | 时长、三幕边界、高低画质参数 |
| `camera.js` | 航拍镜头，并保证离地高度 |
| `terrain.js` | 高度函数、地形网格、河与湖 |
| `shaders.js` | 山石、水面、云海、光束和调色的着色器，以及特性与近似效果清单 |
| `props.js` | 鹤、亭、石桥、松树、渔舟 |
| `audio.js` | 乐谱与合成音色，实时播放和离线渲染共用 |
| `scene.js` | 组装场景，`renderAt(t)` 绘制任一时刻 |
| `app.js` | 播放时钟、控件、`window.__qj` 调试接口 |
| `contracts/rng.js` | 带种子的随机数 |
| `vendor/` | Three.js 打包文件与许可 |

`window.__qj` 提供 `seek`、`play`、`pause`、`step`、`setQuality`、`setVolume`、`setMuted`、`getState` 和 `report`，时间单位为秒。

## 安装、检查与渲染

只看页面不需要安装。检查需要 Node.js 24，渲染还需要 `ffmpeg` 和 `ffprobe`。从仓库根目录执行：

```bash
cd claude-opus-5.6
npm ci
npx playwright install chromium   # Linux 缺系统库时加 --with-deps
npm test                          # 单元测试
npm run verify:v2                 # 浏览器验收，重写 evidence/v2/ 的截图和 report.json
npm run build:vendor:v2           # 仅在升级 Three.js 时需要
npm run render:v2:smoke           # 前 3 秒，写入 out/v2/qianli-jiangshan-threejs.mp4
npm run probe:v2                  # 用 ffprobe 检查成片
```

完整影片要放宽时限，默认 180 秒就会停止。下面的 172800 秒（48 小时）只是留足余量，这条命令没有完整跑通过：

```bash
npm run render:v2 -- --full --max-wall-seconds 172800
npm run probe:v2
```

`out/` 和 `*.mp4` 已被 `.gitignore` 忽略，请不要提交。

## 验收状态

以下为 4 核云端沙箱的结果，没有 GPU，全部是软件渲染。

| 项目 | 结果 | 状态 |
|---|---|---|
| `file://` 打开、控件、三幕边界、画质切换、声音开启 | [`npm run verify:v2`](../evidence/v2/verify-v2.log) 退出码 0，无页面错误、控制台错误和远程请求 | 通过 |
| 1080p、30 fps 冒烟成片 | 3 秒，90 帧，H.264 + AAC，见 [T7](../evidence/v2/T7-render.md) | 通过 |
| **完整 180 秒 MP4** | T7 限时 60 秒的尝试完成 0/5400 帧。按冒烟速度外推约需 10 小时 | **未完成** |
| **画面意境、镜头观感** | 只有编码代理看过截图，没有人工评审 | **未评审** |
| **配乐是否好听、是否贴合画面** | 没有人听过；只检查了各幕的起止时间和响度 | **未评审** |
| 真实 GPU 上的帧率 | 没有测量 | 未验证 |
| Firefox、Safari、触屏设备 | 没有测试 | 未验证 |

## 证据

- 截图：[入山 16 秒](../evidence/v2/screens/act-1-rushan.jpg)、[神游 112 秒](../evidence/v2/screens/act-2-shenyou.jpg)、[归隐 165 秒](../evidence/v2/screens/act-3-guiyin.jpg)；近景：[山 75 秒](../evidence/v2/screens/closeup-mountains.jpg)、[水 174 秒](../evidence/v2/screens/closeup-water.jpg)、[鹤 160.5 秒](../evidence/v2/screens/closeup-cranes.jpg)。水和鹤是从 1080p 画面中裁出的局部。
- T8：[验收日志](../evidence/v2/verify-v2.log)、[测量报告](../evidence/v2/report.json)、[与第一版对比](../evidence/v2/compare.md)、[其他命令的日志](../evidence/v2/T8/commands.log)
- T7：[渲染记录](../evidence/v2/T7-render.md)、[含 ffprobe 输出的日志](../evidence/v2/T7/commands.log)
- T6：[页面集成记录](../evidence/v2/T6-integration.md)

## 已知限制

- **水面倒影是近似的**：反射的是程序生成的天空与远山渐变，不是光线追踪，也不是真实景物的镜像。第一版的湖面能照出山和房屋，本版不能。
- **云海和光束是近似的**：云是多层半透明平面，与山体相接处能看出台阶；光束不会被山体遮挡。
- **软件渲染很慢**：1080p 实时播放约为高画质 0.2 fps、低画质 0.4 fps，以[测量报告](../evidence/v2/report.json)为准。这不代表真实 GPU 的表现。跟不上时会跳帧，以保持与声音同步。
- **画面仍有瑕疵**：近看山体轮廓有直棱，暗面偏黑，部分金线过于规则。本版也没有第一版的瀑布、房屋和片尾题名。
- **重复渲染时声音不是逐位相同**：差异不超过一个 16 位采样级，画面则完全相同，见 [T7](../evidence/v2/T7-render.md)。

## 许可

唯一的第三方运行时代码是 Three.js 0.187.0，MIT 许可，见[许可文本](vendor/LICENSE-three.txt)和[说明](vendor/NOTICE.md)。模型、纹理、着色器和配乐都由本目录的代码生成，没有使用外部图片、模型、字体或录音。
