# Claude Opus 5.6

本目录的代码由 `claude-opus-5.6` 经 Copilot fleet（GitHub Copilot 云端编码代理）编写，是独立实现，不引用其他模型目录里的代码。来源说明、操作、三幕内容和验收证据见[案例 README](01-qianli-jiangshan/README.md)。

| 案例 | 状态 |
|---|---|
| 01 [千里江山](01-qianli-jiangshan/index.html) | 可播放：三分钟实时航拍，画面与配乐同步。离线渲染 1080p MP4 已验证前 3 秒，完整 180 秒尚未渲染（[证据](evidence/T8/verify.md)） |
| 01 [千里江山 · Three.js 版](01-qianli-jiangshan-threejs/index.html) | 可播放：同一需求的第二版，原版保留。完整 180 秒 MP4 尚未渲染（[说明与证据](01-qianli-jiangshan-threejs/README.md)） |

## 安装与命令

需要 Node.js 24。离线渲染还需要 `ffmpeg` 和 `ffprobe`（同一个安装包）：

```bash
sudo apt-get install -y ffmpeg    # Debian / Ubuntu
brew install ffmpeg               # macOS（未验证）
```

Linux 上如果 Chromium 缺少系统库，改用 `npx playwright install --with-deps chromium`。在本目录下执行：

```bash
npm ci
npx playwright install chromium   # 浏览器检查和离线渲染需要
npm test                          # 单元测试
npm run verify:browser            # 用 file:// 打开案例并检查，截图写入 out/verify/ 和 evidence/T7/
npm run verify:v2                 # 同样检查 Three.js 版，并与原版对比截图，写入 evidence/v2/
npm run build:vendor              # 重新生成 01-qianli-jiangshan/vendor/three-bundle.js
npm run render                    # 离线渲染 180 秒影片，写入 out/qianli-jiangshan-1080p.mp4
npm run render -- --smoke         # 同一流程，只渲染前 3 秒；--seconds N 可指定秒数
npm run probe -- --seconds 3      # 用 ffprobe 检查成片，秒数默认 180
```

双击 `01-qianli-jiangshan/index.html` 即可打开，不需要服务器，也不需要先构建。需要支持 WebGL 2 的浏览器。

`--smoke` 和 `--seconds` 写入同一个文件，会覆盖已有成片；渲染失败时以非零状态退出，已有成片保持不变。

快捷键：空格播放/暂停，←/→ 跳 5 秒，M 静音。

## 渲染完整影片

画面固定用软件渲染逐帧绘制，有 GPU 也不会更快。4 核云端沙箱实测约 4.9 秒/帧，按此推算 5400 帧约需 7.4 小时。这只是由前 3 秒外推的估计，各段画面的耗时不同（[记录](evidence/T8/verify.md)）。

在能连续运行一整夜的机器上（Linux 或 macOS，不要让它休眠），安装好依赖后执行：

```bash
nohup bash -c 'time npm run render; echo "exit $?"' > /tmp/render.log 2>&1 &
tail -f /tmp/render.log           # 每 30 帧输出一行进度
npm run probe                     # 完成后检查：5400 帧、180 秒、1080p、30 fps
```

- **取回成片**：文件在 `out/qianli-jiangshan-1080p.mp4`，远程机器可用 `scp` 拷回。`out/` 和 `*.mp4` 已被 `.gitignore` 忽略，不要提交。
- **用 CI 渲染**：现有 CI 不渲染本目录的影片，也不提供成片下载。若要增加，可在自托管 runner 上渲染，再用 `actions/upload-artifact` 上传。GitHub 托管 runner 的单个任务上限为 6 小时，按上面的估计不够用。
- **不能分段或续传**：`--seconds N` 总是从 0 秒开始，中断后要重新渲染。

以上完整流程尚未跑通过（未验证），已验证的是同一流程的前 3 秒。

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

## 页面

`app.js` 把各模块接到 `index.html`，`epilogue.js` 绘制片尾题名与印章（笔画写在代码里，不依赖字体）。时钟取绝对时间，画面和配乐都跟随它；配乐偏离超过 0.15 秒时会重新对齐。

`window.__showcase` 的方法都返回当前状态，时间单位为秒：

| 方法 | 作用 |
|---|---|
| `seek(t)`、`play()`、`pause()`、`getState()` | 跳转、播放、暂停、读取状态。在片尾调用 `play()` 会从头重播 |
| `setVolume(0..1)`、`setMuted(bool)` | 音量与静音 |
| `renderFrameAt(t)` | 暂停并隐藏控件，返回前画完 `t` 时刻的 1920×1080 画面，供逐帧截取 `#view` 画布。返回值另含 `ready`、`width`、`height`；`ready` 为 `false` 表示 WebGL 上下文已丢失，该帧不可用 |

状态包括 `time`、`duration`、`act`、`playing`、`camera`（`position`、`target`、`roll`、`fov`）、`clearance`（离地高度）、`score`（`time`、`playing`、`audio`）、`volume` 和 `muted`。用户点击页面之前，`score.audio` 为 `locked`，影片可以播放但没有声音。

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

## 镜头

`01-qianli-jiangshan/camera.js`（浏览器全局 `Qianli.camera`）给出 180 秒的连续航拍镜头。加载顺序：`vendor/three-bundle.js`、`contracts/timeline.js`、`camera.js`；首次调用 `cameraPose` 之前还要加载 `terrain.js`。

| 导出 | 内容 |
|---|---|
| `cameraPose(t)` | 绝对秒数 `t` 的镜头：`position`、`target`、`roll`（弧度，正值向左倾）、`fov`（垂直角度）。地形取自 `terrain.js` |
| `createCameraPose(sampleHeight)` | 用指定的高度函数生成 `cameraPose`，供测试使用 |
| `LANDMARKS` | 镜头围绕的景物坐标，与 `terrain.js` 的布局一致，由测试核对 |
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
