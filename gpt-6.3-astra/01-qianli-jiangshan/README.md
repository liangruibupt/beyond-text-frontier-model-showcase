# 千里江山 · 三分钟青绿山水飞行

这是 GitHub Copilot fleet 的 `gpt` crew 用 `gpt-6.3-astra` 实现的版本。创作目标是让观者从舟行的高度进入山水长卷，绕峰后回到水边。画面由代码生成，不是平移一张画作；琴、筝、箫等名称指合成音色，不是乐器录音。

## 离线观看

下载完整目录，用支持 WebGL 2 和 Web Audio 的桌面浏览器双击打开 [index.html](index.html)（`file://`）。本地脚本和 Three.js 包随页面提供，不用起服务器。点「点击入画 · 开启声音」开始播放。

- 移动指针唤出控制栏。用「暂停 / 播放」控制进度，拖动时间轴或点幕名跳转；暂停时跳转仍停在选定画面。
- 用「静音 / 取消静音」和音量滑块控制声音。片尾停在最后一景，点「重播」从头开始。

## 镜头与乐谱

| 幕 | 时间（秒） | 视线 | 听点 |
| --- | --- | --- | --- |
| 入山 | 0 ≤ t < 55 | 贴江而行，越桥后逐渐仰望崖壁 | 水声和风声衬托古琴，随后箫声进入 |
| 神游 | 55 ≤ t < 135 | 侧倾越过山脊，绕孤峰一周 | 筝的短句叠上长弦，105 秒处箫声突出 |
| 归隐 | 135 ≤ t ≤ 180 | 下降掠过湖面，视线落在远岸亭子 | 回到疏落的琴箫，留出尾音 |

[地形](terrain.js)和[场景](scene.js)用固定种子生成山势与点景，[着色器](shaders.js)用噪声模拟颜料斑驳与颗粒。[镜头](camera.js)分别插值机位和视点，沿 Catmull–Rom 曲线运动。按秒求值让拖动进度和离线逐帧拍摄走同一条路径。

[乐谱](audio/score.js)按五声音阶生成带时间戳的声部事件。[实时播放器](audio/live.js)通过 Web Audio 分段播放，[离线合成](audio/render-wav.js)从同一乐谱生成双声道 WAV。[导出器](../tools/render.cjs)在离线 Chromium 里调用 `window.__showcase.renderFrame(k / 30)`，隐藏控制栏，将截图送给 ffmpeg，与乐谱合成 MP4。

## 成片检查

从仓库根目录执行（不是在案例子目录）。示例使用 Node.js 24 和 npm；Ubuntu 上用 Playwright 安装 Chromium 及系统依赖，用系统包提供 PATH 中的 ffmpeg（含 libx264、AAC）和 ffprobe。

```sh
cd gpt-6.3-astra
npm ci
npx playwright install --with-deps chromium
sudo apt-get install -y ffmpeg
npm test
npm run verify:browser
npm run render -- --seconds 3
```

短片只取开头 90 帧。以下在同一目录执行，先移走短片，避免长任务中断后误取旧文件：

```sh
mv out/qianli-jiangshan-1080p.mp4 out/preview.mp4
npm run render && ffprobe -v error -show_entries stream=codec_name,width,height,pix_fmt,avg_frame_rate,duration,nb_frames:format=duration -of compact out/qianli-jiangshan-1080p.mp4
```

全片目标为 1920×1080、H.264 `yuv420p`、30 fps、5,400 帧及 AAC；两条流与 180 秒的偏差各须小于一帧。导出器通过检查才替换目标文件。用能持续运行的自托管机器执行上述命令，成功后从该机复制 `out/qianli-jiangshan-1080p.mp4`，不要提交 `out/`。`--seconds` 不能指定起点，重复导出短片不能拼成全片。

## 验收记录

[T8 命令、退出码和 ffprobe 原始结果](../evidence/T8/commands.log)来自同一台托管机器（4 个可用 CPU、15 GiB 内存）。先尝试全片，再独立导出短片。

| 项目 | 实测结果 |
| --- | --- |
| `npm test` | 13 项通过，包括 100 Hz 路径净空采样、随机跳转及实时与离线乐谱一致性 |
| `npm run verify:browser` | 离线 Chromium 通过；核对 20、90、160 秒的机位、控制栏和音频位置，检查末帧停留 |
| `npm run render` | **未完成**。人为设置的 180 秒观察窗口到期，墙钟 180.03 秒，退出 124；ffprobe 找不到成片，无法确认全片时长、帧数或音画同步 |
| `npm run render -- --seconds 3` | 墙钟 88.98 秒，GNU time 最大 RSS 625,056 KiB；ffprobe：H.264 1920×1080 `yuv420p` 30/1、90 帧，视频、AAC 和容器均为 3.000 秒 |
| 人工静帧判断 | [江桥](../evidence/T7/act-1.jpg)、[孤峰](../evidence/T7/act-2.jpg)、[夕照下的亭子](../evidence/T7/act-3.jpg)可辨；未通看或试听全片，未测设备实时帧率 |

限时不是平台硬上限。全片尝试中，ffmpeg 运行到 52 秒时 RSS 为 496,984 KiB；中断时 GNU time 未完整统计子进程，不能把它的读数当作整机峰值。按短片耗时线性外推约 89 分钟（88.98 秒 × 60），仅供自托管排期，实际耗时会随场景和机器变化。
