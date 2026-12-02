# 01 · 鹈鹕骑自行车（Pelican riding a bicycle）

经典的模型能力测试「鹈鹕骑自行车」，这里扩展为 10 秒短视频版。四个模型用同一段提示词，各调用一次，输出原样保存，不做任何人工修改。

参测的都是文本模型，不能直接输出视频像素，所以要求它们写一个自包含的 HTML 动画页，再由本目录的录制脚本按 30 fps 逐帧截图，合成 1280×720、10 秒的 MP4。成片画面完全出自模型写的代码。

## 提示词

完整提示词见 [`prompt.md`](prompt.md)。它由两部分组成：

1. 用户给定的画面描述（原文照录）：

   > 生成一段 10 秒短视频，一只鹈鹕正在骑自行车向前行进，持续蹬踏，前后车轮同步旋转，双脚自然踩踏踏板，身体随骑行轻微晃动。开场为侧面镜头，鹈鹕稳定骑车前进，镜头平滑跟随；随后镜头自然切换到前视角，鹈鹕沿 S 形路线骑行，车把明显左右转向，前轮随方向自然偏转，能清楚看出车头变化。鹈鹕双脚始终连续踩踏板，动作流畅连贯，前后车轮持续旋转，画面清晰，真实有趣的短视频风格。

2. 固定的输出要求：只输出一个 ```html 代码块；不引用任何外部资源（CDN、图片、字体、音频）；画面 1280×720；自动播放，正好 10 秒；用 `requestAnimationFrame` + `performance.now()` 计时。

没有系统提示词，也不做多轮修改。

## 结果

| 模型 | Bedrock 模型 ID | 成片 | 输出 token | 耗时 | HTML 大小 | 备注 |
|---|---|---|---|---|---|---|
| Claude Opus 5.5 | `us.anthropic.claude-opus-5-5` | [opus-5.5.mp4](models/opus-5.5/opus-5.5.mp4) | 30,387 | 298 s | 17.7 KB | 一次完成 |
| GPT-6.2 Astra | `us.openai.gpt-6.2-astra` | [gpt-6.2-astra.mp4](models/gpt-6.2-astra/gpt-6.2-astra.mp4) | 4,677 | 65 s | 9.9 KB | 一次完成 |
| Amazon Ergo 1.0 | `us.amazon.ergo-1.0` | [amazon-ergo.mp4](models/amazon-ergo/amazon-ergo.mp4) | 37,219 | 104 s | 31.4 KB | 第 1 次在 32k 上限处截断，放宽到 64k 后完成，见下文 |
| Kimi 3.1 Pro | `us.moonshotai.kimi-k3.1` | ⏳ 待补充 | ⏳ 待补充 | ⏳ 待补充 | ⏳ 待补充 | 账号 TPM 配额申请中，调用被限流 |

输出 token 包含模型的推理 token（Bedrock 的 `usage.outputTokens`）。生成时间为 2026-12-02，区域 us-east-1。三个页面录制时都没有脚本报错（见各自的 `render.json`）。

每张图从左到右、从上到下依次为第 0、2、4、6、8、9.9 秒。上排是侧面跟拍，下排是切换后的前视角。

### Claude Opus 5.5

![Claude Opus 5.5 · 六帧](models/opus-5.5/sheet.png)

![Claude Opus 5.5 · 动图预览](models/opus-5.5/preview.gif)

侧面段有公路、护栏、远山和云，背景横向滚动。约第 5 秒用叠化切到前视角，前视角是一条透视直路，鹈鹕在路面上左右蛇行，前轮随之偏转，最后一帧前轮转角明显。

### GPT-6.2 Astra

![GPT-6.2 Astra · 六帧](models/gpt-6.2-astra/sheet.png)

![GPT-6.2 Astra · 动图预览](models/gpt-6.2-astra/preview.gif)

画面最简洁，配色统一，侧面段有树木视差。前视角也是透视直路，整车随 S 形路线左右偏转，车把和前轮的转向在逐帧画面里看得清楚。代码量最少（4.7k token、9.9 KB）。

### Amazon Ergo 1.0

![Amazon Ergo 1.0 · 六帧](models/amazon-ergo/sheet.png)

![Amazon Ergo 1.0 · 动图预览](models/amazon-ergo/preview.gif)

侧面段细节最多：红领巾、头冠羽、晃动的身体和太阳光晕。前视角里画出了一条真正的 S 形弯路，路边树木随弯道排布，领巾随风飘动。前视角中双腿向两侧张开，踩踏姿态不太自然。

### Kimi 3.1 Pro

⏳ 待补充。配额到位后运行 `python generate.py kimi-3.1-pro && node render.mjs kimi-3.1-pro`，再把结果填进上表。

## 关于 Amazon Ergo 的重试

第 1 次调用和其他模型一样设 `maxTokens=32000`。Ergo 把大部分预算用在推理上，32,000 token 用满后 `stopReason=max_tokens`，可见正文只有约 7.9 KB 不完整的 HTML，无法播放。这次输出原样保存在 [`models/amazon-ergo/attempt1-max32k/`](models/amazon-ergo/attempt1-max32k/)。

第 2 次只把上限放宽到 64,000，提示词不变，模型用了 37,219 token 后正常结束，成片取自这次。Opus 5.5 用了 30,387 token，接近但没有触到 32k 上限。

## 怎么录制

`render.mjs` 在页面任何脚本运行之前接管时钟：`performance.now`、`Date.now`、`requestAnimationFrame`、`setTimeout`、`setInterval` 都改由虚拟时钟驱动，只在录制脚本推进时前进；CSS / Web Animations 和 SVG SMIL 动画也同步跳到同一时刻。所以第 i 帧严格对应 t = i/30 秒，与机器快慢无关（这台机器没有 GPU，WebGL 走 SwiftShader 也一样）。每帧截图经管道交给 ffmpeg 编码为 H.264。

## 复现

```bash
cd model-tests/01-pelican-bicycle
npm install
npx playwright install --only-shell chromium

# 1. 调模型（需要 boto3 >= 1.35 和这些模型的 Bedrock 访问权限）
python generate.py                      # 跑所有还没有结果的模型
python generate.py opus-5.5             # 只重跑某一个
MAX_TOKENS=64000 python generate.py amazon-ergo

# 2. 录制
node render.mjs                         # 所有 models/*/index.html
node render.mjs gpt-6.2-astra           # 只录某一个
```

每个模型目录 `models/<slug>/` 下：

| 文件 | 内容 |
|---|---|
| `response.md` | 模型的原始回复 |
| `index.html` | 从回复中提取的 HTML，可直接用浏览器打开 |
| `meta.json` | 模型 ID、时间、耗时、token 用量、停止原因、上限 |
| `<slug>.mp4` | 10 秒成片 |
| `sheet.png` · `preview.gif` | 六帧拼图和动图预览 |
| `render.json` | 录制参数和页面报错 |
