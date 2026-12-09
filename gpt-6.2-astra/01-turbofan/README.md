# 双转子大涵道比涡扇发动机

![涡扇发动机完全展开的等轴测视图](docs/screenshot.png)

拖动「爆炸视图」滑块，可以沿轴向分开风扇、压气机和涡轮。

## 使用方法

双击本目录的 [index.html](index.html)，即可在浏览器中打开模型（`file://`，无需服务器）。你可以逐步拆开涡扇发动机，查看每个部件的用途，也可以观察高、低压转子如何转动，以及气流如何分入内涵道和外涵道。

| 操作 | 效果 |
| --- | --- |
| 在模型上用鼠标左键拖动或单指滑动 | 绕发动机旋转视角 |
| 滚动滚轮或双指捏合、张开 | 拉远或拉近视角 |
| 用鼠标右键拖动或双指同向滑动 | 平移视角 |
| 点击「正面」「侧剖面」「后方」或「等轴测」 | 切换到对应视角。「侧剖面」同时剖开发动机，其余视角恢复完整外形 |
| 拖动「爆炸视图」滑块 | 从 0% 到 100% 逐渐拉开各组件，拖回 0% 重新合拢 |
| 在「拆解步骤」中选择一步，或拖动「步骤进度」滑块 | 跳到指定步骤，或连续查看部件移出的过程 |
| 点击「上一步」「下一步」，或按 ←、→ | 后退或前进一个拆解步骤 |
| 点击「播放」「暂停」，或按空格 | 自动逐步拆解，再按一次暂停。播到末尾后可从头重播 |
| 点击「工作原理」 | 显示转子旋转和内外涵道的气流，再点一次关闭演示 |
| 点击「剖切」 | 切开模型查看内部，再点一次恢复 |
| 点击或轻触部件 | 淡化其他部件，查看所选部件的中英文名称、功能、材料和工作原理 |
| 按 Esc 或点击信息面板的「×」 | 关闭面板并取消选择 |
| 按 R | 停止演示和拆解，收拢部件，关闭信息面板并回到等轴测视角 |

操作滑块或下拉框时，方向键和空格由当前控件处理。按钮获得焦点时，空格会触发该按钮。

本例组合窄体客机发动机的公开参考数据。宽弦风扇、核心机和温度研究分别取样；整组数值仅供教学模型使用。加载经典脚本 `data/engine-spec.js` 后，可从 `window.TURBOFAN_SPEC` 读取 `facts`、`bladesPerStage` 和 `parts`。

| 参数 | 教学模型参考值 | 资料与取值位置 |
| --- | --- | --- |
| 发动机长度、风扇直径 | 2.60 m、1.735 m | [Purdue 数据表][dimensions]，中列，英寸换算；长度为发动机本体尺寸 |
| 涵道比、总压比 | 5.5、35.5 | [Purdue 数据表][dimensions]，中列；分别表示外涵与内涵质量流量之比、核心压缩系统出口与入口总压之比 |
| 低压轴、高压轴最高转速 | 5200、15183 rpm | [EASA 型号数据表][limits]，Rotational Speed Limits，所有飞行阶段上限 |
| 涡轮进口温度 | 1400–1525 K | [热力循环研究][cycle]，设计参数扫描范围 |

动叶数沿气流方向排列，数组长度即级数。静叶不计入动叶数。

| 组件 | 级数 | 每级动叶数 | 资料 |
| --- | ---: | --- | --- |
| 风扇 | 1 | 24 | [NTSB 报告 §1.3.1][fan] |
| 增压级 | 4 | 64, 70, 70, 68 | [孔探报告，第 5 页][inspection]，原报告将风扇后的首级编号为 LPC 2 |
| 高压压气机 | 9 | 38, 53, 60, 68, 75, 82, 82, 80, 76 | [孔探报告，第 7–14 页][inspection] |
| 高压涡轮 | 1 | 80 | [孔探报告，第 17 页][inspection] |
| 低压涡轮 | 4 | 162, 150, 150, 134 | [孔探报告，第 20 页][inspection] |

