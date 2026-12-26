# GPT-6.3 Astra

## 01 · [千里江山](01-qianli-jiangshan/README.md)

本组由 GitHub Copilot fleet 的 `gpt` crew 使用 `gpt-6.3-astra` 分任务实现。与其他组共用创作题目，下面的实现说明和验收数据只针对本目录。

把青绿山水长卷变成一段三分钟的连续飞行。Three.js 用程序地形和 GLSL 绘出山、水与雾；Web Audio 和离线导出共用一份五声音阶乐谱。

| 时间 | 镜头与配乐 |
| --- | --- |
| 0:00 入山 | 贴江过桥，随古琴声抬头望崖 |
| 0:55 神游 | 越岭绕峰，加入筝与弦乐 |
| 2:15–3:00 归隐 | 降向湖面，琴箫渐疏，停在对岸亭前 |

**只想看？** 用支持 WebGL 2 和 Web Audio 的桌面浏览器双击打开本地 [index.html](01-qianli-jiangshan/index.html)，无需服务器或安装依赖。点「点击入画」开启声音；可播放、暂停、拖动进度、按幕跳转、静音、调音量，到片尾可重播。移动指针可唤回控制栏。

## 检查与导出

从仓库根目录进入本组。以下以 Ubuntu、Node.js 24（含 npm）为例。Playwright 安装 Chromium 和系统库需要联网，安装系统包可能要求管理员权限。ffmpeg 需支持 libx264 和 AAC，ffprobe 也须在 PATH 中。

```sh
cd gpt-6.3-astra
npm ci
npx playwright install --with-deps chromium
sudo apt-get install -y ffmpeg
npm test
npm run verify:browser
npm run render -- --seconds 3
npm run render
```

页面已带本地 Three.js 脚本；仅需重建时运行 `npm run build:three`。两次导出成功后都写入 `out/qianli-jiangshan-1080p.mp4`，后一次覆盖前一次。请在长时运行的本机或自托管机器上完成最后一步，按[成片检查](01-qianli-jiangshan/README.md#成片检查)确认是 180 秒而非旧短片，再从 `out/` 复制成片。视频不入库。

## 验收 · [T8 实测日志](evidence/T8/commands.log)

| 检查 | 结果 |
| --- | --- |
| 单元测试与离线 Chromium | 13 项通过；三幕跳转、播放控制和片尾停留通过 |
| 3 秒导出 | 耗时 88.98 秒；ffprobe 确认 1080p30、90 帧，H.264 和 AAC 均为 3 秒 |
| 180 秒全片 | **未验收**。本次主动限时，运行 180.03 秒后退出 124，没有可探测的成片。运行中采样 ffmpeg RSS 为 496,984 KiB |
| 观感与性能 | [三幕静帧](01-qianli-jiangshan/README.md#验收记录)仅作人工构图判断；未测实时帧率或全片流畅度 |
