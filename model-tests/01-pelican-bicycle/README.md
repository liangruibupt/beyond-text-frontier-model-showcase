# 01 · 鹈鹕骑自行车（Pelican riding a bicycle）

经典的模型能力测试「鹈鹕骑自行车」，这里扩展为 10 秒短视频版。四个模型用同一段提示词，每轮各调用一次，输出原样保存，不做任何人工修改。

参测的都是文本模型，不能直接输出视频像素，所以要求它们写一个自包含的 HTML 动画页，再由本目录的录制脚本按 30 fps 逐帧截图，合成 1280×720、10 秒的 MP4。成片画面完全出自模型写的代码，每个模型写的 HTML 都入库，可直接用浏览器打开。

一共跑了三轮：

| 轮次 | 目录 | 提示词 | 输出上限 `maxTokens` |
|---|---|---|---|
| 第 1 轮 · 32k | [`runs/32k/`](runs/32k/) | 中文 | 所有模型统一 32,000 |
| 第 2 轮 · 各自最大 | [`runs/max/`](runs/max/) | 中文 | 每个模型用 Bedrock 允许的最大值：Opus 5.5 与 GPT-6.2 Astra 为 128,000，Ergo 为 131,072，Kimi K3.1 为 1,048,576 |
| 第 3 轮 · 英文提示词 | [`runs/max-en/`](runs/max-en/) | 英文 | Opus 5.5、GPT-6.2 Astra、Amazon Ergo 各自最大值（同第 2 轮） |

## 提示词

第 1、2 轮用中文提示词 [`prompt.md`](prompt.md)，第 3 轮用它的英文译文 [`prompt.en.md`](prompt.en.md)，两者内容逐句对应。中文提示词由两部分组成：

1. 用户给定的画面描述（原文照录）：

   > 生成一段 10 秒短视频，一只鹈鹕正在骑自行车向前行进，持续蹬踏，前后车轮同步旋转，双脚自然踩踏踏板，身体随骑行轻微晃动。开场为侧面镜头，鹈鹕稳定骑车前进，镜头平滑跟随；随后镜头自然切换到前视角，鹈鹕沿 S 形路线骑行，车把明显左右转向，前轮随方向自然偏转，能清楚看出车头变化。鹈鹕双脚始终连续踩踏板，动作流畅连贯，前后车轮持续旋转，画面清晰，真实有趣的短视频风格。

