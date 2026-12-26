# 千里江山

A GitHub Copilot fleet collaboration: a three-minute, code-generated landscape
flight with synthesized music and ambience. The terrain, scenery, camera and
score are procedural; no source painting, external 3D model or recorded audio is
included. The acts are 序 (0–55 s), 渡 (55–135 s) and 归 (135–180 s).

## 原始需求

> 180 秒的三维山水动画短片，地形与山势上参考宋代王希孟的千里江山图，如果是近景要有那种拔地而起、峰峦叠错、孤峰插云的意象。视觉效果上，《中国国家地理》和 BBC 纪录片那种大尺度航拍穿梭的感觉，如果环球影城那种穿越地平线一样视角，带着观众在山河大地穿行，真正感受山水之乐和悠然意境。全篇分成三幕：入山，神游，归隐-让人安静下来。你充分发挥想象去设计，拍摄和配乐，音乐要和画面配合。画质1080P足够。整个制作作为beyond-text-frontier-model-showcase的一个case commit到repo。

## Play

Open `index.html` directly in a WebGL-capable browser. Click **开始观映 · 开启声音**
to start playback and enable audio. Use play/pause, the timeline, the three act
buttons, mute and volume in the control bar. Move the pointer over the film to
show controls again. The ending appears at 3:00; use the timeline or 序 to return.

## Render and retrieve

From `copilot-fleet/`, install the dependencies and browser as described in the
[fleet README](../README.md#setup-and-checks). Install `ffmpeg` with `libx264`
and `ffprobe` separately and ensure both are on `PATH`. Then run:

```sh
npm run render -- --smoke
npm run render -- --seconds 180
```

The smoke render is 3 seconds at 640×360; the full render is 180 seconds at
1920×1080. Both use 30 fps and write
`copilot-fleet/out/qianli-jiangshan-1080p.mp4` relative to the repository root.
The same filename is used for both, so a successful render replaces the previous
one. Retrieve or copy the file from `out/` after the command succeeds; it is
ignored by git and is not included in the repository. The renderer checks the
video and audio streams, dimensions, frame rate and duration with `ffprobe`
before publishing the file.

## Render evidence

On 2026-12-26, with Node 24.22.3 and ffmpeg/ffprobe 6.1.1, from
`copilot-fleet/`:

- `npm ci`: exit 0.
- `npm test`: exit 0, 18 tests passed.
- `npm run verify:browser`: exit 0; deterministic seek, gesture audio, controls,
  ending and framing passed. Screenshots: [opening](../evidence/T7/opening.png),
  [crossing](../evidence/T7/crossing.png), [arrival](../evidence/T7/arrival.png).
- `/usr/bin/time -f 'elapsed=%e exit=%x' timeout 300s npm run render -- --smoke`:
  exit 0, 25.69 s elapsed.
- `ffprobe -v error -show_entries stream=codec_name,codec_type,width,height,avg_frame_rate,duration:format=duration -of json out/qianli-jiangshan-1080p.mp4`:
  exit 0; video `h264`, 640×360, `30/1`, 3.000000 s; audio `aac`,
  3.000000 s; container 3.000000 s.
- `/usr/bin/time -f 'elapsed=%e exit=%x' timeout 120s npm run render -- --seconds 180`:
  exit 124 after 120.02 s, without completing the full export. Child processes
  were stopped and incomplete temporary files removed. No full-film ffprobe
  result was obtained.

## Automated checks and visual judgement

The unit tests cover deterministic terrain, camera, audio, timeline and render
argument/probe validation. The browser check tests state and controls, not the
perceived quality of the scene or music. The smoke probe confirms only the short
export's streams and timing. A complete 180-second export, its stream probe, and
human review of the full film's visuals, transitions, audio and synchronization
remain unverified in this environment.
