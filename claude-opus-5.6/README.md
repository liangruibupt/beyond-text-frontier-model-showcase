# Claude Opus 5.6

本目录的代码由 `claude-opus-5.6` 经 Copilot fleet（GitHub Copilot 云端编码代理）编写，是独立实现，不引用其他模型目录里的代码。

| 案例 | 状态 |
|---|---|
| 01 [千里江山](01-qianli-jiangshan/index.html) | 接口约定、本地 Three.js 包、占位页、镜头模块 `camera.js` 和配乐引擎 `score.js`（两者均尚未接入页面）。场景和渲染尚未实现 |

## 命令

需要 Node.js 24，在本目录下执行：

```bash
npm ci
npx playwright install chromium   # 仅浏览器检查需要
npm test                          # 单元测试
npm run verify:browser            # 用 file:// 打开案例并检查，截图写入 out/verify/
npm run build:vendor              # 重新生成 01-qianli-jiangshan/vendor/three-bundle.js
npm run render                    # 尚未实现，目前以非零状态退出
```

双击 `01-qianli-jiangshan/index.html` 即可打开，不需要服务器，也不需要先构建。

## 接口约定

`01-qianli-jiangshan/contracts/` 里的文件都是普通脚本：浏览器中挂到 `window.Qianli`，Node 中用 `require` 加载。

| 文件 | 浏览器全局 | 内容 |
|---|---|---|
| `rng.js` | `Qianli.rng` | `createRng(seed)`：带种子的随机数，种子可以是数字或字符串 |
| `timeline.js` | `Qianli.timeline` | `DURATION`、`ACTS`、`REVEALS`、`clampTime(t)`、`actAt(t)`，单位均为秒 |
| `showcase.js` | `Qianli.showcase` | `window.__showcase` 的接口形状，以及只含时钟的实现 `createShowcase()` |
| `terrain.js` | `Qianli.terrainContract` | 地形模块要导出的接口 |
| `score.js` | `Qianli.scoreContract` | 配乐模块要导出的接口 |

`REVEALS` 是镜头揭示与配乐提示点共用的时刻表，两边都从这里读取，不要各自写死。

## 镜头

`01-qianli-jiangshan/camera.js`（浏览器全局 `Qianli.camera`）给出 180 秒的连续航拍镜头。加载顺序：`vendor/three-bundle.js`、`contracts/timeline.js`、`camera.js`；首次调用 `cameraPose` 之前还要加载 `terrain.js`。

| 导出 | 内容 |
|---|---|
| `cameraPose(t)` | 绝对秒数 `t` 的镜头：`position`、`target`、`roll`（弧度，正值向左倾）、`fov`（垂直角度）。地形取自 `terrain.js` |
| `createCameraPose(sampleHeight)` | 用指定的高度函数生成 `cameraPose`，供测试使用 |
| `LANDMARKS` | 镜头围绕的景物坐标，布景时按此摆放 |
| `REVEALS` | 即 `timeline.js` 的 `REVEALS`，配乐与镜头共用 |
| `MARGIN`、`MAX_ROLL` | 离地最小高度（世界单位）与最大倾角（弧度） |

用法：`camera.position.copy(position); camera.lookAt(target); camera.rotateZ(roll);`

路径低于地形加 `MARGIN` 时，镜头会平滑抬升。这只保证高度，不保证视线：山体仍可能挡住景物，桥、亭等不在 `sampleHeight` 里的物件也不计入。

## 配乐

`01-qianli-jiangshan/score.js` 用代码生成全部声音，不含采样。乐谱取 D 宫系统五声音阶，三幕分别落在羽、宫、徵调。`createSchedule()` 给出音符和提示点，两个后端读取同一份乐谱和同一张音色表：

- `createPlayer(audioContext)`：Web Audio 实时播放。`scheduleFrom(t)` 用于开始和跳转，`stop()` 用于暂停，`resume()` 要在用户手势中调用。
- `renderWav(seconds, sampleRate)`：纯 JS 离线合成单声道采样，再由 `encodeWav` 写成 WAV。

浏览器中要先加载 `contracts/rng.js` 和 `contracts/timeline.js`，再加载 `score.js`，然后使用 `Qianli.score`。

## 第三方代码

`vendor/three-bundle.js` 由 [Three.js](https://github.com/mrdoob/three.js) 0.187.0（MIT 许可）打包而成，在页面中提供全局变量 `THREE`。