2. 固定的输出要求：只输出一个 ```html 代码块；不引用任何外部资源（CDN、图片、字体、音频）；画面 1280×720；自动播放，正好 10 秒；用 `requestAnimationFrame` + `performance.now()` 计时。

没有系统提示词，也不做多轮修改。

## 总览

| 模型 | Bedrock 模型 ID | 第 1 轮 · 32k | 第 2 轮 · 各自最大 | 第 3 轮 · 英文提示词 |
|---|---|---|---|---|
| Claude Opus 5.5 | `us.anthropic.claude-opus-5-5` | ✅ 30,387 token · 298 s · [HTML](runs/32k/opus-5.5/index.html) · [MP4](runs/32k/opus-5.5/opus-5.5.mp4) | ✅ 33,481 token · 329 s · [HTML](runs/max/opus-5.5/index.html) · [MP4](runs/max/opus-5.5/opus-5.5.mp4) | ✅ 42,342 token · 413 s · [HTML](runs/max-en/opus-5.5/index.html) · [MP4](runs/max-en/opus-5.5/opus-5.5.mp4) |
| GPT-6.2 Astra | `us.openai.gpt-6.2-astra` | ✅ 4,677 token · 65 s · [HTML](runs/32k/gpt-6.2-astra/index.html) · [MP4](runs/32k/gpt-6.2-astra/gpt-6.2-astra.mp4) | ✅ 4,571 token · 64 s · [HTML](runs/max/gpt-6.2-astra/index.html) · [MP4](runs/max/gpt-6.2-astra/gpt-6.2-astra.mp4) | ✅ 4,251 token · 52 s · [HTML](runs/max-en/gpt-6.2-astra/index.html) · [MP4](runs/max-en/gpt-6.2-astra/gpt-6.2-astra.mp4) |
| Amazon Ergo 1.0 | `us.amazon.ergo-1.0` | ❌ 32,000 token 用满被截断 · 95 s · [不完整 HTML](runs/32k/amazon-ergo/index.partial.html) | ✅ 26,386 token · 76 s · [HTML](runs/max/amazon-ergo/index.html) · [MP4](runs/max/amazon-ergo/amazon-ergo.mp4) | ✅ 47,225 token · 121 s · [HTML](runs/max-en/amazon-ergo/index.html) · [MP4](runs/max-en/amazon-ergo/amazon-ergo.mp4) |
| Kimi K3.1 | `us.moonshotai.kimi-k3.1` | — | ⏳ 待补充（账号 TPM 配额为 0，调用被限流） | — |
| Kimi K3（经 Kiro，参考对照）\* | Kiro 模型 `kimi-k3` | — | ✅ 339 s · [HTML](runs/max/kimi-k3/index.html) · [MP4](runs/max/kimi-k3/kimi-k3.mp4) | ✅ 129 s · [HTML](runs/max-en/kimi-k3/index.html) · [MP4](runs/max-en/kimi-k3/kimi-k3.mp4) |

\* Kimi K3 不是走 Bedrock Converse，而是用 Kiro 自带的 `kimi-k3` 模型、以 Kiro Crew 子任务的方式跑的，测试条件和其他模型不同，见下文 [Kimi K3（经 Kiro）](#kimi-k3经-kiro参考对照)。

输出 token 是 Bedrock 返回的 `usage.outputTokens`，包含模型的推理 token。三轮都在 2026-12-02、us-east-1 区域完成。所有能播放的页面录制时都没有脚本报错（见各自的 `render.json`）。

每个模型目录下的文件：

| 文件 | 内容 |
|---|---|
| `response.md` | 模型的原始回复 |
| `index.html` | 从回复中提取的 HTML（截断时为 `index.partial.html`） |
| `meta.json` | 模型 ID、时间、耗时、token 用量、停止原因、`maxTokens` |
| `<slug>.mp4` | 10 秒成片 |
| `sheet.png` · `preview.gif` | 六帧拼图和动图预览 |
| `render.json` | 录制参数和页面报错 |

下面每张拼图从左到右、从上到下依次为第 0、2、4、6、8、9.9 秒，上排是侧面跟拍，下排是切换后的前视角。

## 第 1 轮 · 统一 32k 上限

三个模型同时调用，`maxTokens=32000`。

| 模型 | 输出 token | 停止原因 | 耗时 | HTML 大小 | 结果 |
|---|---|---|---|---|---|
| Claude Opus 5.5 | 30,387 | `end_turn` | 298 s | 17.7 KB | 完成，接近上限 |
| GPT-6.2 Astra | 4,677 | `end_turn` | 65 s | 9.9 KB | 完成 |
| Amazon Ergo 1.0 | 32,000 | `max_tokens` | 95 s | 7.9 KB（不完整） | 截断，无法播放 |

### Claude Opus 5.5 · 32k

![Claude Opus 5.5 · 32k · 六帧](runs/32k/opus-5.5/sheet.png)

![Claude Opus 5.5 · 32k · 动图预览](runs/32k/opus-5.5/preview.gif)

侧面段有公路、护栏、远山和云，背景横向滚动。约第 5 秒用叠化切到前视角，前视角是一条透视直路，鹈鹕在路面上左右蛇行，前轮随之偏转，最后一帧前轮转角明显。

### GPT-6.2 Astra · 32k

![GPT-6.2 Astra · 32k · 六帧](runs/32k/gpt-6.2-astra/sheet.png)

![GPT-6.2 Astra · 32k · 动图预览](runs/32k/gpt-6.2-astra/preview.gif)

画面简洁，配色统一，侧面段有树木视差。前视角也是透视直路，整车随 S 形路线左右偏转，车把和前轮的转向在逐帧画面里看得清楚。代码量最少（4.7k token、9.9 KB）。

### Amazon Ergo 1.0 · 32k

Ergo 把大部分预算用在推理上，32,000 token 用满时可见正文只写到 7.9 KB，HTML 停在画车架的函数中间，`<script>` 没有闭合，打开后什么都不会动，所以这一轮没有成片。原始回复和截断的 HTML 原样保存在 [`runs/32k/amazon-ergo/`](runs/32k/amazon-ergo/)。

## 第 2 轮 · 各自最大上限

四个模型同时调用，每个用自己的最大 `maxTokens`。这些上限值是对超大 `maxTokens` 请求返回的 `ValidationException` 里给出的数字，并已用该值本身实际调用确认可用。

| 模型 | `maxTokens` | 输出 token | 停止原因 | 耗时 | HTML 大小 |
|---|---|---|---|---|---|
| Claude Opus 5.5 | 128,000 | 33,481 | `end_turn` | 329 s | 18.5 KB |
| GPT-6.2 Astra | 128,000 | 4,571 | `end_turn` | 64 s | 10.1 KB |
| Amazon Ergo 1.0 | 131,072 | 26,386 | `end_turn` | 76 s | 22.7 KB |
| Kimi K3.1 | 1,048,576 | — | `ThrottlingException` | — | — |

三个模型都远没有用到上限。Opus 5.5 这次用了 33,481 token，超过了 32k，说明同一提示词下它的用量在 30k–34k 之间浮动，32k 上限对它也是临界的。

### Claude Opus 5.5 · 最大上限

![Claude Opus 5.5 · 最大上限 · 六帧](runs/max/opus-5.5/sheet.png)

![Claude Opus 5.5 · 最大上限 · 动图预览](runs/max/opus-5.5/preview.gif)

整体构图和第 1 轮相近：侧面公路跟拍，再切到透视直路的前视角，前视角里能看到车把、车灯和偏转的前轮。

### GPT-6.2 Astra · 最大上限

![GPT-6.2 Astra · 最大上限 · 六帧](runs/max/gpt-6.2-astra/sheet.png)

![GPT-6.2 Astra · 最大上限 · 动图预览](runs/max/gpt-6.2-astra/preview.gif)

换成了海边公路和低多边形风格的鹈鹕。侧面段后半镜头开始转角度，前视角里整车左右偏转明显，车把转向看得清楚。用量和第 1 轮几乎一样（4.6k token）。

### Amazon Ergo 1.0 · 最大上限

![Amazon Ergo 1.0 · 最大上限 · 六帧](runs/max/amazon-ergo/sheet.png)

![Amazon Ergo 1.0 · 最大上限 · 动图预览](runs/max/amazon-ergo/preview.gif)

有了上限余量后一次完成。侧面段是土路和树林，鹈鹕系红领巾，但头部画成了半透明的白色轮廓，侧面没有画出鹈鹕的长喙。前视角的 S 形弯路画得清楚，不过车身只露出一个车轮，看起来更像独轮车，双腿向两侧张开。

### Kimi K3.1

⏳ 待补充。本账号 Kimi K3.1 的 cross-region 和 global cross-region TPM 配额目前都是 0（Service Quotas 查得），`us.moonshotai.kimi-k3.1` 和 `global.moonshotai.kimi-k3.1` 即使只请求 100 token 也返回 `ThrottlingException`。配额到位后运行：

```bash
python generate.py max kimi-k3.1 && node render.mjs max kimi-k3.1
```

再把结果填进上面两张表。注意 Bedrock 可能按 `maxTokens` 预占 TPM 配额，如果配额小于 1,048,576 仍被限流，可以用 `MAX_TOKENS=<配额内的值>` 覆盖，并在表里注明。

## 第 3 轮 · 英文提示词

第 2 轮 Ergo 的成片有两个明显问题：侧面的鹈鹕没有喙，前视角像独轮车。为了看提示词语言的影响，这一轮把中文提示词逐句译成英文（[`prompt.en.md`](prompt.en.md)，输出要求也一并译出），先跑 Ergo，再用 Opus 5.5 和 GPT-6.2 Astra 作对照。其余条件和第 2 轮相同：各自最大 `maxTokens`，调用一次，不改代码。

| 模型 | `maxTokens` | 中文（第 2 轮）输出 token · 耗时 · HTML | 英文（第 3 轮）输出 token · 耗时 · HTML |
|---|---|---|---|
| Claude Opus 5.5 | 128,000 | 33,481 · 329 s · 18.5 KB | 42,342 · 413 s · 16.9 KB |
| GPT-6.2 Astra | 128,000 | 4,571 · 64 s · 10.1 KB | 4,251 · 52 s · 10.0 KB |
| Amazon Ergo 1.0 | 131,072 | 26,386 · 76 s · 22.7 KB | 47,225 · 121 s · 37.1 KB |

三个模型都以 `end_turn` 正常结束，录制时都没有脚本报错。

### Claude Opus 5.5 · 英文提示词

![Claude Opus 5.5 · 英文提示词 · 六帧](runs/max-en/opus-5.5/sheet.png)

![Claude Opus 5.5 · 英文提示词 · 动图预览](runs/max-en/opus-5.5/preview.gif)

侧面段换成了木栅栏、大树和双黄线公路，鹈鹕戴着黄色头盔，车头有车灯。前视角是两侧立着反光桩的林荫路，车把和前轮的左右转向很明显，整车随 S 形路线大幅偏转、带着影子倾斜。

### GPT-6.2 Astra · 英文提示词

![GPT-6.2 Astra · 英文提示词 · 六帧](runs/max-en/gpt-6.2-astra/sheet.png)

![GPT-6.2 Astra · 英文提示词 · 动图预览](runs/max-en/gpt-6.2-astra/preview.gif)

和第 2 轮一样是海边公路、低多边形风格的鹈鹕，构图很接近。前视角里车把清晰可见，第 6 秒车头带着整车斜过来，之后转回正前方。用量和中文提示词几乎一样（4.3k token）。

### Amazon Ergo 1.0 · 英文提示词

![Amazon Ergo 1.0 · 英文提示词 · 六帧](runs/max-en/amazon-ergo/sheet.png)

![Amazon Ergo 1.0 · 英文提示词 · 动图预览](runs/max-en/amazon-ergo/preview.gif)

- **侧面：已修好。** 鹈鹕有了橙色的长喙和喉囊，海边公路背景，车架、链条、曲柄和踏板都画出来了。
- **前视角：有改进，但仍接近独轮车。** S 形弯路和行道树画得清楚，后轮会在前轮旁边露出一点（见下图），说明它画了两个车轮；但正前方看不到车把，牙盘仍按侧面角度画在车轮中间，双腿向两侧张开去踩踏板，整体读起来还是像独轮车。

![Amazon Ergo 1.0 · 英文提示词 · 前视角局部（第 5.5、6.5、7.5、8.5 秒）](runs/max-en/amazon-ergo/front-crop.png)

### 小结

- 换成英文提示词后，Ergo 的输出 token 多了约 80%，HTML 大了 60%，侧面的喙修好了，前视角的问题还在。
- Opus 5.5 的输出 token 多了约 26%，HTML 反而略小，画面换了一套场景，前视角车把转向依旧明显。
- GPT-6.2 Astra 几乎不受影响：用量、风格和构图都和中文提示词接近。
- 每种提示词每个模型只跑了一次，看到的差异里也包含同一提示词多次运行本身的随机性，不能据此断定英文提示词一定更好。

## Kimi K3（经 Kiro，参考对照）

Bedrock 上的 Kimi K3.1 因配额为 0 暂时跑不了，所以先用 Kiro 自带的 `kimi-k3` 模型补一个参考对照。注意它是 K3，不是 K3.1。中文提示词（同第 2 轮）和英文提示词（同第 3 轮）各跑一次。

做法：派两个 Kiro Crew 后台子任务，模型指定为 `kimi-k3`，不带记忆、经验和项目上下文。任务正文是一句说明，后面原样附上 `prompt.md` 或 `prompt.en.md`。这句说明要求它不调用任何工具，像单独收到这段提示词那样直接回答一次。两个子任务都没有调用工具，最后一条回复原样保存为 `response.md`，再按同样的方式提取 HTML、录制。

和走 Bedrock 的其他模型相比，测试条件有三处不同：

- **系统提示词不同：** 子任务运行在 Kiro 的 agent 框架里，带着 Kiro 自己的系统提示词，不是一次没有系统提示词的 API 调用；任务正文里也多了上面那句说明。
- **上限由 Kiro 决定：** `maxTokens` 用的是 Kiro 的默认值，这里设不了。
- **没有 token 用量：** 只记录了子任务耗时和消耗的 Kiro credits，没有 `usage.outputTokens`。

| 提示词 | 耗时 | Kiro credits | HTML 大小 | 录制报错 |
|---|---|---|---|---|
| 中文 | 339 s | 6.81 | 16.3 KB | 无 |
| 英文 | 129 s | 4.42 | 12.4 KB | 无 |

### Kimi K3 · 中文提示词

![Kimi K3 · 中文提示词 · 六帧](runs/max/kimi-k3/sheet.png)

![Kimi K3 · 中文提示词 · 动图预览](runs/max/kimi-k3/preview.gif)

侧面段是简洁的扁平卡通风格：公路、树和云，鹈鹕有长喙，红色车架、链条和踏板都画了。前视角是透视直路，能看到前后两个车轮错开，但车把被画成一根横穿鹈鹕身体的斜杆，看起来像抱着一根棍子，不太像车把。

### Kimi K3 · 英文提示词

![Kimi K3 · 英文提示词 · 六帧](runs/max-en/kimi-k3/sheet.png)

![Kimi K3 · 英文提示词 · 动图预览](runs/max-en/kimi-k3/preview.gif)

风格和中文版相近，车画得比较小。在第 2 到 4 秒之间就切到了前视角，比其他模型早。前视角的路面是弯道，车把很宽，随转向倾斜，车头挂着一块 "GO" 号码牌，能看出前后两个车轮。

## 怎么录制

`render.mjs` 在页面任何脚本运行之前接管时钟：`performance.now`、`Date.now`、`requestAnimationFrame`、`setTimeout`、`setInterval` 都改由虚拟时钟驱动，只在录制脚本推进时前进；CSS / Web Animations 和 SVG SMIL 动画也同步跳到同一时刻。所以第 i 帧严格对应 t = i/30 秒，与机器快慢无关（这台机器没有 GPU，WebGL 走 SwiftShader 也一样）。每帧截图经管道交给 ffmpeg 编码为 H.264。

## 复现

```bash
cd model-tests/01-pelican-bicycle
npm install
npx playwright install --only-shell chromium

# 1. 调模型（需要 boto3 >= 1.35 和这些模型的 Bedrock 访问权限）
MAX_TOKENS=32000 python generate.py 32k opus-5.5 gpt-6.2-astra amazon-ergo   # 第 1 轮
python generate.py max                                                       # 第 2 轮：各自最大上限，只跑还没有结果的模型
python generate.py max opus-5.5                                              # 重跑某一个
PROMPT=prompt.en.md python generate.py max-en opus-5.5 gpt-6.2-astra amazon-ergo   # 第 3 轮：英文提示词

# 2. 录制
node render.mjs max                  # runs/max/ 下所有 index.html
node render.mjs 32k gpt-6.2-astra    # 只录某一个
```