部件条目的材料为模型选材。气流与轴系说明可参见 [NASA 涡扇原理](https://www.grc.nasa.gov/www/k-12/airplane/aturbf.html)，附件与管路可参见 [FAA 航空维修技术员动力装置手册](https://www.faa.gov/regulations_policies/handbooks_manuals/aviation)。

[dimensions]: https://engineering.purdue.edu/~propulsi/propulsion/jets/tfans/cfm56.html
[limits]: https://www.easa.europa.eu/en/downloads/7797/en
[cycle]: https://pubmed.ncbi.nlm.nih.gov/38356681/
[fan]: https://www.ntsb.gov/investigations/AccidentReports/Reports/AAR1903.pdf
[inspection]: https://www.scribd.com/document/649123274/ESN645953-Borescope-Inspection-Report-2019-12-21

### Original prompt (product owner)
> Use three.js to build a 3D interactive display of an aircraft engine on a webpage.
> Please refer to Jigspace's interaction design philosophy to achieve a realistic model with near 1:1 high-fidelity restoration, fully preserving material and texture details such as metal, pipelines, and blades. Interactive features must include: step-by-step disassembly animation, exploded view of components, and part descriptions and principle explanations triggered by click or hover.
> Overall, it must support smooth camera control and friendly human-computer interaction, ensuring a smooth experience on the web that fully showcases the engine's structure and working principles.

### Optimised prompt
Build, with Three.js, a web page that presents a **generic two-spool high-bypass turbofan** (the class used on narrow-body airliners; no real product, brand or logo) as an interactive 3D model, in the spirit of JigSpace: one object at the centre, a short guided sequence of steps, and every part explainable on demand.

**Model (geometric and material fidelity)**
- Proportions true to the class at 1:1 scale in metres (fan diameter about 1.7-2.0 m; record the reference figures and their sources in the README). Model it procedurally: a committed Blender `bpy` script (Blender 4.0, run headless) that exports glTF, embedded for the page as a JS file, or Three.js geometry code. Either way the model must be regenerable from code in the repo.
- At least these assemblies, each a separate selectable object: nacelle and inlet lip; fan spinner and fan (wide-chord swept blades, real blade count for the class); fan case and outlet guide vanes; booster / low-pressure compressor; high-pressure compressor (several stages of rotor blades and stator vanes, with blade counts per stage); combustor (annular liner with fuel nozzles around it); high-pressure turbine; low-pressure turbine; exhaust cone and core nozzle; low-pressure and high-pressure shafts; accessory gearbox; external plumbing (fuel, oil and air lines with clamps and brackets) and wiring harness.
- PBR materials that read as the real thing: titanium fan blades with brushed anisotropic highlights, painted composite nacelle, nickel-alloy hot section with heat tint near the combustor and turbine, braided hoses and polished tube bends. Procedural texture detail (wear, machining marks, fastener heads); image-based lighting from a generated studio environment; soft shadows; filmic tone mapping.
- Budgets: model data ≤ 20 MB, ≤ 1.5 M triangles, instancing for blades and fasteners, ≤ 300 draw calls.

**Interaction**
- Camera: orbit, pan and zoom with damping, limits so the model never leaves view, and preset views (front, side cut-away, rear, isometric), each reached by a smooth animated transition. Mouse, touchpad and touch.
- **Step-by-step disassembly**: a guided sequence of 8-12 steps (for example: remove nacelle → spinner and fan → … → expose the shafts). Next / previous / play, a step list, and a caption per step. Each step animates its parts along sensible paths (no parts flying through each other), and can be scrubbed.
- **Exploded view**: one slider from assembled (0) to fully exploded (1) along the engine axis with radial offsets for external parts; parts keep a consistent order.
- **Hover**: highlight the part (outline or rim light) and show its name. **Click**: open a side panel with the part's name (Chinese and English), what it does, material, and a short explanation of the working principle it serves. Other parts fade so the selected one stands out; Esc or clicking empty space clears it.
- **Working principle**: a toggle that animates the cycle: spools spinning at different speeds, airflow particles splitting into bypass and core flow, the core flow heating through the combustor and expanding through the turbines, with the four stages of the Brayton cycle (intake, compression, combustion, exhaust) labelled. Optional section cut (clipping plane) to see inside.
- Clean, light UI: step bar at the bottom, part panel on the right, view presets and toggles top right. Keyboard: arrows for steps, Space play/pause, R reset.

**Facts**: part descriptions and figures are checked against public sources (manufacturer brochures, textbooks, Wikipedia); list them in the README. Do not present the model as any specific commercial engine.

**Acceptance** (browser checks through `window.__showcase`)
- All required assemblies exist as named, selectable objects; blade counts per stage are reported.
- Exploded factor 0 → 1 moves parts outward monotonically with no two assemblies overlapping at factor 1.
- Each disassembly step changes the visible parts as its caption says; next/previous restore state exactly.
- Hover reports the part under the cursor; click opens the panel with non-empty Chinese and English names, function and principle text.
- Principle mode spins the two spools at different rates and shows the flow split.
- Screenshots: assembled, exploded, three disassembly steps, a selected part with its panel, principle mode, section cut. Frame rate and draw calls recorded.

## 在笔记本上测量帧率

在 `gpt-6.2-astra/` 运行 `npm ci` 和 `npm run perf:hardware`。保持 Chrome 窗口在前台。脚本以 1280 × 720 打开本地页面，打印 WebGL 渲染器，在 DPR 1 和 2 下分别测量装配静止、装配环绕、完全分解环绕、原理环绕和剖切环绕。每项预热 1.5 秒，再采样 10 秒；每行 JSON 记录帧数、平均 fps、最慢 1% 帧的平均耗时换算的 fps、最长帧耗时及绘制调用数。`renderPixelRatio` 是页面实际采用的像素比（上限 1.75）。十项平均值均达到 60 fps 才通过。

使用 Playwright Chromium 时先运行 `npx playwright install chromium`，再运行 `npm run perf:hardware -- --chromium`。在无 GPU 的 Linux 上可用 `xvfb-run -a npm run perf:hardware -- --chromium --swiftshader --allow-software` 验证采样流程。默认拒绝 SwiftShader；允许软件渲染时仍检查 60 fps 门槛。
