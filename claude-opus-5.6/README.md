# Claude Opus 5.6

本目录的代码由 `claude-opus-5.6` 经 Copilot fleet（GitHub Copilot 云端编码代理）编写，是独立实现，不引用其他模型目录里的代码。

| 案例 | 状态 |
|---|---|
| 01 [千里江山](01-qianli-jiangshan/index.html) | 接口约定、本地 Three.js 包、地形和三维场景模块、配乐引擎 `score.js` 已完成，但页面仍是占位页，均未接入。镜头和渲染尚未实现 |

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

## 地形与场景

| 文件 | 浏览器全局 | 内容 |
|---|---|---|
| `terrain.js` | `Qianli.terrain` | `sampleHeight(x, z)`：地面或水面高度；`heroPeaks`：主峰；`landmarks`、`LAKE`、`riverCenter(z)`：供镜头取景的位置；`createTerrain(seed)`：换种子生成 |
| `scene.js` | `Qianli.scene` | `createScene()` 返回 `{ scene, update(t), props, uniforms, dispose }`；`placeProps()`：景物位置；`lightAt(t)`：三幕光色 |

- 旅程沿 -z 方向展开：石桥与江面（z ≈ 560）、叠嶂（z ≈ 200）、峭壁（z ≈ -100）、云海孤峰（z ≈ -390）、暮谷镜湖（z ≈ -900）。水面高度均为 0。
- `sampleHeight` 只含地形和水面，不含桥、亭、松树等景物，镜头避让时需另留余量。
- `update(t)` 只取决于绝对秒数 `t`，不累加时间差。
- 颜色直接按显示空间写出，渲染器无需色调映射。倒影在绘制水面前自动渲染，使用普通的 `renderer.render(scene, camera)` 即可。
- 所有模型、纹理和着色器均由代码生成，没有外部素材。

## 配乐

`01-qianli-jiangshan/score.js` 用代码生成全部声音，不含采样。乐谱取 D 宫系统五声音阶，三幕分别落在羽、宫、徵调。`createSchedule()` 给出音符和提示点，两个后端读取同一份乐谱和同一张音色表：

- `createPlayer(audioContext)`：Web Audio 实时播放。`scheduleFrom(t)` 用于开始和跳转，`stop()` 用于暂停，`resume()` 要在用户手势中调用。
- `renderWav(seconds, sampleRate)`：纯 JS 离线合成单声道采样，再由 `encodeWav` 写成 WAV。

浏览器中要先加载 `contracts/rng.js` 和 `contracts/timeline.js`，再加载 `score.js`，然后使用 `Qianli.score`。

## 第三方代码

`vendor/three-bundle.js` 由 [Three.js](https://github.com/mrdoob/three.js) 0.187.0（MIT 许可）打包而成，在页面中提供全局变量 `THREE`。
